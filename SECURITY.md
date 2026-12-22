# Security Policy

Tab Control for Muse is a local browser-control extension. I built it with Boons, my AI collaborator, at Buddy Research Labs. Buddy Research Labs is a one-human lab. This is an independent project, not a Meta product.

## Reporting a security issue

Email support@buddyresearchlabs.com.

Please do not send bridge tokens, passwords, private page content, private tab titles, or screenshots with secrets. Describe the issue, the browser and version, the extension version, and the smallest safe reproduction you can share.

## Security model

- Paused by default. Nothing happens until tab control is enabled in the popup.
- Localhost only. Commands come only from the bridge running on the same computer at `127.0.0.1`.
- Token authenticated. Every bridge request needs the token shown by `bridge.py serve`.
- Popup autosave trims the token. The popup autosaves the bridge URL and token about 300 ms after typing or pasting, trims accidental leading or trailing spaces and newlines so they never become part of the saved token, refuses non-localhost bridge URLs, and confirms "Token saved" without showing the secret.
- Trim is paste hygiene, not camouflage and not encryption. It prevents accidental whitespace from becoming part of the saved secret. It does not protect a token that somebody intercepts.
- Structured actions only. There is no arbitrary JavaScript or eval command.
- Privileged browser pages are blocked.
- No cloud relay, analytics, tracking, advertising, sale, or sharing of user data.
- The `alarms` permission is a local watchdog timer only. It wakes the Manifest V3 background script so it can check the localhost bridge while enabled. It collects and sends no data.

## Token handling

Treat the bridge token like a password.

- Do not paste it into chat, GitHub, screenshots, social posts, logs, or support requests.
- Prefer hidden terminal entry when a CLI needs the token:

```bash
read -rsp "Bridge token: " BOONS_TAB_TOKEN; echo; export BOONS_TAB_TOKEN
```

- Pause tab control when it is not in use.
- Restart the bridge to rotate the token if it may have been exposed, then paste the fresh token into the popup. Autosave makes the fresh token take effect without a pause/enable toggle.
- Clear clipboards and temporary text files after moving a token between machines.

## Honest limits

- While tab control is enabled, whoever holds the token can drive signed-in tabs.
- The bridge must run on the same computer as the browser.
- Timed-out queued commands do not expire yet. A command that times out in the CLI can remain queued and execute late when the extension next polls. Pause tab control and restart the bridge if a stale action would be unsafe. Queued-command expiry is planned as its own version.
- Chromium idle behavior is not live-verified yet. Firefox sleep behavior was verified on Nexus on Dec 16, 2026.
- Chrome v1.0.6, Firefox v1.0.2, and Edge v1.0.7 are store-live as of Dec 20, 2026. Later versions are GitHub-only until Jay submits store updates.

## Scope

Security reports about the extension, popup, background script, bridge, token handling, permission use, and package contents are in scope.

Reports that require a stolen token, a compromised local machine, or a user deliberately enabling tab control and handing the token to an attacker are still useful if they show a way to reduce blast radius, but they are not the same as a remote compromise of a paused extension.
