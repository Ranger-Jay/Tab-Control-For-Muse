"use strict";
/* Focused tests for the MV3 background sleep fix (v1.0.3).
   Loads firefox/background.js and chromium/background.js in a vm with
   mocked browser/chrome APIs and fetch. Run: node test_background.js */
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const sleep = ms => new Promise(r => setTimeout(r, ms));

function makeWorld({ store, fetchImpl }) {
  const listeners = { storage: [], alarm: [], startup: [], installed: [] };
  const alarmState = { current: null, creates: [], clears: 0 };
  const api = {
    storage: {
      local: {
        async get(defaults) { return { ...defaults, ...store }; },
        async set(values) {
          const changes = {};
          for (const [k, v] of Object.entries(values)) {
            changes[k] = { oldValue: store[k], newValue: v };
            store[k] = v;
          }
          for (const fn of listeners.storage) fn(changes, "local");
        },
      },
      onChanged: { addListener: fn => listeners.storage.push(fn) },
    },
    alarms: {
      async get() { return alarmState.current; },
      async create(name, info) {
        alarmState.creates.push({ name, info });
        alarmState.current = { name, periodInMinutes: info.periodInMinutes };
      },
      async clear() { alarmState.clears++; alarmState.current = null; return true; },
      onAlarm: { addListener: fn => listeners.alarm.push(fn) },
    },
    runtime: {
      getManifest: () => ({ version: "1.0.3" }),
      onStartup: { addListener: fn => listeners.startup.push(fn) },
      onInstalled: { addListener: fn => listeners.installed.push(fn) },
    },
    tabs: { query: async () => [], get: async () => null },
    windows: { update: async () => {} },
    scripting: { executeScript: async () => [{ result: {} }] },
  };
  return { api, listeners, alarmState, store, fetchImpl };
}

function loadBackground(file, world, globalName) {
  const code = fs.readFileSync(path.join(__dirname, file), "utf8");
  const sandbox = {
    console, setTimeout, clearTimeout, AbortController, Date, JSON, Promise,
    fetch: world.fetchImpl,
    module: { exports: {} },
  };
  sandbox[globalName] = world.api;
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox, { filename: file });
  return sandbox.module.exports;
}

function jsonResponse(status, body) {
  return { ok: status >= 200 && status < 300, status, json: async () => body };
}

/* Fetch mock that records calls and honors abort signals like a browser. */
function recordingFetch(handler) {
  const calls = [];
  const impl = (url, options = {}) => {
    calls.push({ url, options });
    return new Promise((resolve, reject) => {
      const signal = options.signal;
      if (signal) {
        if (signal.aborted) return reject(new Error("aborted"));
        signal.addEventListener("abort", () => reject(new Error("aborted")), { once: true });
      }
      Promise.resolve()
        .then(() => handler(url, options, calls.length))
        .then(resolve, reject);
    });
  };
  impl.calls = calls;
  return impl;
}

async function testEnabledLoopAndDisable() {
  const store = { enabled: true, bridge: "http://127.0.0.1:8765", token: "tok", log: [] };
  const fetchImpl = recordingFetch(() => jsonResponse(200, { ok: true, command: null }));
  const world = makeWorld({ store, fetchImpl });
  const exports = loadBackground("firefox/background.js", world, "browser");

  assert.strictEqual(world.listeners.storage.length, 1, "storage listener top-level");
  assert.strictEqual(world.listeners.alarm.length, 1, "alarm listener top-level");
  assert.strictEqual(world.listeners.startup.length, 1, "startup listener top-level");
  assert.strictEqual(world.listeners.installed.length, 1, "installed listener top-level");
  assert.strictEqual(exports.constants.POLL_WAIT_SECONDS, 25);
  assert.strictEqual(exports.constants.ALARM_PERIOD_MINUTES, 0.5);

  await sleep(1600);
  assert.ok(fetchImpl.calls.length >= 2, "loop repolls, got " + fetchImpl.calls.length);
  assert.ok(fetchImpl.calls.every(c => c.url.includes("/poll?wait=25&client=")),
    "every poll is a 25s long-poll");
  assert.ok(fetchImpl.calls.every(c => c.options.headers["X-Boons-Token"] === "tok"));
  assert.strictEqual(world.alarmState.creates.length, 1, "watchdog created once");
  assert.strictEqual(world.alarmState.creates[0].info.periodInMinutes, 0.5);
  assert.ok(exports.isLoopRunning());

  // Alarm firing while loop runs must not start a duplicate loop.
  const before = fetchImpl.calls.length;
  world.listeners.alarm[0]({ name: exports.constants.ALARM_NAME });
  await sleep(800);
  const rate = fetchImpl.calls.length - before;
  assert.ok(rate <= 2, "no duplicate loop after alarm, +" + rate + " polls in 800ms");

  // Disable: loop stops and watchdog is cleared (paused means quiet).
  await world.api.storage.local.set({ enabled: false });
  await sleep(300);
  assert.strictEqual(exports.isLoopRunning(), false, "loop stopped on disable");
  assert.strictEqual(world.alarmState.current, null, "watchdog cleared on disable");
  const stoppedAt = fetchImpl.calls.length;
  await sleep(900);
  assert.strictEqual(fetchImpl.calls.length, stoppedAt, "no polls while disabled");
  console.log("ok - enabled loop, long-poll URL, watchdog, no duplicates, clean disable");
}

async function testCommandRoundTrip() {
  const store = { enabled: true, bridge: "http://127.0.0.1:8765", token: "tok", log: [] };
  let polls = 0;
  const fetchImpl = recordingFetch(url => {
    if (url.includes("/poll")) {
      polls++;
      if (polls === 1) {
        return jsonResponse(200, { ok: true, command: { id: "c1", action: "ping", args: {} } });
      }
      return new Promise(() => {}); // park like a real long-poll hold
    }
    return jsonResponse(200, { ok: true });
  });
  const world = makeWorld({ store, fetchImpl });
  loadBackground("firefox/background.js", world, "browser");
  await sleep(500);
  const resultPost = fetchImpl.calls.find(c => c.url.endsWith("/result"));
  assert.ok(resultPost, "result posted");
  const body = JSON.parse(resultPost.options.body);
  assert.strictEqual(body.id, "c1");
  assert.deepStrictEqual(body.result, { ok: true, pong: true, version: "1.0.3" });
  assert.ok(polls >= 2, "immediate repoll after command");
  await world.api.storage.local.set({ enabled: false });
  await sleep(200);
  console.log("ok - command executes, result posts, immediate repoll");
}

async function testAuthBackoffAndTokenFixRestart() {
  const store = { enabled: true, bridge: "http://127.0.0.1:8765", token: "wrong", log: [] };
  let authorized = false;
  const fetchImpl = recordingFetch(() =>
    authorized ? jsonResponse(200, { ok: true, command: null })
               : jsonResponse(401, { ok: false, error: "bad token" }));
  const world = makeWorld({ store, fetchImpl });
  loadBackground("firefox/background.js", world, "browser");
  await sleep(1200);
  assert.strictEqual(fetchImpl.calls.length, 1, "401 backs off instead of hammering");
  authorized = true;
  await world.api.storage.local.set({ token: "right" }); // popup fix wakes loop
  await sleep(500);
  assert.ok(fetchImpl.calls.length >= 2, "loop restarts on token change");
  assert.strictEqual(
    fetchImpl.calls[fetchImpl.calls.length - 1].options.headers["X-Boons-Token"], "right");
  await world.api.storage.local.set({ enabled: false });
  await sleep(200);
  console.log("ok - auth failure backs off, token fix restarts polling");
}

async function testDisabledStaysQuietThenEnableWakes() {
  const store = { enabled: false, bridge: "http://127.0.0.1:8765", token: "tok", log: [] };
  const fetchImpl = recordingFetch(() => jsonResponse(200, { ok: true, command: null }));
  const world = makeWorld({ store, fetchImpl });
  const exports = loadBackground("firefox/background.js", world, "browser");
  await sleep(600);
  assert.strictEqual(fetchImpl.calls.length, 0, "paused by default: no polls");
  assert.strictEqual(world.alarmState.creates.length, 0, "paused: no watchdog alarm");
  assert.strictEqual(exports.isLoopRunning(), false);
  await world.api.storage.local.set({ enabled: true });
  await sleep(500);
  assert.ok(fetchImpl.calls.length >= 1, "enable wakes polling");
  assert.strictEqual(world.alarmState.creates.length, 1, "enable creates watchdog");
  await world.api.storage.local.set({ enabled: false });
  await sleep(200);
  console.log("ok - disabled stays quiet, enable wakes loop and watchdog");
}

async function testChromiumShimLoads() {
  const store = { enabled: true, bridge: "http://127.0.0.1:8765", token: "tok", log: [] };
  const fetchImpl = recordingFetch(() => jsonResponse(200, { ok: true, command: null }));
  const world = makeWorld({ store, fetchImpl });
  const exports = loadBackground("chromium/background.js", world, "chrome");
  await sleep(500);
  assert.ok(fetchImpl.calls.length >= 1, "chromium service worker polls");
  assert.strictEqual(world.alarmState.creates.length, 1, "chromium watchdog created");
  assert.ok(exports.isLoopRunning());
  await world.api.storage.local.set({ enabled: false });
  await sleep(200);
  assert.strictEqual(exports.isLoopRunning(), false);
  console.log("ok - chromium shim loads, polls, watchdog, clean disable");
}

(async () => {
  await testEnabledLoopAndDisable();
  await testCommandRoundTrip();
  await testAuthBackoffAndTokenFixRestart();
  await testDisabledStaysQuietThenEnableWakes();
  await testChromiumShimLoads();
  for (const f of ["firefox/background.js","chromium/background.js"]) {
  const src = fs.readFileSync(path.join(__dirname,f),"utf8");
  assert.ok(!src.includes("currentAbort = controller;\n  let timedOut"), f+" fetch not config-abortable");
  assert.ok(src.includes("paused before command ran"), f+" paused result posted, CLI not hung");
}
for (const f of ["firefox/background.js","chromium/background.js"]) {
  const src = fs.readFileSync(path.join(__dirname,f),"utf8");
  assert.ok(src.includes("screenshot needs the active tab"), f+" screenshot rejects background tab");
}
for (const f of ["firefox/background.js","chromium/background.js"]) {
  const src = fs.readFileSync(path.join(__dirname,f),"utf8");
  assert.ok(!src.includes("https?|file"), f+" file: URLs blocked");
}
console.log("test_background.js: all scenarios passed");
})().catch(err => {
  console.error(err);
  process.exit(1);
});
