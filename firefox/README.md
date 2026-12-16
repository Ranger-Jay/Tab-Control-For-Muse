# Tab Control for Muse, Firefox package

Version 1.0.6 local docs candidate. This package contains the v1.0.3 Manifest V3 sleep fix, v1.0.4 popup autosave, and v1.0.5 Boons Bee Badge icon, all live-verified on Nexus Firefox on Dec 16, 2026. The Firefox store listing is still v1.0.2 awaiting Mozilla AMO review and is not public yet. This candidate has not been pushed to GitHub or submitted to AMO yet.

I built Tab Control for Muse with Boons, my AI collaborator, at Buddy Research Labs. Buddy Research Labs is a one-human lab. This is an independent project, not a Meta product.

Firefox is the first-class package because Firefox had no first-party local-agent tab control and is lighter than Chrome on low-RAM hosts like Nexus. RAM guidance from Nexus work: 8 GB can run 3 agents, laggy. 16 GB is fine. 32 GB is better for 5 or more agents.

## How it works

```text
Orchestrator CLI -> bridge.py on 127.0.0.1, token auth
                         ^
                         | long-poll and result
                   Firefox extension, paused until enabled
                         |
                   Signed-in Firefox tabs
```

The chat window does not need to stay open. Firefox needs to be running, the extension installed, the bridge running, and tab control enabled in the popup.

## Install for testing

Store install is not available until AMO approves and publishes the listing.

Temporary add-on install:

1. Start the bridge from the repository root: `python3 bridge.py serve`. It prints a token.
2. In Firefox open `about:debugging#/runtime/this-firefox`.
3. Click **Load Temporary Add-on** and pick this folder's `manifest.json`.
4. Open the Tab Control for Muse popup, paste the token, and click **Enable tab control**.
5. Drive it from a second terminal: `BOONS_TAB_TOKEN=<token> python3 bridge.py list`.

Temporary add-ons unload when Firefox closes. That is Firefox policy for unsigned extensions, not a bug.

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
- The `alarms` permission is a local watchdog timer only. It wakes the background script after idle unload and collects no data.
- Honest limit: while enabled, whoever holds the token can drive signed-in tabs. Pause when not in use.
- Timed-out queued commands do not expire yet. Pause and restart the bridge if a stale action would be unsafe.

## Firefox icon cache lesson

Firefox may cache the old pinned toolbar icon after a temporary add-on icon update. On Nexus Firefox Dec 16, 2026, the v1.0.5 Bee Badge showed correctly in the Enabled list and Extensions menu while the pinned button still showed the old striped circle. It corrected after a redraw trigger, either tab switching or a slight window resize. If the pinned icon looks stale, switch tabs, resize slightly, reopen the extensions menu, reload the temporary add-on, or unpin and repin before assuming the package icon is wrong.

## Development checks

From the repository root:

```bash
node --check firefox/background.js
node --check firefox/popup.js
node test_background.js
node test-popup-autosave.js
python3 -m unittest test_bridge -v
```

License: see `LICENSE` in this folder and the root README license note.
