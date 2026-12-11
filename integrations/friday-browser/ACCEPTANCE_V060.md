# Friday Browser 0.6.0

The chat surface now shows the user's questions, short progress labels and formatted answers. Browser tool calls, schemas, receipts and connection setup transcripts are retained locally but are not rendered as chat messages. Required approvals, inline questions, website access and uncertain outcomes remain visible. Markdown is rendered using text-only DOM construction; model HTML and JavaScript URLs cannot execute.

## Selection and attachment flow

- Highlighted text on an accessible page opens a compact **Ask Friday** popover with an optional question. Chrome's selection context menu provides another entry point. The quote and question enter the existing conversation. Source text is quoted data, not a new instruction authority.
- **Select screen** opens a drag overlay on the current HTTP(S) page. Escape/Cancel preserves the typed question. Coordinates clamp at the visible page edge, and bitmap cropping accounts for actual capture scale. Before/after tab checks reject capture if its source changes. Restricted Chrome pages and private browsing are excluded.
- Only the cropped PNG is retained in the asset store and supplied to the selected image-capable provider. The original `transfers.js` uploader handles actual File creation, visible website upload confirmation and SHA-256 verification. Data chunks are available only to the top frame of the current owned model request and its declared asset IDs.
- A preview survives panel refresh without uploading or submitting again. The image is attached to the task request after the original introduction/context steps; those control messages do not upload it. Follow-up tool results do not reupload a submitted image.
- Text selection intents have durable admission IDs. Concurrent panel submissions start one request. Removing a selection before admission blocks that pending request.
- There is no Tabs page. The existing tab directory, active-page tracking, relevance matching and agent discovery remain automatic. Native control/download switches are in a small Controls popover.
- The compact Models dialog uses the existing provider bindings and real marks. Its health check observes editor availability and never submits a probe message. **Ready** is page readiness, not proof of account sign-in, quota availability or future response quality. Real website sign-in/verification remains on that website.

## Evidence

All paths are repository-relative under `output/playwright/friday-browser`:

| Check | Result | Evidence |
| --- | --- | --- |
| Extension, original protocol/session/recovery/permission suites and original uploader tests | **211 pass** | `regression-v060.log` |
| Highlight + additional question, automatic handoff into chat | Pass | `selection-v060/result.json` |
| Crop → preview → actual original uploader → model page | Pass; actual **156 × 96 PNG**, centre pixel **[120, 90, 210, 255]**, one upload | `selection-v060/result.json` |
| Cancel preserves question; preview refresh does not submit again | Pass | `selection-v060/result.json` |
| Formatted headings, emphasis, lists and tables; model HTML/unsafe links blocked | Pass | `selection-v060/result.json`, `selection-v060/screen-answer.png` |
| Models readiness, saved-tab reuse, original icons and compact picker | Pass; **zero probe prompts**, zero duplicate model tabs | `models-v060-result.json` |
| Original full/incremental context, independent batch, approved form actions, 39,115-character reply and restoration | Pass; one form submission | `protocol-v060/result.json` |
| Native pointer/keyboard, select/checkbox/frame checks and refresh recovery | Pass | `advanced-v060/advanced-result.json` |

The native test's first form submission is the task; a separate explicit Enter-key check intentionally submits a second time. It is not an automatic retry. Screenshots use a real Chrome viewport rather than an emulated device viewport, which can conflict with a second debugger session. Manual screen selection uses lossless PNG, including its debugger fallback; normal browser-tool screenshots retain their existing default.

These browser checks use synthetic websites in disposable profiles. No signed-in user account, real purchase, publishing action or live model acceptance is claimed. Existing user logins and Friday Desktop were not modified. Providers may restrict uploads, require sign-in or change their UI; unsupported image routes fail instead of silently substituting text for an image.

The package contains extension source/assets only: `release/Friday-Browser-0.6.0.zip`. The new context-menu permission is for **Ask Friday**. It does not add cookie/password access or all-site host permission. Replace files in the same loaded extension folder and reload to keep its identity and local state.
