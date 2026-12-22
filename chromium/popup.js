const browser = chrome;
"use strict";
const $ = id => document.getElementById(id);
async function render() {
  const cfg = await browser.storage.local.get({ enabled: false, bridge: "http://127.0.0.1:8765", token: "", log: [] });
  $("bridge").value = cfg.bridge; $("token").value = cfg.token;
  $("toggle").textContent = cfg.enabled ? "Tab control ON — click to pause" : "Enable tab control";
  $("toggle").className = cfg.enabled ? "on" : "";
  $("status").textContent = cfg.enabled ? "Listening to " + cfg.bridge : "Paused. No commands accepted.";
  $("log").textContent = (cfg.log || []).slice(-8).map(e => e.at.slice(11, 19) + " " + e.text).join("\n");
}

// Save bridge/token as they are typed or pasted. Previously they only saved
// on the toggle click, so pasting a fresh token while already ON silently
// kept polling with the old token until the user paused and re-enabled.
let saveTimer = null;
function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveNow, 300);
}
async function saveNow() {
    saveTimer = null;
    const bridge = $("bridge").value.trim() || "http://127.0.0.1:8765";
    const token = $("token").value.trim();
    if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/?$/.test(bridge)) {
      // Never persist a remote bridge; still save the token so a paste is
      // not lost while the bridge field is being corrected.
      await browser.storage.local.set({ token });
      $("status").textContent = "Token saved. Bridge must be localhost (127.0.0.1). Refusing remote bridge.";
      return;
    }
    await browser.storage.local.set({ bridge, token });
    const cfg = await browser.storage.local.get({ enabled: false });
    $("status").textContent = cfg.enabled
      ? "Listening to " + bridge + ". Token saved."
      : "Paused. No commands accepted. Token saved.";
}
function flushSave() { if (saveTimer) { clearTimeout(saveTimer); saveNow(); } }
window.addEventListener("pagehide", flushSave);
document.addEventListener("visibilitychange", () => { if (document.hidden) flushSave(); });
$("bridge").addEventListener("input", scheduleSave);
$("bridge").addEventListener("blur", flushSave);
$("token").addEventListener("blur", flushSave);
$("token").addEventListener("input", scheduleSave);

$("toggle").addEventListener("click", async () => {
  const cfg = await browser.storage.local.get({ enabled: false });
  const bridge = $("bridge").value.trim() || "http://127.0.0.1:8765";
  if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/?$/.test(bridge)) {
    $("status").textContent = "Bridge must be localhost (127.0.0.1). Refusing remote bridge.";
    return;
  }
  await browser.storage.local.set({ enabled: !cfg.enabled, bridge, token: $("token").value.trim() });
  render();
});
render();
