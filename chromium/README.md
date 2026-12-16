# Tab Control for Muse

Version 1.0.5 local candidate: Boons Bee Badge icon, on top of the v1.0.4 popup autosave and v1.0.3 sleep fix (both live-verified on Nexus Firefox Dec 16, 2026). Store listings are still v1.0.2 in review.

Lightweight, **free and open-source** (MIT, see `LICENSE`) tab control so a
local orchestrator agent — Boons, or any CLI agent in CLI Crew Buddy — can
drive Firefox tabs the way Muse's extension drives Chrome. Built Firefox
first because Firefox is the main Linux browser, has no first-party
tab-control agent, and is far lighter than Chrome on low-RAM hosts like
Nexus (8 GB can run 3 agents, laggy; 16 GB fine; 32 GB for 5+ agents).

**Not published yet.** No AMO listing, no signing, no public release until
Jay says so. Until then it installs as a temporary add-on (below).

## How it works

```
orchestrator CLI ──HTTP──▶ bridge.py (127.0.0.1:8765, token auth)
                              ▲ poll / result
                        Firefox extension (paused until you enable it)
                              │
                        your signed-in Firefox tabs
```

The chat window does not need to stay open. The extension just needs to be
installed, Firefox running, and tab control toggled on in the popup.

## Install (temporary, for testing)

1. Start the bridge: `python3 bridge.py serve` — it prints a token.
2. In Firefox open `about:debugging#/runtime/this-firefox` →
   **Load Temporary Add-on…** → pick this folder's `manifest.json`.
   (Temporary add-ons unload when Firefox closes; that is Firefox policy
   for unsigned extensions, not a bug.)
3. Click the 🐝 toolbar button, paste the token, **Enable tab control**.
4. Drive it: `BOONS_TAB_TOKEN=<token> python3 bridge.py list`

## Commands

`ping`, `list`, `open <url>`, `navigate <url>`, `close [tabId]`,
`activate [tabId]`, `reload [tabId]`, `text [tabId]`,
`click --text "Sign in"` / `click --selector "#id"`,
`type --selector "#q" --text "hello" --submit`, `scroll --dy 600`,
`screenshot out.png`. Full help: `python3 bridge.py --help`.

## Safety model

- **Paused by default.** Nothing is accepted until you toggle it on; the
  popup toggle is the kill switch, and the last actions are logged there.
- **Localhost only.** The bridge binds `127.0.0.1`; the popup refuses any
  non-localhost bridge URL. Every request needs the token.
- **Structured actions only.** There is no arbitrary-JavaScript/eval
  command. Page actions are fixed functions (read text, click by
  selector/text, type into a field, scroll).
- **Privileged pages blocked.** Navigation to `about:`, `moz-extension:`,
  `data:`, `javascript:` etc. is refused (`about:blank` excepted).
- Honest limit: while enabled, whoever holds the token can drive your
  signed-in tabs. Treat the token like a password, keep the bridge on
  your own machine, and pause when you are not using it. The extension
  requests `<all_urls>` host permission because an orchestrator must act
  on pages you did not pre-approve one by one; the pause toggle plus
  localhost token are the controls that bound that power.

## Browser coverage plan

Firefox first (this build). Brave/Edge/Opera/Vivaldi are Chromium — the
same package shape with a Chrome manifest, validated next. Safari is
phase 2 (Xcode/App Store friction). DuckDuckGo browser cannot take
third-party extensions by design; use Chrome, Edge, Firefox, Brave, or
Safari for crew tab control. See `docs` gap analysis in the CLI Crew
Buddy goal files (`BROWSER-AGENT-EXTENSIONS.md`).

## Development

`node --check background.js popup.js`, `python3 -m py_compile bridge.py`,
repo gate `tests/test_board.py` includes extension manifest/bridge checks.
Package an unsigned `.xpi` for inspection with
`zip -r boons-tab-control.xpi manifest.json background.js popup.html popup.js icons`
(unsigned XPIs only install in Developer/ESR/Nightly with signatures
disabled, or as temporary add-ons).
