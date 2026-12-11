# Friday Browser 0.6.6 — live draft recovery and Send

## Live failure identified

The user's existing ChatGPT conversation had an enabled Send button and a Friday-owned unsent prompt. The UI replaced the actual error with “Save your draft in ChatGPT first.” Inspecting Connection details confirmed a known connector draft with a `draft` page receipt.

Two independent failures were then confirmed in the existing Chrome profile:

1. Reconnect tried to rotate an older failed job after a new attempt had already been prepared but had not passed preflight. `retryUnsent()` correctly rejected the mismatched step/job identity, leaving recovery stuck. Recovery now continues that prepared step first.
2. The editor reader recursively included CSS inside hidden inline URL icons. Actual ChatGPT nodes included `data-inline-url-icon`, `aria-hidden="true"`, `contenteditable="false"` and SVG `<style>` nodes. The typed prompt normalized to 18,533 characters, while the raw DOM reader collected 19,687; the first differing character was `@` from CSS where the prompt expected `h` from an HTTPS URL. Rendered `innerText` was also unsuitable because it inserted layout whitespace around the icons.

The editor reader now excludes decorative hidden nodes and executable/style/SVG subtrees while retaining the literal typed text, inline text boundaries and paragraph line breaks. The hash check remains exact after ordinary whitespace normalization. Tests verify that an actual visible URL edit still fails identity verification and is not overwritten or sent.

## Other recovery corrections

- Missing journal/error-phase metadata may be repaired only from the current durable job, its exact content hash and a matching unsent page receipt. A transport-ID prefix alone is insufficient.
- Send discovery supports ChatGPT's sibling toolbar beside an inner editor form only when the common container contains one unique visible composer. Foreign forms and ambiguous controls are excluded.
- Interrupted turns display their actual status instead of turning every draft-related error into advice about a human draft.
- Connection details include bounded mismatch metadata for debugging, without returning the draft body. Successful dispatch clears that stale diagnostic state.

## Validation

- **360 combined regression tests passed** in `reconnect-final-regression.log`.
- The hidden-icon test additionally verifies that a human-visible URL change remains protected.
- A real Chrome extension fixture with a contenteditable editor, hidden URL icons/SVG styles and a sibling Send toolbar passed the full read → approved fill → approved click → full reply sequence. It recorded **five Send clicks for five accepted model requests and one form submission**, including refresh verification (`rich-editor-chrome-fixed.log`). The provider in this fixture is simulated.
- Friday 0.6.6 was activated in the user's existing Chrome profile by reloading the existing extension. No extension permissions or saved logins were changed.
- The previously stranded prompt was recovered and submitted automatically in the same saved ChatGPT conversation. The assistant did not click ChatGPT's Send button manually. Its full reply returned to Friday. That first reply claimed a tool failure; this was not treated as proof of actual runtime failure.
- A fresh live `browser_capabilities` task subsequently completed through Friday → ChatGPT → actual tool receipt → ChatGPT → Friday. The observed tool result confirmed `runtime: chrome-extension`, the real browser tool catalog and no terminal/filesystem/desktop access. The full final answer appeared in Friday.
- A separate attempt to read an older explicitly supplied Sheet tab ID returned a real out-of-scope rejection without executing that action. The follow-up used the currently active Sheet's new ID and **passed**: selected range `A1`, Name box `e4`, Formula bar `e5`, Cell editor `e6`, `Sheet1`, page load complete. The final report returned to Friday while the Sheet was visible and the ChatGPT tab was in the background. This verifies read-only inspection, not Sheet editing or every website.

No production-ready claim or guarantee covering all provider UI changes is made. No spreadsheet write, purchase, publishing action or unrelated website mutation was part of these checks.
