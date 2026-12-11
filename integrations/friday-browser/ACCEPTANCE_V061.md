# Friday Browser 0.6.1 — spreadsheet keyboard diagnostics

## Reproduced gap and change

The 0.6.0 executor offered DOM field replacement and seven navigation keys. Its snapshot did not enumerate keyboard grids or role-based textbox/combobox controls. A canvas-backed spreadsheet therefore could have no usable cell target even though ordinary forms worked. Filling a Name box selects a range; it does not write cell data. This is a source-confirmed capability gap, not proof of the particular failure in the user's signed-in Google Sheet.

0.6.1 adds a separate approved `type` action: fixed Chrome debugger key-down/up commands for literal Unicode text. It does not use Ctrl+A, implicitly commit, paste a hidden rectangle or run model JavaScript. It accepts 1–1000 characters without tabs, newlines or control characters; cells must be navigated explicitly. Native controls must already be enabled. Optional, strictly enumerated modifiers and F2/Home/End/Backspace/Delete support editing. Frame-local native input remains unsupported. Unavailable native controls are rejected before an execution receipt starts.

Snapshots reserve space for visible keyboard grids/textboxes/comboboxes before ordinary toolbar controls consume the 100-element cap. They expose read-only metadata and canvas limitations. `aria-readonly` and `aria-disabled` targets cannot be edited. Element receipts, page scope, provider-tab protection, approval and uncertain-action recovery remain in force. A grid cannot be filled as if it were a text field. Model guidance requires selecting the intended cell, committing, then observing evidence; a dispatched key is not treated as a verified saved cell.

## QA inventory and evidence

All evidence is under `output/playwright/friday-browser/`.

The combined extension and original connector regression run passes **220 tests**, recorded in `regression-v061.log`. Approval clicks are now bound to the rendered action ID rather than whichever pending action a newer state happens to contain; stale IDs remain rejected by the existing worker controls.

| Claim or state | Check | Evidence |
| --- | --- | --- |
| Type, commit and full formatted reply | Original connector introduction, read, approved type, approved Enter, returned saved-cell label | `sheets-v061/result.json`, `sheets-v061/answer.png` |
| Refresh does not duplicate work | Refresh pending approval and completed chat; one task cell commit and five model messages total | Same |
| Name box navigation | Select B1/C2/D3/A4 using original fill plus Enter, type and commit separately | Same |
| Non-ASCII and symbols | Hindi, initial emoji, accented text, quotes, angle brackets and a formula string retained exactly | Same |
| Editing and cancellation | F2 → Ctrl+A in the actual cell editor → replacement; Escape discards an uncommitted edit | Same |
| Read-only target | `aria-readonly` rejects prepare before input | Same |
| Busy toolbar | Keyboard grid remains discoverable alongside 115 toolbar buttons | `tests/sheets-browser-smoke.mjs` |
| Persistence | Reload disposable sheet; local cell values remain | `sheets-v061/sheet.png` |
| Failure and schema boundaries | Invalid key/modifier/text rejected; partial input transport failure stops without replay; discovery includes the exact schema | `tests/sheets-input.test.mjs`, `regression-v061.log` |
| Native controls off | Type and press receive rejected/executed:false results, with no input or uncertain flag | `tests/worker.test.mjs`, `regression-v061.log` |
| Existing native form flow | Approved fill and click, full reply, refresh, one task submission, select/checkbox/iframe and separate intentional Enter test | `native-browser-v061.log`, `advanced-v060/advanced-result.json` |
| Existing screenshot selection | Highlight, extra question, crop preview, exact original file upload, formatted answer, no duplicate upload | `selection-browser-v061.log`, `selection-v060/result.json` |

The sheet browser suite ran in headed Chromium with a debugging port, using real extension content scripts and trusted Chrome input. Its spreadsheet is a disposable local canvas application; its model page is synthetic. The formula test verifies exact entry, not formula evaluation. Browser control of the user's existing Chrome could not attach in this runtime. Opening the real Google Sheets entry in the controlled profile reached **Google Sheets: Sign-in**, recorded in `sheets-v061/google-entry.png`. No signed-in user sheet was edited, no Google credentials were copied, and the user's prior ChatGPT verification restriction was not bypassed.

Live authenticated Google Sheets acceptance is still outstanding. Sheets may expose different editor/accessibility controls and permissions; if no suitable control is exposed, the connector must report that limitation. This is not a claim of complete Google Sheets support or production readiness. Google's documented Name box, cell-entry and commit behavior was checked against [Google Sheets accessibility guidance](https://support.google.com/docs/answer/1632199?hl=en).
