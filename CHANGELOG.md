# Changelog

All notable changes to Tab Control for Muse are recorded here by version.

I use one version per commit and one commit per version. A fix and a feature are separate versions. Tags are immutable once pushed.

## v1.0.19, Dec 21, 2026, companion cross-promo

- README family line: CLI Crew Buddy and Tab Control for Muse are companions, each works alone.
- Store listing companion line prepared for the next store update. No store submission in this version.

## v1.0.18, Dec 21, 2026, docs and packaging sync

- CHANGELOG and SECURITY updated through the Dec 21 review fixes; LICENSE scope note renamed to Tab Control for Muse.
- Added v1.0.18 Chromium and Firefox zips; removed stale v1.0.6 zips.
- No store submission; Jay decides store catch-up.

## v1.0.17, Dec 21, 2026, loop restart race and log isolation

- Re-enabling mid loop-exit queues a restart instead of being lost.
- logEvent failures are isolated and cannot mark a succeeded command as failed.

## v1.0.16, Dec 21, 2026, flush popup save on close

- Pending debounced popup save flushes on blur, pagehide, and visibility hidden, so pasting a token and immediately closing the popup no longer loses it.

## v1.0.15, Dec 21, 2026, bridge CLI polish

- Clean 'bridge not running' error instead of a URLError traceback.
- Tab ID 0 is treated as a real tab (`is not None`), not as missing.

## v1.0.14, Dec 21, 2026, avoid double submit on type --submit

- page.type submit now uses form.requestSubmit() when a form exists, otherwise a single Enter keydown, never both.

## v1.0.13, Dec 21, 2026, block file URLs

- tabs.open/navigate now allow only http/https (and about:blank); file: URLs are blocked so a bridge command cannot open local files.

## v1.0.12, Dec 21, 2026, optional browser target for shared bridge

- Extensions poll with a client ID (chromium/firefox); CLI `--browser chromium|firefox` targets one browser so commands are not split randomly when both poll one bridge. Untargeted commands still go to any poller.

## v1.0.11, Dec 21, 2026, expire orphaned bridge results

- Results arriving after CLI timeout or for unknown IDs expire after 300 seconds via a sweep on store and on await timeout, instead of staying in memory forever.

## v1.0.10, Dec 21, 2026, bridge request validation hardening

- Non-object JSON returns 400 instead of raising AttributeError.
- Token header compared as UTF-8 bytes; non-ASCII headers return 401 instead of raising TypeError.
- Command timeout must be finite and is capped to 1-300 seconds.

## v1.0.9, Dec 21, 2026, screenshot rejects background tabs

- captureVisibleTab only captures the active tab, so a background tabId now returns a clear error instead of the wrong tab's screenshot mislabeled with that tabId.

## v1.0.8, Dec 21, 2026, in-flight commands survive config change

- Poll and result fetches are no longer aborted by token/bridge edits or popup toggles, so a dequeued command and its result cannot be dropped.
- If paused while a command was in flight, an explicit paused error result is posted instead of hanging the CLI.
- Only backoff sleeps remain interruptible; config is re-read next cycle.

## v1.0.7, Dec 19, 2026, canonical homepage metadata

- Updated Chromium and Firefox manifest `homepage_url` from the old repository slug to `https://github.com/Ranger-Jay/Tab-Control-For-Muse`.
- Bumped both package manifests to 1.0.7.
- Metadata only. No code, permissions, icons, popup, bridge, or behavior change.
- Prepared for the Microsoft Edge rename and version catch-up submission. Chrome and Firefox store catch-up are separate submissions.

## v1.0.6, Dec 16, 2026, local docs candidate

Status: local candidate, not pushed to GitHub and not submitted to any store yet.

- Replaced the root README with the Oracue layout: status, why, verified evidence, safety, permissions, quick start, commands, architecture, browser coverage, repository layout, versioning policy, version history, testing, free rationale, known limitations, gaps, support, contributing, and license.
- Added this changelog.
- Added `SECURITY.md` with token handling, reporting route, and honest limits.
- Added `CONTRIBUTING.md` with one-version rule, test gate, and safety boundaries.
- Fixed stale Firefox and Chromium package README install text.
- Spelled out popup token autosave and trim security detail in README, privacy, security, and package docs.
- Recorded the Firefox stale pinned toolbar icon lesson from Nexus.
- Bumped package manifests to 1.0.6 for the docs candidate.
- No code behavior change. Bridge, background, popup, HTML, icons, logo, and screenshots are unchanged from v1.0.5.

## v1.0.5, Dec 16, 2026, local candidate

Status: local candidate, live-checked on Nexus Firefox, not pushed or submitted yet.

- Replaced the black and yellow striped circle with Boons Bee Badge A, a front-facing bee with headset and microphone, as a tribute to Boons.
- Updated Firefox and Chromium icons at 48, 96, and 128 px.
- Updated `logo-300.png`, added `logo.svg`, and refreshed screenshots that showed the old mark.
- Evidence: Nexus Firefox Enabled list and Extensions menu showed the headset bee. Pinned toolbar icon initially cached the old striped circle and corrected after a redraw trigger, either tab switching or a slight window resize. List returned 4 tabs in 0.304 seconds.

## v1.0.4, Dec 16, 2026, local candidate

Status: local candidate, live-verified on Nexus Firefox, not pushed or submitted yet.

- Popup bridge URL and token now autosave about 300 ms after typing or pasting.
- Token is trimmed so accidental leading or trailing spaces and newlines never become part of the saved token.
- Remote non-localhost bridge URLs are still refused and not saved, while the token paste is preserved.
- Status confirms "Token saved" without showing the secret and without stealing focus or caret.
- Evidence: Nexus Firefox token edit while tab control was ON showed "Listening to http://127.0.0.1:18765. Token saved." with no toggle. A trailing space made 33 password dots in the field while the saved token stayed the clean 32-character code. List returned 3 tabs in 0.141 seconds.

## v1.0.3, Dec 16, 2026, local candidate

Status: local candidate, live-verified on Nexus Firefox, not pushed or submitted yet.

- Fixed Manifest V3 background sleep killing timer polling.
- Bridge long-polling holds briefly and wakes immediately when a command is queued.
- Extension background runs a continuous long-poll loop while enabled, with error and auth backoff.
- Added `alarms` watchdog permission so the browser can wake the background script after idle unload.
- CLI command timeout raised so a sleeping background has time to wake and answer.
- Evidence: Nexus Firefox enabled about 12:30 PM EST Dec 16, 2026, popup untouched about 10 minutes, list returned 3 tabs in 0.323 seconds with no pause/enable wake-up toggle.

## v1.0.2, Dec 16, 2026

- Renamed the public product to Tab Control for Muse.
- Refreshed popup titles, manifest name and description, screenshots, and store packages.
- Submitted Chromium v1.0.2 to Chrome Web Store, pending review.
- Submitted Firefox v1.0.2 to Mozilla AMO, awaiting review.
- Nexus Firefox list, open example.com, text, and text 4 passed after the pause/enable wake workaround, which exposed the Manifest V3 sleep bug fixed in v1.0.3.

## v1.0.1, Dec 15, 2026

- Removed the then-unused `alarms` permission for the Chrome draft package.
- Rebuilt Chromium package and ran syntax checks.

## v1.0.0, Dec 15, 2026

- First public extension and bridge package.
- Firefox and Chromium Manifest V3 packages with structured tab commands through a localhost token-authenticated bridge.
- Live Firefox check on Nexus: ping, list tabs, open a page, and read page text.
- Edge v1.0.0 submitted under the internal name Boons Tab Control and entered Microsoft review.
