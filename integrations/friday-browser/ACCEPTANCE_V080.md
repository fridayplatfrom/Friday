# Friday Browser 0.8.0

## Actual bulk execution

This release extends the standalone Chrome extension, leaving Friday Desktop and the original provider connector algorithms intact.

| Tool | Behavior | Boundaries |
|---|---|---|
| `read_many` | Up to eight task tabs/frames, at most three in flight, ordered per-item receipts. | Duplicate tab/frame targets, protected model tabs, missing scope and permissions are checked before reads. Text is bounded and coverage remains explicit. |
| `open_many` | Up to eight distinct URLs, at most three in flight; exact existing/pending URLs are reused. | A failed open halts queued opens. Already in-flight operations may finish; inspect the returned receipts/inventory rather than blindly repeating. Model tabs remain protected. |
| `extract_many` | Concurrent observed product/table extraction, per-page provenance and conversation-owned dataset IDs. | Loaded DOM only. Missing fields remain missing; it is not an all-pages crawler. Dataset appends use stable per-item receipt IDs. |
| `fill_form` | Up to twenty standard fields and 12,000 total text characters in one editable approval, one local operation, and per-field verification. | All targets are prevalidated. Input/select/check only; no submit/click/script/password/payment/file-picker/canvas operation. Fields are applied locally in order, not twenty model turns. Changed DOM, invalid state or uncertain input stops remaining fields. |

Batch safety:

- Full argument schemas and runtime validation prohibit arbitrary operations or repeated targets. Aliases restored after restart cannot silently collapse a batch onto the same page.
- Task ownership and actual destination are rechecked before page dispatch. A switched-to model tab or protected child frame is rejected.
- Replaying the same page batch identity returns its existing receipt. Changed payloads under that identity are rejected. Matching existing values do not dispatch new input/change events even under a new batch identity.
- Stop cancels queued work; field batches yield between fields and check cancellation. No mechanism can undo an action already delivered or guarantee third-party server behavior.
- Read-only transient listener failures can be retried once. Mutations and lost mutation acknowledgments are not automatically replayed.
- Progress reports actual page/field counts. Successful field-value verification is not a server-save, purchase or submission claim; websites may autosave in their own handlers.

## Chat workspace changes

- Formatted streaming updates only changed DOM blocks and coalesces short bursts. Extremely long live text has an explicit temporary preview limit; the committed full reply remains available.
- Jump to latest, elapsed time, grouped expandable activity, long-reply expansion and a bounded sixty-message initial window. Older messages are loaded on demand, not deleted.
- Saved plain drafts, selected products, expansion state and scroll positions use a separate local presentation store. Media loads near the viewport and the encoded-image cache is bounded.
- Product cards retain observed price/rating/source and optional seller, availability and delivery text. Local selection/comparison does not require another model request.
- Image viewer supports zoom, pan, fit, full screen where Chrome permits it, download/copy, dimensions and rectangle annotations on a copy. The stored original is unchanged. Saved images can be attached to the next message without automatically sending it. Multiple screenshots can be compared.
- A Files control opens the current task's saved images/downloads/product previews in the same interface.
- Exported files have immutable conversation-owned data snapshots. Their preview does not change when the source dataset changes later. Tables support selection, sorting, column resizing, pagination, copying safe literal values and downloading the displayed rows.
- Controls provides local PDF, CSV, TSV, XLSX, text, Markdown, JSON and log previews. PDF uses Chrome's local blob viewer and an Open fallback; this is not PDF text extraction or general provider document upload. XLSX previews have compressed/expanded size limits. Raw markup and formulas are not executed.
- Question choices are clickable, while the user's answer remains editable. Form proposals allow value edits without changing approved target identities. Existing native permission controls still decide execution.
- History search includes answer text; saved records can be explicitly deleted after switching away. Optional retention defaults to forever and protects the current chat. Saved-image removal is explicit and does not clear logins or downloaded files.
- Link previews remain permission-scoped, cookie-free metadata requests with bounded parsing and clean fallback; failed previews can be retried explicitly.
- The optional support report excludes prompts, page content, URLs, account data, field values and media bytes.

## Evidence

The unit/regression checkpoint has **145 passed, zero failed/skipped**: existing tests plus bounded concurrency, batch validation/cancellation, presentation persistence, immutable export previews, CSV/XLSX limits, literal clipboard values, history search/deletion and deterministic packaging. [Log](../../output/friday-bulk-tests.log).

The selected original connector regression suite also passed **152 tests, zero failed/skipped**. [Log](../../output/friday-bulk-shared-tests.log). All five Chromium acceptance workflows passed: cards, selection/upload, bulk actions, browser control and shared engine. The cards workflow was rerun after the final keyboard column-resizing change.

### Bulk browser/model acceptance

Real Chromium, real extension, controlled local pages and a **synthetic ChatGPT website**, not a real signed-in account:

1. Read three task tabs using one tool request.
2. Review six fields in one approval card; edit two values and retain both edits.
3. Apply each field once and verify all six; no form submission occurred in the fixture.
4. Extract from two product pages using one tool request and receive the full final reply.
5. Five model messages including the introduction for that workflow; no per-field model request.
6. Replaying the committed batch, reapplying unchanged values and refreshing Friday do not write fields or send the original prompt again.
7. Stale targets fail before any field changes; a cancelled batch has no writes; replacing a dependent control stops later fields.
8. Open three URLs in a batch, then request those URLs again: all three tabs are reused, with no duplicate tabs.

The final recorded local run verified the six-field operation in **809 ms after approval**, including post-observation. This is a controlled form measurement, not an end-to-end model latency or speed promise for arbitrary websites. Exact timings are in the [result](../../output/playwright/friday-browser/bulk/result.json). [Screenshot](../../output/playwright/friday-browser/bulk/bulk-complete.png).

### UI and compatibility checks

- Cards/browser acceptance: 340/420/620 px layouts, image previews, comparison/sorting, zoom/markup, draft and selection restoration, local file chooser/CSV, literal text preview, PDF preview/fallback, long-chat windowing, full-text history search and hostile/missing-data cases. [Result](../../output/playwright/friday-browser/chat-cards/result.json).
- Control/browser acceptance: native target checks, extraction/export/download, screenshot/full reply and refresh without resubmission; immutable file preview checked after changing the source dataset. [Result](../../output/playwright/friday-browser/control-upgrade/result.json).
- Existing screen-selection upload and shared-engine question/history smoke tests are rerun. Provider scripts and delivery helpers remain byte-identical build copies, checked by the shared-source tests.
- Tests use isolated profiles. The new bulk/cards fixtures remove only their exact verified disposable directories after closing Chromium; user Chrome profiles are never cleaned or copied.

## Persistence, packaging and activation

New immutable file previews use a **separate IndexedDB database**, avoiding a forced version bump to the existing datasets database. Current chats, provider URLs and approval receipts keep their existing storage format. Presentation state is independent of the execution ledger.

`node package.mjs` writes the versioned ZIP and checksum with fixed archive timestamps/order. It packages extension source only, refuses profile/private-data filenames and symlinks, and leaves old release artifacts available for review/rollback. Signed automatic updates require a published release channel; this task does not publish to Chrome Web Store or introduce remote executable-code updates.

To activate, reload the existing Friday extension after active work is settled. Keep the same loaded directory/profile. No new Chrome manifest permission was added; local PDF frames allow only self/blob. Tests did not modify saved website logins.

## Limits retained honestly

- Arbitrary dependent clicks, checkout, posting and submission cannot all safely run in parallel. Standard field preparation is batched; consequential actions retain permission/verification controls.
- Provider inference remains the existing standalone serialized website connection. This does not create parallel independent LLM agents.
- Native child-frame input, universal canvas/Sheets range editing, CAPTCHA/login restrictions and provider rate limits retain their previous limitations.
- New document previews are local UI features, not proof that every provider accepts every file format.
- The browser tests use synthetic provider/pages. They do not certify all live providers or all commercial websites, and this is not a universal production-readiness claim.
