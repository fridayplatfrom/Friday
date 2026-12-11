# Friday Browser 0.12.0 — screenshot annotations and drawing studio

A separate Manifest V3 Chrome extension. It does not modify Friday Desktop or the installed Friday connector, and needs no Harness server, Node runtime or model API key after installation.

0.10.0 adds native selected-file uploads, Space, saved workspaces, reusable/scheduled tasks and native API connections built from Harness’s API adapter. See [implementation, validation and remaining roadmap](ACCEPTANCE_V0100.md). API accounts are optional and may be billed; website connections remain available.

0.11.0 adds the persistent task queue, linked computer folders, ordered/reviewable workflows, named checkpoints, provider handoff, research/wishlist/monitoring tools, dataset/document tools, browser diagnostics, configurable MCP OAuth and an optional folder-scoped companion. See [implementation, validation and limits](ACCEPTANCE_V0110.md).

0.12.0 adds model-controlled screenshot annotations, passive anchored page overlays, an editable drawing studio, PNG/SVG export and flattened redaction. See [drawing tools, validation and limits](ACCEPTANCE_V0120.md).

## Install locally

1. Open `chrome://extensions` and enable **Developer mode**.
2. Choose **Load unpacked** and select this repository's `integrations/friday-browser/extension` folder.
3. Pin **Friday Browser**, then click its icon to open the side panel.

The package is a development prototype, not a Chrome Web Store release. Do not load the `friday-browser` parent directory; the manifest is in `extension`.

Load the source `extension` folder for 0.12.0, or extract `release/Friday-Browser-0.12.0.zip`. **For an existing unpacked installation, replace files in its existing folder and reload that same extension; loading a different folder can create a different extension ID and a separate history.** Native controls, cursor, previews, local file previews, retention and diagnostics are under **Controls**. See [0.8 implementation and acceptance](ACCEPTANCE_V080.md). Older acceptance reports remain historical evidence, not certification of every website/provider.

0.9.0 adds declarative state checks and local waits, targeted text reads, structured record extraction, accessible-grid observations, custom switch state, recovery cards and pause/takeover/resume with fresh observations. Screenshot capture excludes cursor/bar visuals. Native child-frame keyboard and canvas-only sheet ranges remain unsupported. See [0.9 implementation, evidence and limits](ACCEPTANCE_V090.md).

0.8.2 keeps the task cursor visible with Thinking/Reading/Typing states, adds an on-page Stop bar and Escape takeover, and protects task pages from accidental manual input. The guard retains native automation, releases on completion/confirmed Stop, and unlocks after connection-loss lease expiry. Controls can disable the pointer or page protection independently. See [browser-control audit, roadmap and validation](BROWSER_CONTROL_AUDIT_V082.md).

0.8.1 turns off Friday action approval prompts by default. Controls → Ask before actions restores review mode; Chrome permissions and duplicate-action protection remain. Controls → Allow all task websites offers one optional Chrome grant for fewer per-site prompts. Controls → Connected tools · MCP connects Streamable HTTP tool servers. Tokens are session-only; stdio servers need an HTTP bridge. See [0.8.1 details and limits](ACCEPTANCE_V081.md).

0.8 adds actual bulk browser tools: `read_many`, `open_many` and `extract_many` process up to eight items with at most three concurrent pages; `fill_form` prepares up to twenty standard fields with one editable approval and per-field verification. It does not batch arbitrary purchases/submissions. Chat gains formatted streaming, bounded message rendering, saved drafts/view state, product comparison, image markup, task files, exact export-data previews, local document previews, selectable questions, history search and explicit data controls. Existing provider delivery/recovery remains unchanged. No new manifest permission or model API is introduced; the PDF preview frame is restricted to self/blob content.

For source builds, install pinned developer dependencies with `npm ci`. Build with `node build.mjs`, test with `node --test tests/*.test.mjs`, then package with `node package.mjs`. The packager emits a deterministic ZIP and SHA-256 checksum from extension source only. This is a development/unpacked distribution, not a signed Chrome Web Store automatic-update channel.

0.7.1 gives the existing chat a consistent activity timeline and native cards for uploaded images, screenshots, observed products and files. Image cards open an accessible enlarged preview. File cards reflect the recorded download state and show an existing download rather than initiating another one. Product cards come from actual extraction results, preserving missing prices/images and source links. Website previews use bounded, cached metadata requests without login cookies; an ungranted site offers **Load image preview**. Broken or unavailable images retain a useful text card. No new manifest permission, separate chat page or model execution path is added. General filesystem/file-upload capabilities remain unchanged.

0.7.0 adds an optional visual automation cursor, segmented scrolling, open shadow-root observation, paged/filtered reads with coverage, nested/horizontal scrolling, condition waits, target/focus checks at native dispatch, debugger contention protection, scoped product/table datasets and CSV/XLSX downloads. Screenshots are stored outside the active state payload; explicitly approved model sharing uses the existing image-attachment transfer. It does not modify Friday Desktop, replace the provider connector, edit Google Sheets in bulk or promise universal website compatibility. The pinned ExcelJS 4.4.0 browser bundle and MIT license ship locally; users do not need npm or an API key.

0.6.4 shares the delivery-acknowledgment controller with the Harness extension. It retains ownership after lost/hung start ports, cancels pending work at dispatch boundaries, protects human drafts, restores saved provider chat URLs/IDs, and exposes `browser_capabilities` plus approval-controlled `close_tab`. The browser-only runtime still does not provide Harness terminal, arbitrary filesystem or desktop tools.

0.6.5 fixes editor-form Send discovery, including buttons associated through the native `form` attribute outside the form subtree. ChatGPT can use a unique native submit control of that exact form when known labels/test IDs are absent. A disabled known Send does not fall through to another submit; foreign or ambiguous controls never trigger a guess. Model health includes content-build and Send readiness metadata without sharing the draft text. Load the source folder for this build, then refresh the paired provider page to replace its earlier page listener; save human drafts before refreshing. See `ACCEPTANCE_V065.md`.

0.6.6 fixes the live-discovered draft blocker: hidden inline URL icons and SVG styles in ChatGPT's editor are excluded from typed-text identity checks. The full normalized typed text still has to match its original hash; human edits are not ignored. Reconnect continues an already-prepared retry before considering another attempt, and can repair missing metadata only for the current exact job with a proven unsent page receipt. The interface shows the actual error instead of calling every draft failure a human draft. See `ACCEPTANCE_V066.md`.

## Use

1. In **Models**, choose a provider and sign in on its own page if requested. **Check connection** observes its editor; it never sends a test prompt or claims account authentication. Guest editors can also be ready.
2. Ask a question, or highlight page text and use **Ask Friday**. On permitted pages, the compact selection popover accepts an additional question. Chrome's right-click selection menu works as another entry point.
3. Use **Select screen** beside the composer to drag an area of the current page. Review its cropped preview, add a question and Send. Enter sends; Shift+Enter inserts a line break. Cancel keeps the existing question.
4. Friday detects tab context automatically; there is no Tabs page or manual tab picker. Page contents still require Chrome website access. Approvals remain for sensitive or unclassified actions, with readable action summaries.
5. Chat shows questions, concise progress and formatted answers. Internal tool/schema/result transcripts stay in the local execution ledger. Native browser-tool screenshot previews still appear when requested.
6. Follow-up prompts continue this conversation. **New chat** starts an isolated conversation; its model tab is created when needed. Opening History reads a saved record. **Continue this chat** restores that conversation without running a previous prompt or action; enter a new prompt to continue.

Turning **Page context** off still permits ordinary questions and explicit selections, but omits automatic current-tab metadata. It does not erase earlier conversation history.

Start with a public page summary or a disposable local form. Your existing Chrome profile supplies website logins. This extension never requests cookies or passwords.

## Implemented

- Original connector protocol, streaming reply decoder, complete/incremental context builder, acknowledged large-context transfers, introduction handshake, session store, provider handoff and checkpoint logic. Twenty-one original source files are byte/hash checked, including the original attachment uploader. Browser variants change platform imports only. The current compact Models UI is local; the older onboarding/menu sources remain compatibility references.
- Original Harness tool discovery, activity projection, question/approval facts, provider validation and request scheduler, with Chrome platform adapters and actual WebCrypto SHA-256 identities.
- Inline `ask_user_question` cards return answers once; answering a question does not grant browser permission. IndexedDB stores historical task snapshots separately from the active Chrome execution ledger. Opening history does not execute work.
- User-selected screen regions are cropped locally and stored in a separate IndexedDB asset store, with SHA-256 integrity and request-owned chunk access. Only the crop is uploaded through the unchanged original uploader. Images currently require the catalog's verified image-input capability (ChatGPT); unsupported models fail before submission and keep the selection.
- Side panel, dark/green Friday home, model pairing, live active-tab display and explicit task-target display.
- Existing provider DOM adapters, copied with hashes from the stable connector rather than modifying it. Their known provider-specific limitations still apply.
- Discover tabs across normal Chrome windows by domain/title, with pagination; adopt a relevant existing tab; deduplicate exact/pending URLs. Opening a domain's homepage can reuse an existing page on that origin without navigating it away.
- Read visible page text, validation messages and interactive controls; fill ordinary inputs, select options, set checkboxes/radios, hover, scroll, navigate back/forward and reload. Keys require advanced controls. Frame discovery and frame-specific DOM actions use individual website permissions.
- Native input via Chrome debugger access, enabled explicitly in Friday: fixed click/hover/keyboard/text commands, no model-supplied scripts or CDP commands. The debugger detaches in finally; attachment failure is never retried as an input action. Native controls are currently for the top frame; child frames use DOM controls.
- Keyboard grids and role-based editors are discoverable even beside large toolbars. Approved native `type` preserves Unicode without selecting the entire grid; explicit Enter commits a cell. Editing keys/modifiers are allowlisted, read-only targets reject input and unavailable native controls fail before dispatch. Canvas-only sheets without accessible controls remain unsupported; authenticated Google Sheets editing is not yet verified. See [spreadsheet diagnostics](ACCEPTANCE_V061.md).
- After-action snapshots and field-match checks return real observations to the model. A dispatched click is not proof the website accepted it. Snapshot failures do not replay the action.
- One active task and serial browser execution, with original-format batches of up to eight independent calls. Every call is validated before batch admission; dependent same-tab mutations and mixed question batches are rejected. Each actual call retains its approval and receipt. Uncertain execution cancels the unstarted remainder. Malformed/unavailable tool replies get one original-protocol correction per inference; preflight rejects have at most three corrections per task.
- Durable, owner-checked terminal delivery receipts acknowledge retried completion events without replaying tools, including after the next model request has started. Full replies up to the original decoder's 500,000-character bound are preserved rather than silently cut at 30,000 characters.
- Persisted terminal replies, unsent continuations, started/completed/rejected/uncertain receipts and saved provider chat URLs. Recovery processes a saved reply or an unsent continuation, or reconnects to a positively identified website request. Started/uncertain actions are not automatically replayed. Saved task tab identities can be reconciled to restored Chrome tabs by exact URL; missing/ambiguous tabs are not silently recreated.
- A background heartbeat wakes only an already-owned provider wait. It does not focus or Send. Chrome may still suspend or discard pages; recovery is not an always-online guarantee.
- Optional download metadata tracking for downloads matching active task origins. Files are not read or imported. Screenshot cards can use debugger capture; otherwise Chrome active-tab capture restrictions apply.
- Element receipts expire after interactions/navigation. Returned after snapshots supply fresh references.

## Boundaries

This is not the full Harness engine ported to Chrome. It does not provide terminals, arbitrary model-supplied JavaScript, local filesystem access, desktop control, scheduled unattended jobs, general local-file uploads or download-file import. User-selected PNG crops are the supported image attachment path. Native browser-tool screenshots remain user previews unless explicitly selected and shared. Frames need website permission and are not equivalent to controlling browser dialogs.

Passwords, payment fields and OTP fields are excluded. Routine-mode classification is conservative but heuristic: it cannot infer every website's semantics. Known submit/payment/publishing/account/legal controls require approval, while identifiable GET search forms can be routine. Review actions carefully and complete purchases, publishing, legal agreements and account changes yourself. Some sites reject synthetic events; advanced mode improves input but does not bypass website restrictions. CAPTCHA, verification and restricted Chrome pages are not bypassed. Private browsing is excluded.

The panel keeps its listener active while open, but Chrome may suspend extension workers. Closing Chrome or updating the extension can interrupt a task; saved receipts protect against automatic repeats, not against all website failures. Existing provider sites can change their DOM. This prototype is not production-ready and has not been live-validated with every model.

Task text, results, screenshot cards and restoration metadata are stored in this profile's extension storage. Selected crops are stored locally in IndexedDB; selecting an area does not upload it until Send. Tab titles and query-free URLs relevant to the task can be shared with the paired model; `find_tabs` can list/search normal tabs when requested. Page contents still need website permission. Full task URLs are kept locally for exact restoration. Extension removal clears its local storage. Website/provider retention follows those sites' policies. No analytics or external backend is included.

## Development

Run `node build.mjs` to copy the pinned provider adapters and draw the extension icons. Run `node --test tests/*.test.mjs`. Load the resulting `extension` directory. This does not activate or reload the existing Friday extension.
