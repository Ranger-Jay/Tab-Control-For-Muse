# Privacy Policy

Tab Control for Muse is a local browser-control extension. It is paused by
default. Nothing is sent to Buddy Research Labs, a developer server, an
analytics provider, or any other third party.

## Data the extension handles

When you enable tab control, set a token, and run the companion bridge on
your own computer, the extension handles only the data needed to carry out
the structured tab commands you direct through that local bridge:

- **Authentication information:** the bridge token you enter. The popup
  autosaves the bridge URL and token about 300 ms after typing or pasting,
  trims accidental leading or trailing spaces and newlines so they never
  become part of the saved token, and refuses non-localhost bridge URLs.
  The token is stored in browser local storage on your device and sent only
  in a header to the bridge at `127.0.0.1` on the same computer. The popup
  confirms "Token saved" without showing the secret. Trim is paste hygiene,
  not camouflage and not encryption.
- **Web history:** the titles and URLs of your currently open tabs, when a
  tab-list or page command asks for them. The extension does not read your
  browser history database.
- **Website content:** page text and visible-tab screenshots, only when a
  command you direct asks the extension to read or capture them.
- **User activity:** a short local log of extension action names, times,
  and success or error status. The extension does not monitor your mouse,
  keyboard, scrolling, or network activity.

Settings, the token, and the action log are stored in browser local storage
on your device. Command results are sent only to the token-authenticated
bridge on your own machine (`127.0.0.1`). There is no cloud service, no
analytics, no tracking, no advertising, and no sale or sharing of user data.


## Limited Use

Use of information received from the extension adheres to the Chrome
Web Store User Data Policy, including the Limited Use requirements. Data is
used only to provide the local tab-control features described above.

The `alarms` permission is used only for a local watchdog timer that wakes the extension's background script so it can check your localhost bridge while tab control is enabled. It collects and sends no data.

Pause or uninstall the extension at any time to stop it. Removing the
extension removes its browser local storage according to your browser's
normal extension-removal behavior.

Contact: support@buddyresearchlabs.com
