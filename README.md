# Tab Control for Muse

**Free, open-source tab control for your local AI orchestrator.**

Firefox had no first-party way for a local agent to drive tabs. So we built one, verified it live, and open-sourced it. Built by Jay and Boons at Buddy Research Labs. Independent project, not a Meta product.

![Tab Control for Muse](screenshot-1.png)

## Why

Your main agent should not need a heavyweight browser to run a crew. On an 8 GB machine, Chrome was eating the RAM our agents needed. Firefox is the main Linux browser and far lighter. Now your orchestrator can drive it.

RAM guidance, demonstrated: **8 GB can run 3 agents, laggy. 16 GB fine. 32 GB for 5+ agents.**

## Verified live

Built and tested 15 Dec 2026 on Firefox 162: ping, list tabs, open a page, and read its text, all through the local bridge. 71 of 71 checks passed in the CLI Crew Buddy gate.

Local v1.0.4 candidate (not yet submitted): popup bridge/token autosave on paste/typing, on top of the v1.0.3 sleep fix (long-polling bridge plus alarms watchdog), live-verified on Nexus Firefox Dec 16, 2026 after about 10 minutes untouched (list answered in 0.323s, no toggle wake-up). The store listings below are still v1.0.2 in review.

## Safety first

- **Paused by default.** Nothing happens until you enable it in the popup.
- **Localhost only.** Commands come only from the bridge you run on your own machine (`127.0.0.1`), token-authenticated.
- **No arbitrary JavaScript command.** Structured actions only: list, open, navigate, read text, click, type, scroll, screenshot.
- **No cloud, no analytics, no data sent to us.** See [PRIVACY.md](PRIVACY.md).
- **Kill switch.** The popup toggle pauses everything and shows a log of recent actions.
- Privileged browser pages are blocked.

Honest limit: while enabled, whoever holds the token can drive your signed-in tabs. Treat the token like a password and pause when you are not using it.

## Quick start

```bash
python3 bridge.py serve        # prints a token
# Install the extension (store link, or load firefox/manifest.json as a temporary add-on)
# Click the 🐝 toolbar button, paste the token, Enable tab control
BOONS_TAB_TOKEN=<token> python3 bridge.py list
BOONS_TAB_TOKEN=<token> python3 bridge.py open https://example.com
BOONS_TAB_TOKEN=<token> python3 bridge.py text
```

The chat window does not need to stay open. The extension just needs to be installed, the browser running, and tab control toggled on.

## Commands

`ping` · `list` · `open <url>` · `navigate <url>` · `close [tabId]` · `activate [tabId]` · `reload [tabId]` · `text [tabId]` · `click --text "Sign in"` · `type --selector "#q" --text "hello" --submit` · `scroll --dy 600` · `screenshot out.png`

Full help: `python3 bridge.py --help`

## Browser coverage

| Browser | Status |
|---|---|
| Firefox | 🟡 [AMO listing](https://addons.mozilla.org/en-US/firefox/addon/tab-control-for-muse/), v1.0.2 awaiting review |
| Chrome | 🟡 Chrome Web Store v1.0.2 pending review, public link after approval |
| Edge / Brave / Opera / Vivaldi | 🟡 Microsoft Edge Add-ons in review, public link after approval |
| Safari | Phase 2 |
| DuckDuckGo | ❌ No third-party extensions by design. Use Firefox, Chrome, Edge, Brave, or Safari |

Your orchestrating agent needs a browser extension like this one, Muse's, or OpenAI's. Ours are free and open source.

## Layout

- `firefox/` Firefox MV3 package
- `chromium/` Chrome/Edge/Brave MV3 package
- `bridge.py` localhost companion bridge (stdlib only)
- `PRIVACY.md` privacy policy
- Release zips for store submission

## License

MIT. Free forever. Built by Jay and crew at Buddy Research Labs.

Interesting what one evening and a real problem can produce.
