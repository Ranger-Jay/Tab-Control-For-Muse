# Tab Control for Muse, Chromium package

Version 1.0.6 local docs candidate. This package contains the v1.0.3 Manifest V3 sleep fix code, v1.0.4 popup autosave, and v1.0.5 Boons Bee Badge icon. Firefox behavior was live-verified on Nexus on Dec 16, 2026. Chromium idle behavior is not live-verified yet. Chrome Web Store review is still on v1.0.2, Microsoft Edge review is still on v1.0.0 under the internal name Boons Tab Control, and this candidate has not been pushed to GitHub or submitted to any store yet.

I built Tab Control for Muse with Boons, my AI collaborator, at Buddy Research Labs. Buddy Research Labs is a one-human lab. This is an independent project, not a Meta product.

This is the Chromium Manifest V3 package for Chrome, Edge, Brave, Opera, and Vivaldi shaped browsers. Store availability varies by browser. Do not claim a store listing is live until the public listing loads.

## How it works

```text
Orchestrator CLI -> bridge.py on 127.0.0.1, token auth
                         ^
                         | long-poll and result
                   Chromium extension, paused until enabled
                         |
                   Signed-in browser tabs
```

The chat window does not need to stay open. The browser needs to be running, the extension installed, the bridge running, and tab control enabled in the popup.

## Install for testing

Store install is not available until a store approves and publishes the listing.

Load unpacked for testing:

1. Start the bridge from the repository root: `python3 bridge.py serve`. It prints a token.
2. Open the browser extensions page, for example `chrome://extensions` or `edge://extensions`.
3. Enable Developer mode.
4. Click **Load unpacked** and pick this `chromium/` folder.
5. Open the Tab Control for Muse popup, paste the token, and click **Enable tab control**.
6. Drive it from a second terminal: `BOONS_TAB_TOKEN=<token> python3 bridge.py list`.

## Popup token autosave

The popup autosaves the bridge URL and token about 300 ms after typing or pasting. It trims accidental leading or trailing spaces and newlines so they never become part of the saved token, refuses non-localhost bridge URLs, and confirms "Token saved" without showing the secret.

Trim is paste hygiene, not camouflage and not encryption.

## Commands

`ping`, `list`, `open <url>`, `navigate <url>`, `close [tabId]`, `activate [tabId]`, `reload [tabId]`, `text [tabId]`, `click --text "Sign in"`, `click --selector "#id"`, `type --selector "#q" --text "hello" --submit`, `scroll --dy 600`, `screenshot out.png`.

Full help from the repository root: `python3 bridge.py --help`.

## Safety model

- Paused by default. The popup toggle is the kill switch.
- Localhost only. The bridge binds `127.0.0.1`, and the popup refuses remote bridge URLs.
- Token authenticated. Treat the token like a password.
- Structured actions only. No arbitrary JavaScript or eval command.
- Privileged browser pages are blocked.
- The `alarms` permission is a local watchdog timer only. It wakes the service worker after idle unload and collects no data.
- Honest limit: while enabled, whoever holds the token can drive signed-in tabs. Pause when not in use.
- Timed-out queued commands do not expire yet. Pause and restart the bridge if a stale action would be unsafe.
- Chromium sleep and idle wake behavior still needs a live browser check before it is claimed proven.

## Development checks

From the repository root:

```bash
node --check chromium/background.js
node --check chromium/popup.js
node test_background.js
node test-popup-autosave.js
python3 -m unittest test_bridge -v
```

License: see `LICENSE` in this folder and the root README license note.
