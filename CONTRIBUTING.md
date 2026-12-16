# Contributing

I built Tab Control for Muse with Boons, my AI collaborator, at Buddy Research Labs. Buddy Research Labs is a one-human lab. This is an independent project, not a Meta product.

Contributions are welcome if they keep the safety model narrow and the evidence honest.

## Ground rules

- One version per commit and one commit per version. A fix and a feature are separate versions. Do not bundle unrelated changes.
- Keep the safety model narrow: paused by default, localhost only, token authenticated, structured actions only.
- Do not add analytics, tracking, advertising, remote code, arbitrary JavaScript execution, cloud relay paths, or data sale or sharing.
- Do not weaken the pause toggle, localhost boundary, token check, privileged-page blocking, or remote bridge refusal.
- Never commit a real bridge token, password, private page content, private tab title, or screenshot with secrets.
- Public copy uses "I" for Jay and Buddy Research Labs, names Jay only, and avoids em dashes.
- Claims must separate local tests, Nexus live tests, hosted CI, and store review. Do not claim a store listing is live until the public listing loads.

## Before proposing a change

1. State the single scope of the change.
2. Add or update tests for behavior changes.
3. Update README, privacy, security, package docs, and changelog when user-visible behavior changes.
4. Run the relevant gate unpiped and check the exit code.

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

5. Verify both manifests parse as JSON and permissions match the intended change.
6. Rebuild package zips only for the version being prepared, keep the same file layout unless the change requires otherwise, and record hashes.

## Evidence expectations

- A local mock test is local evidence only.
- A Nexus Firefox live test is Firefox evidence only.
- Chromium behavior needs a Chromium browser check before it is claimed live-verified.
- Store approval needs a verified public listing.
- If a check cannot run, say so plainly and record the limit.

## Maintainer release discipline

Maintainer release commits are authored as Jay. Tags are immutable once pushed. History is preserved with no squash merges for release history. Store resubmission timing is a maintainer decision because replacing a package in review can reset review and may need new permission justification.

## Support

Support email: support@buddyresearchlabs.com

GitHub: https://github.com/Ranger-Jay/Tab-Control-For-Muse
