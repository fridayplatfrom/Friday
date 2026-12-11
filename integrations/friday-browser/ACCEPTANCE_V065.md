# Friday Browser 0.6.5 — editor filled, Send not clicked

The user reported that Friday populated ChatGPT's editor but did not press Send. Source inspection identified a concrete discovery gap: an editor's form was searched only for descendant buttons. HTML-associated controls can sit outside that subtree, so the adapter could leave a correct draft visible without finding its Send button. This gap is reproduced and fixed; the exact DOM/layout in the user's live ChatGPT tab remains unverified.

The shared adapter now includes controls explicitly owned by the editor's native form. For ChatGPT only, when none of its known Send controls exists, a unique native form submit can be used without relying on English labels/test IDs. A disabled known Send remains a boundary. Foreign forms, multiple enabled candidates, changed editor contents and uncertain prior submissions are not bypassed. There is still exactly one click per request; this fix adds no Enter/resend fallback.

Read-only health metadata now includes `contentBuild` and `sendControl` readiness. This helps distinguish a stale listener, unavailable control and ambiguous controls without returning the editor's text. The page listener build is `0.12.1-form-send`.

Validation:

- Combined regression: **355 passed**, zero failures/skips/cancellations (`send-final-regression.log`).
- Unit cases reproduce external form ownership, unique semantic submission, disabled known Send plus an alternative submit, foreign form ownership and ambiguity. Existing editor remount, human draft protection, receipt correlation and no-replay cases pass.
- Real Chrome extension smoke fixtures cover both an external associated Send and an unknown-label native submit, exercising introduction, task, browser read/fill/click results and the full final reply. Each fixture asserts five Send clicks for five accepted requests and one task form submission. Results are logged in `send-associated-chrome.log` and `send-semantic-chrome.log`.

Browser fixtures use simulated model pages in disposable Chrome profiles; they do not prove current live ChatGPT compatibility. Existing user login/profile state was not changed. The updated source must be reloaded into the existing Friday Browser extension, followed by a paired ChatGPT refresh (preserve human drafts first), before live acceptance.
