# Friday Browser 0.6.2 — live Chrome diagnostics

The existing Chrome window was connected through the Playwright control extension, then inspected with the Computer Use skill at the user's request. No new browser window or profile was opened. Direct navigation by the Playwright bridge to Friday's extension URL returned `Not allowed`; that route was not bypassed. Computer Use could observe the already-open Friday side panel.

## Findings

- Friday displayed an interrupted sheet task, disabled Send, and `Save your draft in ChatGPT first`. The paired ChatGPT website showed an apparently empty composer and an earlier tool reply. This alone does not prove whether an earlier draft was real or a false detection. No draft was erased or sent.
- One explicit Reconnect attempt exposed the definitive Chrome error: the extension could not access the paired `chatgpt.com` URL. The toolbar also reported that Friday wanted site access. No attempt was made to bypass or automatically grant Chrome site permissions. The user was asked to grant access manually because Computer Use forbids acting on security/privacy permission requests.
- The real Google Sheets DOM had an unlabeled `#t-name-box`, an unlabeled formula-bar textbox and an unlabeled `#waffle-rich-text-editor`. The adapter previously reduced these to `INPUT`/`DIV`, and the name box could fall behind toolbar controls. The actual page exposed canvas cells with no `role=grid`.

## Changes

- Before probing/injecting a model listener, check the actual origin's host permission. Report `permission-required` and an actionable message, without submitting a probe/task.
- Reconnect now requests the selected provider's declared site origins directly from the user's click. If denied, it leaves the saved task intact and sends nothing. The user controls Chrome's permission prompt; no automatic approval is implemented.
- Only on real `docs.google.com/spreadsheets/d/` documents, label the three observed controls as Name box, Formula bar and Cell editor. Keep these labels independent of cell contents.
- Reserve snapshot space for the name box and editors. Return only validated, bounded A1 selected-range metadata, not formula/input values or arbitrary named ranges.
- Support `aria-labelledby` names on ordinary controls.

The adapter's read-only DOM logic was evaluated against the existing live Google Sheet, using an isolated listener shim rather than Chrome extension privileges. It returned all three intended labels and selected range A1. This checks the page adapter, not an installed extension/model round trip. An Add Sheet UI click from the previous interrupted turn has an unconfirmed outcome; it must not be repeated blindly. No test cell entry or saved-cell verification is claimed in this live session.

## Validation and remaining acceptance

`tests/sheet-semantics.test.mjs` covers stable labels, editor-content exclusion, bounded range metadata, `aria-labelledby` and unrelated-site isolation. The worker test checks that denied model access generates no model submissions or page actions and that readiness recovers once access is present. `output/playwright/friday-browser/regression-live-debug.log` records 105 passing extension tests. The combined original connector regression passes **224 tests**, recorded in `regression-v062.log`.

Live Friday → ChatGPT → Google Sheets → Friday completion remains blocked on the user's Chrome site grant and activation of the updated extension. Site access and extension reload were not changed through Computer Use. Existing login and chat history were left intact; no success or duplicate-free live cell edit is asserted. Earlier 0.6.1 synthetic-browser evidence remains separate.
