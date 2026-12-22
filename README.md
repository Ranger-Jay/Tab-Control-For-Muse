# Tab Control for Muse

**Free, open-source tab control for a local AI orchestrator.**

I built Tab Control for Muse with Boons, my AI collaborator, at Buddy Research Labs. Buddy Research Labs is a one-human lab. This is an independent project, not a Meta product.

Tab Control for Muse lets a local orchestrator drive signed-in browser tabs through a small bridge on the same computer. It is paused by default. It accepts structured commands only. It does not send data to Buddy Research Labs, a developer server, an analytics provider, or any other third party.

![Tab Control for Muse](screenshot-1.png)

## Status

Status as of Dec 19, 2026:

- GitHub `main` carries v1.0.7. v1.0.3 sleep fix, v1.0.4 popup autosave, v1.0.5 Boons Bee Badge icon, v1.0.6 docs, and v1.0.7 canonical homepage metadata were each cut as their own version.
- Firefox: v1.0.2 live on [Mozilla Add-ons](https://addons.mozilla.org/en-US/firefox/addon/tab-control-for-muse/).
- Chrome: v1.0.6 live on the [Chrome Web Store](https://chrome.google.com/webstore/detail/cmimpigglcfeempjflinkenmdagidnkd) with the Boons Bee Badge icon, published Dec 19, 2026.
- Edge: v1.0.0 live on Microsoft Edge Add-ons as [Boons Tab Control](https://microsoftedge.microsoft.com/addons/detail/boons-tab-control/afjhibalgflfbbggfikljfeamnnklifj). Rename to Tab Control for Muse and version catch-up are still pending.
- Safari: phase 2. I am not paying Apple $99 per year for this yet.
- DuckDuckGo: no third-party extensions by design.

Store status changes only when a listing is verified live. A submitted package is not a published package.

## Why I built it

Firefox had no first-party way for a local agent to drive tabs. I needed my main orchestrator to work in Firefox on Nexus, a low-RAM Linux machine, without keeping a heavier browser open just for tab control.

RAM guidance from my Nexus work: 8 GB can run 3 agents, laggy. 16 GB is fine. 32 GB is better for 5 or more agents.

The interesting part is not that tab control is new. The interesting part is that a local agent can drive a lighter browser through a narrow, inspectable, localhost-only control path.

## Verified evidence

| Date | Environment | Check | Result | Limit |
|---|---|---|---|---|
| Dec 15, 2026 | Nexus, Firefox 162 | Ping, list tabs, open page, read page text through local bridge | Passed | Early live verification |
| Dec 15, 2026 | CLI Crew Buddy gate | Extension and bridge checks in crew gate | 71 of 71 passed | Gate evidence, not store approval |
| Dec 16, 2026 | Nexus, Firefox temporary add-on v1.0.2 | List, open example.com, text, text 4 | Passed after pause/enable wake workaround | Found Manifest V3 background sleep bug |
| Dec 16, 2026 | Nexus, Firefox temporary add-on v1.0.3 | Enable about 12:30 PM EST, leave popup untouched about 10 minutes, run list with no toggle | Passed. List returned 3 tabs in 0.323 seconds | Live Firefox verification. Worst-case alarm wake latency was not observed in this pass |
| Dec 16, 2026 | Nexus, Firefox temporary add-on v1.0.4 | Edit token field while tab control was ON, no toggle, then run list | Passed. Status read "Listening to http://127.0.0.1:18765. Token saved." List returned 3 tabs in 0.141 seconds | Live Firefox verification. Chromium popup behavior is mock-tested, not live-verified yet |
| Dec 16, 2026 | Nexus, Firefox temporary add-on v1.0.5 | Load Bee Badge icon candidate, check Enabled list and Extensions menu, run list | Passed. Headset bee showed in Enabled list and Extensions menu. List returned 4 tabs in 0.304 seconds | Pinned toolbar icon was stale until a redraw trigger, either tab switching or a slight window resize |
| Dec 16, 2026 | Local test suite | Bridge, background, and popup autosave tests | Passed in candidate gates recorded in the changelog | Local verification only, not hosted CI and not store approval |

Evidence rule: local tests, Nexus live tests, hosted CI, and store review are different claims. This README keeps them separate.

## Safety model

- Paused by default. Nothing happens until I enable tab control in the popup.
- Localhost only. Commands come only from the bridge running on the same computer at `127.0.0.1`.
- Token authenticated. Every bridge request needs the token shown by `bridge.py serve`.
- Token paste is trimmed and autosaved. The popup autosaves the bridge URL and token about 300 ms after typing or pasting, trims accidental leading or trailing spaces and newlines so they never become part of the saved token, refuses non-localhost bridge URLs, and confirms "Token saved" in the status line without showing the secret. This was live-verified on Nexus Firefox Dec 16, 2026: adding a trailing space while tab control was ON showed 33 password dots in the field, the saved token stayed the clean 32-character code, and `list` answered in 0.141 seconds with no pause/enable toggle.
- Trim is paste hygiene, not camouflage and not encryption. It stops accidental spaces or newlines from becoming part of the saved secret. It does not hide a token from somebody who intercepts it.
- Structured actions only. There is no arbitrary JavaScript or eval command.
- Privileged browser pages are blocked.
- Kill switch. The popup toggle pauses command handling and shows recent action log entries.
- No cloud, no analytics, no tracking, no advertising, no sale or sharing of user data. See [PRIVACY.md](PRIVACY.md).

Honest limit: while tab control is enabled, whoever holds the token can drive signed-in tabs. Treat the token like a password. Pause tab control when it is not in use.

## Permissions

| Permission | Why it exists | Data boundary |
|---|---|---|
| `tabs` | List, open, close, activate, reload, and inspect tab title, URL, and status | Current open tabs only, sent only to the localhost bridge when commanded |
| `activeTab` | Act on the current tab for page commands | User-enabled tab control only |
| `scripting` | Run fixed structured page functions for text, click, type, and scroll | No arbitrary JavaScript command is exposed |
| `storage` | Save enabled state, bridge URL, token, and short action log | Browser local storage on the device |
| `alarms` | Wake the Manifest V3 background script so it can check the localhost bridge while enabled | Local timer only. Collects and sends no data |
| `<all_urls>` host permission | Let the orchestrator act on pages the user has not pre-approved one by one | Bounded by pause toggle, localhost bridge, and token |

The `alarms` permission returned in v1.0.3 as part of the sleep fix. Store submissions after v1.0.2 need that justification stated plainly: local watchdog timer only, no data collection.

## Quick start

Start the bridge:

```bash
python3 bridge.py serve
```

The bridge prints a token. Keep that terminal running.

Install the extension from a store listing when one is verified live, or load `firefox/manifest.json` as a temporary add-on in Firefox for testing. Temporary add-ons unload when Firefox closes.

Open the Tab Control for Muse popup, paste the token, and click **Enable tab control**. The popup autosaves the bridge URL and token after paste, trims accidental spaces or newlines, and confirms "Token saved" without showing the secret.

Drive tabs from a second terminal:

```bash
BOONS_TAB_TOKEN=<token> python3 bridge.py list
BOONS_TAB_TOKEN=<token> python3 bridge.py open https://example.com
BOONS_TAB_TOKEN=<token> python3 bridge.py text
```

For safer token entry in bash, paste the token at a hidden prompt:

```bash
read -rsp "Bridge token: " BOONS_TAB_TOKEN; echo; export BOONS_TAB_TOKEN
python3 bridge.py list
```

The chat window does not need to stay open. The browser needs to be running, the extension installed, the bridge running, and tab control enabled.

## Commands

```text
ping
list
open <url>
navigate <url>
close [tabId]
activate [tabId]
reload [tabId]
text [tabId]
click --text "Sign in"
click --selector "#id"
type --selector "#q" --text "hello" --submit
scroll --dy 600
screenshot out.png
```

Plain `text` reads the active tab. `text <tabId>` reads a specific tab even if focus changes.

Full help:

```bash
python3 bridge.py --help
```

## Architecture

```text
Orchestrator or CLI
        |
        | HTTP command with token header
        v
bridge.py on 127.0.0.1:8765
        ^
        | long-poll for command, post result
        |
Extension background script
        |
        | structured browser APIs
        v
Signed-in browser tabs
```

Components:

| Component | Responsibility |
|---|---|
| Popup | Enable or pause tab control, autosave bridge URL and token with trim, refuse remote bridges, show status and recent action log |
| Background script | Long-poll the localhost bridge while enabled, execute structured commands, post results |
| Alarms watchdog | Wake the Manifest V3 background script after browser idle unload |
| `bridge.py` | Localhost HTTP bridge and CLI. Holds command queue and results in memory |
| Browser storage | Enabled state, bridge URL, token, and short action log on the device |

The bridge binds `127.0.0.1` only. The popup refuses non-localhost bridge URLs.

Plain JavaScript runs in the browser. Python standard library runs the local bridge. No framework, no bundler, no minification, no remote code.

## Browser coverage

| Browser | Package | Status |
|---|---|---|
| Firefox | `firefox/` | v1.0.2 live on [Mozilla Add-ons](https://addons.mozilla.org/en-US/firefox/addon/tab-control-for-muse/). v1.0.3 to v1.0.7 are on GitHub, verified or prepared on Nexus, not store-live on Firefox yet |
| Chrome | `chromium/` | v1.0.6 live on the [Chrome Web Store](https://chrome.google.com/webstore/detail/cmimpigglcfeempjflinkenmdagidnkd) with the Boons Bee Badge icon, published Dec 19, 2026 |
| Edge | `chromium/` | v1.0.0 live on [Microsoft Edge Add-ons](https://microsoftedge.microsoft.com/addons/detail/boons-tab-control/afjhibalgflfbbggfikljfeamnnklifj) under the old Boons Tab Control name. Rename to Tab Control for Muse and version catch-up still owed |
| Brave, Opera, Vivaldi | `chromium/` | Same Chromium package shape. Live idle behavior not yet verified in those browsers |
| Safari | Not yet | Phase 2 |
| DuckDuckGo | Not supported | No third-party extensions by design |

## Repository layout

```text
.
|-- README.md                 Product explanation, status, evidence, safety, versioning
|-- CHANGELOG.md              Release notes by version
|-- PRIVACY.md                Privacy policy and data boundaries
|-- SECURITY.md               Security reporting and token handling guidance
|-- CONTRIBUTING.md           Contribution rules and test expectations
|-- LICENSE                   MIT license text and scope note
|-- bridge.py                 Localhost bridge and CLI, Python standard library only
|-- test_bridge.py            Bridge tests
|-- test_background.js        Background script tests with mocked browser APIs
|-- test-popup-autosave.js    Popup autosave tests for Firefox and Chromium
|-- firefox/                  Firefox Manifest V3 package
|   |-- manifest.json         Firefox manifest and Gecko settings
|   |-- background.js         Firefox background event page logic
|   |-- popup.html            Popup markup and styles
|   |-- popup.js              Popup state, autosave, trim, toggle behavior
|   |-- icons/                Boons Bee Badge icons at 48, 96, and 128 px
|   |-- README.md             Firefox package notes
|   `-- LICENSE               Package license copy
|-- chromium/                 Chromium Manifest V3 package
|   |-- manifest.json         Chromium manifest and service worker declaration
|   |-- background.js         Chromium service worker logic
|   |-- popup.html            Popup markup and styles
|   |-- popup.js              Popup state, autosave, trim, toggle behavior
|   |-- icons/                Boons Bee Badge icons at 48, 96, and 128 px
|   |-- README.md             Chromium package notes
|   `-- LICENSE               Package license copy
|-- logo-300.png              Store and project logo, Boons Bee Badge
|-- logo.svg                  Editable Boons Bee Badge source
|-- screenshot-1.png          Store screenshot
|-- screenshot-2.png          Store screenshot
|-- screenshot-3.png          Store screenshot
`-- boons-tab-control-*.zip   Store submission packages by version
```


## Versioning policy

I use one version per commit and one commit per version. A fix and a feature are separate versions. A small fix still gets its own patch advance.

Reasons:

- Reviewers can see exactly what changed.
- Rollback is honest. A bad version can be identified without untangling bundled work.
- Store submissions can be traced to one commit, one tag, and one package hash.
- Documentation and tests ship with the code they describe.

Tags are immutable once pushed. History is preserved. I do not squash release history into a single manufactured commit.

## Version history

| Version | Date | Change | Evidence and status |
|---|---|---|---|
| v1.0.0 | Dec 15, 2026 | First public extension and bridge package | Firefox live check Dec 15, 2026 |
| v1.0.1 | Dec 15, 2026 | Removed unused alarms permission for Chrome draft | Package rebuild and syntax checks |
| v1.0.2 | Dec 16, 2026 | Renamed public product to Tab Control for Muse, refreshed screenshots and store packages | Live on Chrome and Firefox. Nexus list, open, and text passed after wake workaround |
| v1.0.3 | Dec 16, 2026 | Manifest V3 sleep fix with long-polling and alarms watchdog | On GitHub. Nexus Firefox idle test passed, list 3 tabs in 0.323 seconds after about 10 minutes untouched, no toggle. Included in the Chrome v1.0.6 package, live Dec 19, 2026 |
| v1.0.4 | Dec 16, 2026 | Popup autosave for bridge URL and token, with trim and remote bridge refusal | On GitHub. Nexus Firefox live pass, Token saved status while ON, list 3 tabs in 0.141 seconds. Included in the Chrome v1.0.6 package, live Dec 19, 2026 |
| v1.0.5 | Dec 16, 2026 | Boons Bee Badge icon tribute, headset bee replacing striped circle | On GitHub. Nexus Firefox Enabled list and Extensions menu showed bee, list 4 tabs in 0.304 seconds. Bee icon live on Chrome in v1.0.6, published Dec 19, 2026 |
| v1.0.6 | Dec 16, 2026 | Oracue docs standardization: README, changelog, security, contributing, package docs | On GitHub. No code behavior change. Submitted to Chrome Dec 18, 2026, published live Dec 19, 2026 |
| v1.0.7 | Dec 19, 2026 | Canonical homepage URL in Chromium and Firefox manifests | On GitHub. Metadata only, no code behavior change. Prepared for Edge rename submission; Chrome and Firefox store catch-up separate |

## Testing

Run local checks before any release:

```bash
python3 -m unittest test_bridge -v
node test_background.js
node test-popup-autosave.js
node --check firefox/background.js
node --check firefox/popup.js
node --check chromium/background.js
node --check chromium/popup.js
python3 -m py_compile bridge.py
```

Release gate:

- Relevant tests pass unpiped with exit code checked.
- Manifest JSON parses for Firefox and Chromium.
- Package zip contents match the intended file set.
- Package hashes are recorded.
- Nexus live test covers list, open, and text when behavior changes.
- Sleep-fix releases also cover the idle test without toggling.
- Store status is verified from the public listing before any live claim.

## Free and open source rationale

Tab Control for Muse is free. The extension is MIT licensed as stated in [LICENSE](LICENSE), with the scope note in that file still to be clarified before any whole-repository license claim is made.

Safety power should not be paywalled. The pause toggle, localhost boundary, token auth, and structured command set are part of the product trust model, not premium features.

I would rather earn adoption and trust with a useful free extension, then charge for scale, collaboration, and workflow products where the value is clearer.

## Known limitations

- While enabled, whoever holds the token can drive signed-in tabs.
- The bridge must run on the same computer as the browser.
- Temporary Firefox add-ons unload when Firefox closes until AMO signing and approval allow permanent install.
- Firefox may cache the old toolbar/action icon after a temporary add-on icon update. Lesson from Nexus Firefox Dec 16, 2026: v1.0.5 Bee Badge showed correctly in the Enabled list and Extensions menu while the pinned toolbar button still showed the old striped circle. The pinned icon corrected after a redraw trigger, either tab switching or a slight window resize, possibly with reopening the extensions menu. If the pinned icon looks stale after an update, switch tabs, resize the window slightly, reopen the extensions menu, reload the temporary add-on, or unpin/repin the toolbar button before assuming the package icon is wrong.
- Plain `text`, `click`, `type`, `scroll`, and `screenshot` act on the active tab unless a tab ID is supplied.
- Privileged browser pages are blocked.
- Safari is not supported yet.
- DuckDuckGo browser does not support third-party extensions.
- Timed-out queued commands do not expire yet. A command that times out in the CLI can remain queued in the bridge and execute late when the extension next polls. Treat that as a known limit until the queued-command expiry version ships. Pause tab control and restart the bridge if a stale action would be unsafe.
- Chromium idle behavior is not live-verified yet. Firefox sleep behavior was verified on Nexus. Do not claim Chrome, Edge, or Brave sleep behavior is proven until tested in that browser.

## Gaps and next work

- Submit the Firefox v1.0.7 package to Mozilla Add-ons after the v1.0.2 approval settles.
- Timed-out queued command expiry as its own version.
- License scope clarification as its own docs or legal decision. GitHub may report NOASSERTION while the scope note remains.
- Edge rename to Tab Control for Muse and version catch-up now that Microsoft has published v1.0.0.
- Chromium live idle verification in Chrome, Edge, or Brave.
- Safari phase 2 decision.
- Optional local file companion publication decision.

## Support

Support email: support@buddyresearchlabs.com

GitHub: https://github.com/Ranger-Jay/Tab-Control-For-Muse

Please do not send bridge tokens, passwords, private page content, or screenshots with secrets in support requests.

## Contributing

Contributions should keep the safety model narrow: paused by default, localhost only, token authenticated, structured actions only. See [CONTRIBUTING.md](CONTRIBUTING.md).

Before proposing a change:

- Keep one change per version.
- Add or update tests for behavior changes.
- Update README, privacy, and changelog when user-visible behavior changes.
- Do not add analytics, remote code, arbitrary JavaScript execution, or cloud relay paths.

## License

MIT for the Tab Control for Muse browser extension in this directory, as stated in [LICENSE](LICENSE). The license file includes a scope note saying no license is granted for the rest of the repository by that file. I am not silently widening that legal scope in a docs version. Whole-repository license clarity is a separate Jay decision.

Built by Jay with Boons, my AI collaborator, at Buddy Research Labs. Independent project, not a Meta product.

## Companion

Part of the Buddy Research Labs family: CLI Crew Buddy runs your agents in terminals. Tab Control for Muse lets an agent work in your browser. Each works alone. Together they cover the whole desk.

Store listing line for the next store update: Pairs well with CLI Crew Buddy, a board for running and watching your agent CLIs in one place. Tab Control works on its own too.
