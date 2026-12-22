const browser = chrome; // Chromium MV3 service worker shim
const CLIENT_ID = "chromium";
"use strict";
/* Boons Tab Control — MV3 background (Firefox event page / Chromium
   service worker; the Chromium build prepends a `browser = chrome` shim).
   Safety model: paused by default, user toggles in popup; commands only ever
   come from a localhost bridge the user runs, authenticated by a token the
   user pastes in; structured actions only, never arbitrary JS eval.

   Sleep fix (v1.0.3): MV3 backgrounds are non-persistent — Firefox unloads
   the event page and Chrome terminates the service worker after ~30s idle,
   which killed the old 700ms timer polling loop. Now the extension holds a
   bounded long-poll fetch open (25s, under Chrome's 30s slow-fetch kill),
   calls a storage API every cycle (extension API calls reset Chrome's idle
   timer), and keeps a 0.5-minute alarms watchdog (the minimum period since
   Chrome 120) that wakes the background and restarts polling if it slept.
   Listeners are registered synchronously at top level so the browser can
   wake this script for storage, alarm, startup, and install events. */
const DEFAULTS = { enabled: false, bridge: "http://127.0.0.1:8765", token: "", log: [] };
const POLL_WAIT_SECONDS = 25;
const FETCH_TIMEOUT_MS = 28000;
const RESULT_TIMEOUT_MS = 10000;
const ERROR_BACKOFF_MS = 3000;
const AUTH_BACKOFF_MS = 30000;
const FAST_POLL_DELAY_MS = 700;
const ALARM_NAME = "boons-tab-control-watchdog";
const ALARM_PERIOD_MINUTES = 0.5;
let cfg = { ...DEFAULTS };
let loopRunning = false;
let restartRequested = false;
let currentAbort = null; // AbortController for the in-flight poll or sleep

async function loadCfg() {
  const got = await browser.storage.local.get(DEFAULTS);
  cfg = { ...DEFAULTS, ...got };
  return cfg;
}

async function logEvent(text) {
  cfg.log = [...(cfg.log || []).slice(-49), { at: new Date().toISOString(), text: String(text).slice(0, 200) }];
  await browser.storage.local.set({ log: cfg.log });
}

function tabInfo(t) {
  return { id: t.id, windowId: t.windowId, index: t.index, active: !!t.active,
           pinned: !!t.pinned, title: t.title || "", url: t.url || "", status: t.status || "" };
}
function checkUrl(url) {
  if (!url || typeof url !== "string") throw new Error("url required");
  if (/^(about|moz-extension|chrome|view-source|data|javascript):/i.test(url) && url !== "about:blank")
    throw new Error("privileged URL blocked: " + url.split(":")[0] + ":");
  if (!/^https?:/i.test(url) && url !== "about:blank")
    throw new Error("only http/https URLs allowed");
  return url;
}
async function targetTab(args) {
  if (args && args.tabId != null) return browser.tabs.get(Number(args.tabId));
  const [t] = await browser.tabs.query({ active: true, currentWindow: true });
  if (!t) throw new Error("no active tab");
  return t;
}

/* Page functions run via scripting.executeScript with structured args only. */
function pageText(max) {
  const text = (document.body && document.body.innerText) || "";
  return { title: document.title, url: location.href, text: text.slice(0, max || 20000),
           truncated: text.length > (max || 20000) };
}
function pageClick(sel, text) {
  let el = sel ? document.querySelector(sel) : null;
  if (!el && text) {
    const want = text.trim().toLowerCase();
    el = [...document.querySelectorAll("a,button,[role=button],input[type=submit],input[type=button]")]
      .find(e => ((e.innerText || e.value || "").trim().toLowerCase()) === want)
      || [...document.querySelectorAll("a,button,[role=button]")]
        .find(e => ((e.innerText || "").trim().toLowerCase()).includes(want));
  }
  if (!el) return { ok: false, error: "element not found" };
  el.scrollIntoView({ block: "center" }); el.focus && el.focus(); el.click();
  return { ok: true, tag: el.tagName, text: (el.innerText || el.value || "").trim().slice(0, 120) };
}
function pageType(sel, text, submit) {
  const el = sel ? document.querySelector(sel)
    : document.querySelector("input:not([type=hidden]):not([type=submit]),textarea,[contenteditable=true]");
  if (!el) return { ok: false, error: "field not found" };
  el.focus();
  if (el.isContentEditable) { document.execCommand("selectAll", false, null); document.execCommand("insertText", false, text); }
  else {
    const proto = el.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, "value").set.call(el, text);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }
  if (submit) {
    // One submit path only: Enter plus requestSubmit can double-submit
    // JS-handled forms.
    if (el.form && el.form.requestSubmit) el.form.requestSubmit();
    else el.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", code: "Enter", bubbles: true }));
  }
  return { ok: true, tag: el.tagName, name: el.name || el.id || "" };
}
function pageScroll(dy) { window.scrollBy(0, dy || 600); return { ok: true, y: window.scrollY }; }

const COMMANDS = {
  "ping": async () => ({ ok: true, pong: true, version: browser.runtime.getManifest().version }),
  "tabs.list": async () => ({ ok: true, tabs: (await browser.tabs.query({})).map(tabInfo) }),
  "tabs.open": async a => tabInfo(await browser.tabs.create({ url: checkUrl(a.url), active: a.active !== false })),
  "tabs.close": async a => { const t = await targetTab(a); await browser.tabs.remove(t.id); return { ok: true, closed: t.id }; },
  "tabs.activate": async a => { const t = await targetTab(a);
    await browser.windows.update(t.windowId, { focused: true });
    return tabInfo(await browser.tabs.update(t.id, { active: true })); },
  "tabs.navigate": async a => { const t = await targetTab(a);
    return tabInfo(await browser.tabs.update(t.id, { url: checkUrl(a.url), active: true })); },
  "tabs.reload": async a => { const t = await targetTab(a); await browser.tabs.reload(t.id); return { ok: true, reloaded: t.id }; },
  "tabs.screenshot": async a => { const t = await targetTab(a);
    if (!t.active) throw new Error("screenshot needs the active tab; activate tab " + t.id + " first");
    const dataUrl = await browser.tabs.captureVisibleTab(t.windowId, { format: "png" });
    return { ok: true, tabId: t.id, dataUrl }; },
  "page.text": async a => { const t = await targetTab(a);
    const [r] = await browser.scripting.executeScript({ target: { tabId: t.id }, func: pageText, args: [a.max || 20000] });
    return { ok: true, tabId: t.id, ...r.result }; },
  "page.click": async a => { const t = await targetTab(a);
    const [r] = await browser.scripting.executeScript({ target: { tabId: t.id }, func: pageClick, args: [a.selector || "", a.text || ""] });
    return { tabId: t.id, ...r.result }; },
  "page.type": async a => { const t = await targetTab(a);
    const [r] = await browser.scripting.executeScript({ target: { tabId: t.id }, func: pageType, args: [a.selector || "", String(a.text ?? ""), !!a.submit] });
    return { tabId: t.id, ...r.result }; },
  "page.scroll": async a => { const t = await targetTab(a);
    const [r] = await browser.scripting.executeScript({ target: { tabId: t.id }, func: pageScroll, args: [Number(a.dy || 600)] });
    return { tabId: t.id, ...r.result }; },
};

async function runCommand(cmd) {
  const fn = COMMANDS[cmd && cmd.action];
  if (!fn) return { ok: false, error: "unknown action: " + (cmd && cmd.action) };
  try { const r = await fn(cmd.args || {}); try { await logEvent(cmd.action + " ok"); } catch (_) {} return r; }
  catch (e) { try { await logEvent(cmd.action + " error: " + e.message); } catch (_) {} return { ok: false, error: String(e.message || e) }; }
}

function sleepInterruptible(ms) {
  return new Promise(resolve => {
    const controller = new AbortController();
    currentAbort = controller;
    const timer = setTimeout(() => {
      if (currentAbort === controller) currentAbort = null;
      resolve();
    }, ms);
    controller.signal.addEventListener("abort", () => {
      clearTimeout(timer);
      if (currentAbort === controller) currentAbort = null;
      resolve();
    }, { once: true });
  });
}

async function fetchWithTimeout(url, options, timeoutMs) {
  // Never interruptible by config change: aborting a poll can lose a
  // command the bridge already dequeued, and aborting /result loses the
  // answer. Only backoff sleeps are interruptible; the loop re-reads cfg
  // next cycle (bounded by the 25s long-poll).
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; controller.abort(); }, timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } catch (e) {
    if (controller.signal.aborted && !timedOut) return null; // config changed; caller re-reads cfg
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

/* One long-poll cycle. Returns "command", "idle", or "aborted".
   Throws an Error with .status set on HTTP failure (401 = bad token). */
async function pollOnce() {
  const base = cfg.bridge.replace(/\/$/, "");
  const headers = { "X-Boons-Token": cfg.token };
  const res = await fetchWithTimeout(
    base + "/poll?wait=" + POLL_WAIT_SECONDS + "&client=" + CLIENT_ID, { headers }, FETCH_TIMEOUT_MS);
  if (res === null) return "aborted";
  if (!res.ok) {
    const err = new Error("bridge " + res.status);
    err.status = res.status;
    throw err;
  }
  const data = await res.json();
  if (!data.command) return "idle";
  await loadCfg();
  const result = (!cfg.enabled || !cfg.token)
    ? { ok: false, error: "tab control paused before command ran" }
    : await runCommand(data.command);
  const posted = await fetchWithTimeout(base + "/result", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify({ id: data.command.id, result }),
  }, RESULT_TIMEOUT_MS);
  if (posted === null) return "aborted";
  if (!posted.ok) {
    const err = new Error("bridge " + posted.status);
    err.status = posted.status;
    throw err;
  }
  return "command";
}

/* Keep the watchdog alarm only while tab control is on: paused means quiet,
   no periodic wakes. Enabling wakes this script via storage.onChanged,
   which recreates the alarm and starts the loop. */
async function syncWatchdog() {
  if (!browser.alarms) return;
  try {
    if (cfg.enabled && cfg.token) {
      const existing = await browser.alarms.get(ALARM_NAME);
      // Create only when missing: if a browser clamps the period (e.g. to
      // 1 minute), recreating every cycle would reset the delay forever
      // and the watchdog would never fire.
      if (!existing) {
        await browser.alarms.create(ALARM_NAME, {
          delayInMinutes: ALARM_PERIOD_MINUTES,
          periodInMinutes: ALARM_PERIOD_MINUTES,
        });
      }
    } else {
      await browser.alarms.clear(ALARM_NAME);
    }
  } catch (e) { /* alarms are a watchdog, never a hard dependency */ }
}

async function pollLoop() {
  for (;;) {
    await loadCfg(); // storage API call each cycle also resets MV3 idle timers
    await syncWatchdog();
    if (!cfg.enabled || !cfg.token) return; // clean stop; alarm/storage restart us
    const started = Date.now();
    try {
      const outcome = await pollOnce();
      // An old bridge without long-poll support answers instantly; do not
      // spin against it. A real long-poll hold needs no extra delay.
      if (outcome === "idle" && Date.now() - started < 1000) {
        await sleepInterruptible(FAST_POLL_DELAY_MS);
      }
    } catch (e) {
      // Bridge down or token rejected: back off, stay quiet. A token/bridge
      // fix in the popup aborts the sleep via storage.onChanged.
      await sleepInterruptible(e && e.status === 401 ? AUTH_BACKOFF_MS : ERROR_BACKOFF_MS);
    }
  }
}

function startLoop() {
  if (loopRunning) { restartRequested = true; return; }
  loopRunning = true;
  pollLoop()
    .catch(() => { /* loop restarts on next alarm/storage/startup event */ })
    .finally(() => {
      loopRunning = false;
      // Re-enable that landed mid-exit must not be lost.
      if (restartRequested) { restartRequested = false; startLoop(); }
    });
}

function wakeForConfigChange() {
  if (currentAbort) currentAbort.abort(); // drop stale poll/sleep, re-read cfg
  startLoop();
}

/* Top-level, synchronous listener registration: this is what lets the
   browser wake a sleeping MV3 background for these events. */
browser.storage.onChanged.addListener((changes, area) => {
  if (area !== "local") return;
  if (!("enabled" in changes || "bridge" in changes || "token" in changes)) return;
  wakeForConfigChange();
});
if (browser.alarms && browser.alarms.onAlarm) {
  browser.alarms.onAlarm.addListener(alarm => {
    if (alarm && alarm.name === ALARM_NAME) startLoop();
  });
}
if (browser.runtime.onStartup) browser.runtime.onStartup.addListener(() => startLoop());
if (browser.runtime.onInstalled) browser.runtime.onInstalled.addListener(() => startLoop());

startLoop();
if (typeof module !== "undefined") {
  module.exports = {
    COMMANDS, checkUrl, tabInfo, pollOnce, startLoop, syncWatchdog,
    isLoopRunning: () => loopRunning,
    constants: { POLL_WAIT_SECONDS, FETCH_TIMEOUT_MS, ERROR_BACKOFF_MS,
                 AUTH_BACKOFF_MS, FAST_POLL_DELAY_MS, ALARM_NAME,
                 ALARM_PERIOD_MINUTES },
  };
}
