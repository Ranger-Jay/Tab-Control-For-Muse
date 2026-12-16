const browser = chrome; // Chromium MV3 service worker shim
"use strict";
/* Boons Tab Control — Firefox background.
   Safety model: paused by default, user toggles in popup; commands only ever
   come from a localhost bridge the user runs, authenticated by a token the
   user pastes in; structured actions only, never arbitrary JS eval. */
const DEFAULTS = { enabled: false, bridge: "http://127.0.0.1:8765", token: "", log: [] };
let cfg = { ...DEFAULTS };
let polling = false;

async function loadCfg() {
  const got = await browser.storage.local.get(DEFAULTS);
  cfg = { ...DEFAULTS, ...got };
  return cfg;
}
browser.storage.onChanged.addListener(() => loadCfg());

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
  if (!/^(https?|file):/i.test(url) && url !== "about:blank")
    throw new Error("only http/https/file URLs allowed");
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
    el.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", code: "Enter", bubbles: true }));
    if (el.form && el.form.requestSubmit) el.form.requestSubmit();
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
  try { const r = await fn(cmd.args || {}); await logEvent(cmd.action + " ok"); return r; }
  catch (e) { await logEvent(cmd.action + " error: " + e.message); return { ok: false, error: String(e.message || e) }; }
}

async function pollOnce() {
  await loadCfg();
  if (!cfg.enabled || !cfg.token) return;
  const base = cfg.bridge.replace(/\/$/, "");
  const res = await fetch(base + "/poll", { headers: { "X-Boons-Token": cfg.token } });
  if (!res.ok) throw new Error("bridge " + res.status);
  const data = await res.json();
  if (!data.command) return;
  const result = await runCommand(data.command);
  await fetch(base + "/result", { method: "POST",
    headers: { "Content-Type": "application/json", "X-Boons-Token": cfg.token },
    body: JSON.stringify({ id: data.command.id, result }) });
}
async function loop() {
  if (polling) return; polling = true;
  for (;;) {
    try { await pollOnce(); } catch (e) { /* bridge down: back off, stay quiet */ await new Promise(r => setTimeout(r, 3000)); }
    await new Promise(r => setTimeout(r, 700));
  }
}
loadCfg().then(loop);
if (typeof module !== "undefined") module.exports = { COMMANDS, checkUrl, tabInfo };
