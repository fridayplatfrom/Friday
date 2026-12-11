# Browser-only prototype acceptance

15 November 2026. Friday Browser 0.1.0 is a separate extension; the existing desktop and connector sources were not modified for this implementation.

Validated:

- 16 unit/workflow checks pass: strict tool parsing, navigation scheme rejection, selected-tab scope, sensitive-field metadata, duplicate task admission, duplicate approvals, final reply delivery and interruption without replay.
- A real Chromium instance loaded the extension into a fresh temporary profile. A synthetic model website used the existing ChatGPT DOM adapter and requested read → approved fill → read → approved click → read. The local form server observed exactly **one** submission. The full final reply returned to Friday, all five receipts completed, and no page JavaScript errors occurred.
- The password field's value did not appear in returned page results. A stale document receipt was rejected without another submission.
- The panel, connection view, task tab selection, approval cards and home were exercised in the actual extension origin.
- Syntax checks pass. The extension package includes its pinned provider scripts and locally generated icons and needs no build/runtime dependencies after loading.

This is **not** a live ChatGPT test: the model website was an explicitly routed fixture in the isolated browser. The original user's ChatGPT security block was left alone. No production account was used, no permissions were changed in the user's Chrome profile, and the new extension has not been loaded there automatically.

The other provider adapters are included from Friday's existing catalog but have not been live-accepted in this new standalone execution loop. Existing provider-specific login, quota and selector limitations remain. Extension workers can suspend; recovery is fail-closed and manual rather than a guarantee of uninterrupted execution. Screenshots require Chrome's capture permission for the active tab. Some sites require trusted input that this DOM-only prototype does not emulate.

Evidence: `output/playwright/friday-browser/result.json`, `unit-tests.log`, `panel.png`, `home.png`, and `complete.png` in the repository root. Temporary failed-test diagnostics are not included in the release ZIP.
