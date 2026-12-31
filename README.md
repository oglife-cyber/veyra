# veyra

A small, fast Android browser on Chromium's engine (Android System WebView), with its own interface.
Android 8.0 or newer. No account needed.

## Get the APK through GitHub
1. Create a repository and put everything in this folder at its root, including the hidden `.github` folder.
2. Recommended: in Settings → Secrets and variables → Actions, add `KEYSTORE_BASE64` and `KEYSTORE_PASS`
   (both are in the separate signing-key file). Never commit the key itself.
3. Push to `main`, or run the **veyra** workflow from the Actions tab.
4. Download `veyra.apk` from the release named **veyra**.

Build locally (Ubuntu/Debian): see the packages listed at the top of `build.sh`, then run `./build.sh`.
Tests: `node --test tests/core.test.js`, and `python3 tests/ui.test.py` (needs Playwright).

See `docs/PLAN.md` for the architecture, design and the comparison with Chrome.
