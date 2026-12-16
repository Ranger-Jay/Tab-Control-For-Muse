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
