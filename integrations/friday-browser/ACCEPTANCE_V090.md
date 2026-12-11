# Friday Browser 0.9.0 — verified browser workflows

This release implements the next browser-control milestone in the existing extension and chat. It keeps the provider connector files as build-time copies and preserves the existing task ledger, permissions, file exports, model selection, saved URLs, screenshots and cursor.

## Outcome checks and waits

- `assert_state` checks up to twelve declarative conditions in one read-only call: visible text, exact URL, named control visibility/readiness/selection/expansion, fresh observed field value/checked state, loaded table rows or accessible grid-cell text.
- `wait_for` waits locally for those conditions using DOM mutation observation and bounded sampling. Its deadline is at most fifteen seconds; timeout returns a failed check without replaying any action.
- Failed checks are failed receipts, not successful clicks. Chat renders concise check cards and distinguishes **Sent**, **Verified on page**, **Verified result**, and **Check failed**.
- Field mismatches, partial form batches and explicit remote-tool errors also stop being reported as completed successes. A matched field is a DOM-state verification, not proof that a remote transaction committed.
- Checks do not evaluate scripts or model-supplied expressions. Sensitive fields remain excluded. A checkbox assertion cannot pass against an ordinary text input just because that DOM object exposes a default `checked=false` property.

Visible acknowledgments can be checked, but this is not an independent server/database receipt. A pre-existing acknowledgment is not proof that a new operation caused it. Tasks needing stronger guarantees must check a transaction-specific acknowledgment or use an explicitly connected server/API tool.

## Smaller reads and structured data

`read` now accepts `textMode: none | summary | full`. None omits page text; summary bounds it to 2,000 characters; full retains the existing behavior. Targeted queries can omit the expensive generic scroll-container scan, with that omission included in coverage metadata. Existing default reads are unchanged.

`extract_records` accepts a bounded CSS row selector and up to twelve named text/link/image field mappings. It saves full observed rows into the existing conversation-owned dataset store, returning a small preview. Input/editable/private/hidden text is excluded; missing fields remain null; source links retain provenance and scrub common secret query parameters. Existing dataset reading and CSV/XLSX export apply. This is extraction from loaded DOM, not a universal crawler or completeness claim.

## Frames, grids and custom controls

- Frame discovery reports website access and whether native input is supported. DOM read/fill/assert/wait operations support permitted cross-origin frame IDs; the acceptance test edits and verifies a field on a second local origin.
- `grid_read` returns a bounded range of accessible DOM cells with observed coordinates, text and range coverage. `assert_state` can check a specific loaded cell after an edit. Virtualized, inaccessible and merged-cell cases do not get invented coordinate/value guarantees.
- Custom ARIA switches/checkboxes support explicit `check` state changes and verification. Reads expose checked/selected/expanded state; control assertions can check selected and expanded states.
- Native keyboard input inside child frames, closed-shadow widgets and arbitrary canvas-only Google Sheets range editing remain unsupported. Existing accessible Sheets editors/keyboard tools and connected MCP tools remain available; this release does not claim that exporting a workbook edited a live sheet.

## Pause, takeover and recovery

Pause/Resume controls are available in Friday chat and the existing on-page bar. Pause lets an already-dispatched action settle, then unlocks task pages. It continues listening to an already-submitted model response and buffers that response without executing its requested tools. Stop remains the way to cancel future work immediately; neither Pause nor Stop can undo a remote operation already dispatched.

Resume locks the task pages again, reads fresh state, invalidates old permitted child-frame references and discards undispatched old actions. It then replans against the fresh observations. Inline questions remain questions rather than becoming cancelled/duplicated permission decisions. Concurrent Resume requests share one operation. Manual pause survives worker restart and is not overridden by automatic reconnection. An uncertain write still prevents automatic resume/replay.

Recovery cards explain a connection problem, mismatched check, paused task or uncertain action. **Inspect page** performs read-only observation and never marks a prior write successful. Normal in-flight actions are not mislabeled as unknown failures. Skipped actions are labeled as skipped rather than “clicked.”

## Screenshot feedback

Screenshot capture temporarily hides cursor/bar visuals while retaining execution ownership, then restores them in a finally path. A short visual timeout provides a fallback if restoration is interrupted. Restoration does not respawn a cursor after Stop. Existing screenshot cards, image comparison, downloads and capability-checked model sharing are retained.

## Compatibility and evidence

The larger tool catalog still uses the original provider protocol, schema checkpoints and ordered multipart transfers. Tests compare the browser and original Node context payloads, including Gemini multipart cases. No context is silently truncated to keep it in one message. This may add an initial transfer on providers with small message budgets; later continuations reuse the existing checkpoints.

Evidence:

- [Automated regression log](../../output/friday-workflow-tests.log).
- [Browser workflow result](../../output/playwright/friday-browser/workflow/result.json): checks, delayed wait/timeout, private-value exclusion, custom switch, accessible grid, structured records, cross-origin frame edit, manual takeover, discarded old action, one verified save and no refresh resubmission.
- [Verified chat screenshot](../../output/playwright/friday-browser/workflow/verified.png).
- [Cursor acceptance](../../output/playwright/friday-browser/task-cursor/result.json), [MCP acceptance](../../output/playwright/friday-browser/mcp/result.json), [export/screenshot acceptance](../../output/playwright/friday-browser/control-upgrade/result.json), and [bulk acceptance](../../output/playwright/friday-browser/bulk/result.json).

These tests use isolated real Chromium, synthetic chatbot pages and controlled local websites. They do not certify authenticated live providers, every commercial website, CAPTCHA behavior or all spreadsheet implementations. No test clears or copies a user's Chrome profile.

Final checkpoint: **170 extension tests passed, zero failed/skipped**, plus **145 selected original connector tests passed** ([log](../../output/friday-workflow-shared-tests.log)). The workflow, persistent cursor, MCP, export/screenshot, bulk-form and premium-card Chromium acceptance scripts passed. The workflow was rerun after the strict field/grid checks; focused tests also cover manual pause across worker restart, two simultaneous Resume requests sharing one observation/recovery, and a final paused reply being archived as completed.

The controlled workflow recorded **one child field write, one save, zero refresh resubmissions and no page errors**. Its initial deliberately failed assertion was displayed as a failed check; it was not treated as successful execution. Structured record extraction also passed through the actual model/tool/ledger/dataset path.

The package contains 80 extension files. SHA-256: `51407750599c0b6de62e454ab9e20ab5c39437d3633a3b7c014b08f972105c7e`.

## Activation

After active work settles, reload the same existing Friday extension folder/profile to activate 0.9.0. Do not load a differently located extension if you want to keep its extension ID and saved data. No new manifest permission was added. Website cookies/history are not cleared. MCP access tokens remain session-only and may need re-entry after extension reload, as in 0.8.1.
