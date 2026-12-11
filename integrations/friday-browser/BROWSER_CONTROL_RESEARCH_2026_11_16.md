# Friday browser-control research — 16 November 2026

## Scope and evidence

This audit examines the **standalone Friday Browser extension v0.6.6**, its reused original connector modules, and current upstream DeepSeek Harness browser documentation. It does not assume that the standalone extension contains the desktop Harness runtime. No product code, permissions, login data, or website state was changed during this research.

Evidence labels:

- **C — confirmed:** capability or implementation limit directly visible in source. This does not mean every task using it fails.
- **R — risk:** a plausible failure path supported by source structure, requiring a targeted reproduction before calling it a live defect.
- **B — boundary:** an intentional security or platform constraint, not something to remove indiscriminately.

P0 = correctness/security before broad unattended use; P1 = reliability and common task completion; P2 = extended coverage or release hardening. Priorities are recommendations, not measured failure rates.

Fresh validation: `node --test integrations/friday-browser/tests/*.test.mjs` completed with **124 passed, 0 failed, 0 skipped**. Output: [audit test log](../../output/friday-browser-audit-tests.log). This is the standalone suite, not the earlier combined 360-test run, and not a new live Amazon/Sheets/provider certification.

Previous recorded live evidence is in [ACCEPTANCE_V066.md](ACCEPTANCE_V066.md): automatic ChatGPT submission, actual browser capability/read tool results, and full replies returned to Friday; a read-only Google Sheets check worked with its current tab ID. These checks did not establish bulk spreadsheet editing or product export.

## Findings: information capture and spreadsheets

| ID | Priority / evidence | Where it can fail | What to implement or test |
|---|---|---|---|
| 01 | P1 C | Product listings become unstructured page text. No schema-based extraction tool exists for title, price, currency, rating, URL, seller, variant, and availability. | Typed extraction with source URL/time, missing fields, and validated row schemas. Test cards with sale prices, duplicate titles, sponsored listings, and missing values. |
| 02 | P1 C | A read stops at 11,000 text characters and 100 interactive elements; the response does not explicitly report coverage/truncation. The model can mistake a partial list for all products. | Return truncation/coverage flags, sections, targeted search and paged reads. Test a page exceeding both limits. |
| 03 | P1 C | No extraction workflow iterates pagination, lazy loading, or infinite lists and deduplicates collected records. | A bounded collection job with cursor, checkpoints, stable product keys, and an explicit completion/partial reason. Test repeated pages and virtual lists. |
| 04 | P1 C | Current storage keeps task/conversation history and selected captures, not a reusable product dataset. LLM history is a poor database. | Separate IndexedDB dataset records from prompts. Resume a partially collected dataset without duplicating rows; do not add a server database just for this. |
| 05 | P1 C | No CSV/XLSX export tool exists in the offered browser registry. Asking the model to create an Excel file cannot supply this missing executor. | Browser-bundled workbook export, typed columns, safe treatment of formula-like external text, and row-count verification after reopening the file. |
| 06 | P1 C | Native `type` allows only 1–1,000 characters and rejects tabs/newlines. `fill` is capped at 4,000 characters. There is no range-write/bulk-paste tool. | A deliberately scoped tabular write/import operation with range confirmation and read-back; never replace the entire grid using generic fill. |
| 07 | P1 C | Google Sheets selection and editor controls are detected, but canvas cell values are not read. Input values are generally excluded. A sent key does not prove the correct cell changed or saved. | Sheets-specific range identification, write verification, and save-state evidence. Offer XLSX download as a separate supported route. Test formulas, protected cells, merged cells and wrong selection. |

Evidence: [page-agent.js](extension/page-agent.js), especially lines 18–38; [core.mjs](extension/core.mjs), tool catalog and validation; [session-archive.mjs](extension/session-archive.mjs).

## Findings: observing and interacting with pages

| ID | Priority / evidence | Where it can fail | What to implement or test |
|---|---|---|---|
| 08 | P1 C | DOM reading uses document queries/tree walking without shadow-root traversal. Web components can hide controls from Friday. | Traverse accessible open shadow roots or use a browser accessibility/CDP snapshot. Closed roots need a separately supported route; do not promise universal DOM access. |
| 09 | P1 C | Interactive-role coverage is narrow. Custom menu items, sliders, trees, date pickers and ARIA widgets can lack usable element references. Native select options are capped at 40. | A richer semantic snapshot and explicit widget operations, with coverage signals and large-option tests. |
| 10 | P1 C | `scroll` operates only on the window, vertically. Modal lists, nested panels, horizontally scrolling grids and sidebars can remain stationary. | Container-aware vertical/horizontal scrolling with before/after position evidence. |
| 11 | P1 C | No drag/drop, double-click or right-click tools; the native key set is restricted. Editors, kanban boards, resize handles and context menus can require these. | Add only explicitly scoped operations with observed targets, cancellation cleanup, and outcome checks. |
| 12 | P1 C | DOM operations can target frames, but native keyboard/input rejects child frames. `wait` and screenshot have no frame-target argument. | Publish a frame capability matrix; test same-origin and cross-origin frame permission/navigation changes. Add native frame-coordinate handling only with document ownership checks. |
| 13 | P1 C | Tool screenshots are shown to the user but are not automatically supplied to model vision. Canvas/graphical controls remain unreadable to the model from this tool. | A consented screenshot attachment route with provider support checks. Keep capture receipt separate from image-delivery receipt. |
| 14 | P1 R | The DOM visibility test is not an occlusion/hit-target test. Overlays, sticky headers and obscured controls may still count as available. | Verify actionable visibility and the actual hit target before native input; test cookie banners, menus and floating overlays. |
| 15 | P0 R | Coordinates/focus are prepared before asynchronous debugger attachment. A reflow, navigation or focus change in between can redirect a click or native Ctrl+A/text insertion. Existing task-cancellation guards do not revalidate the target document/focus at this boundary. | Revalidate document, target fingerprint, hit point and focus immediately before dispatch. Inject an overlay/navigation/focus change during attachment; assert no input reaches the replacement. |
| 16 | P0 R | Fingerprints use tag/type/role/label/href, without row/product identity. A virtual list can recycle a node while its superficially identical button still says “Add”. | Bind action intent to surrounding item identity and snapshot generation; test a recycled product card before clicking. |
| 17 | P1 R | DOM clicks, hover events and some value updates are synthetic. Framework editors and widgets may ignore them or later revert state. A successful dispatch is not acceptance. | Feature-tested native fallback plus postconditions. Test React controlled fields, custom selects, composition/Unicode and rich editors. |

Evidence: [page-agent.js](extension/page-agent.js), lines 7–15 and 40 onward; [debugger-input.mjs](extension/debugger-input.mjs); [worker.mjs](extension/worker.mjs), action preflight/native dispatch around lines 237–310. Existing Stop/key-release protections should remain intact.

## Findings: timing, tabs and browser state

| ID | Priority / evidence | Where it can fail | What to implement or test |
|---|---|---|---|
| 18 | P1 C | Waiting uses tab load status plus a fixed 250 ms delay; tab loading is polled for at most eight seconds. SPA search results, delayed dialogs and server saves can finish later. | Condition-based waits with bounded deadlines: target appears, URL changes, value matches, spinner ends, or save receipt arrives. Do not wait on global network-idle forever. |
| 19 | P1 R | An action receipt can mean “input dispatched” while the after-snapshot is incomplete or unavailable. The model may claim the business task succeeded prematurely. | Separate dispatched, observed, verified and uncertain states; success requires a task-specific postcondition. Test a click whose server save fails. |
| 20 | P1 C | Clicking a link that creates a new tab does not automatically add that tab to task ownership. Friday may stay on the parent or reject the child until explicitly adopted. | Associate new tabs using opener + original task ownership, then inspect the destination and permissions. Preserve protected model tabs. |
| 21 | P1 C | Discovery shares origin/path but omits query/hash. Different search filters/pages or hash-routed app screens may look identical. | Supply safe query identity or a local opaque route token, with secret parameters redacted. Test query pagination and hash routing. |
| 22 | P1 R | Root-domain reuse may select any same-origin existing tab. Multiple shopping accounts, windows or unrelated workflows can produce the wrong task context. | Rank exact URL, current task ownership and requested purpose; ask only on meaningful ambiguity. Test two same-domain accounts/tasks. |
| 23 | P1 R | Stored tab IDs are temporary; remapping/protected URL logic exists, but stale IDs, discarded tabs, redirects and restore ordering remain important combinations. | Test close/reopen, full Chrome restart, tab discard, navigation during recovery and duplicate URLs; resolve to current IDs without duplicate opens. |
| 24 | P1 C | The standalone executor has no explicit tools for browser JavaScript dialogs or permission/file chooser state. Such modal states can block progress. | Detect and classify blocked modal state; provide supported dialog handling or user handoff without blind retries. |
| 25 | P1 R | Debugger attachment is obtained/released per operation, with bounded timeouts. DevTools, another debugger client or capture/input overlap can conflict. | Per-tab debugger ownership queue and actionable diagnostics. Reproduce contention; retain “outcome uncertain” instead of replaying timed-out input. |

Evidence: [worker.mjs](extension/worker.mjs), lines 59–75, tab event handlers around 493–500; [tab-directory.mjs](extension/tab-directory.mjs); [debugger-input.mjs](extension/debugger-input.mjs).

## Findings: files and downloads

| ID | Priority / evidence | Where it can fail | What to implement or test |
|---|---|---|---|
| 26 | P1 C | There is no general automated file-upload tool; normal page file selection is manual. A user-selected screenshot is a separate supported attachment path. | An explicit file capability model and user-selected handles/imports; test upload completion, type rejection and retry without double submission. Do not silently grant arbitrary disk access. |
| 27 | P1 C | Download tracking matches the download URL origin against task tab origins. CDN-hosted, blob/data or redirected downloads can be missed; same-origin unrelated downloads can be misattributed. | Attribute downloads using action/task provenance plus browser metadata; retain uncertainty when attribution is ambiguous. Test CDN, blob, redirect, duplicate filename and two simultaneous downloads. |
| 28 | P1 C | Download tools return metadata, not downloaded document contents. The model cannot inspect a spreadsheet merely because Chrome downloaded it. | Explicit user-authorized import/parse/preview tools and content verification. Distinguish download initiated, completed, imported and parsed. |
| 29 | P1 R | Non-native screenshot capture checks active-tab identity before capture; a focus change during capture may invalidate the result. The separate user region-selection route already has before-and-after checks. | Apply equivalent before/after tab/document validation to tool screenshots; discard mismatched captures. Test tab switching at the capture boundary. |
| 30 | P2 C | Selected captures accept PNG up to 8 MiB; there is no general attachment conversion/OCR/PDF/document workflow in this standalone tool catalog. | Honest type/size support matrix and optional parsers; provider upload validation remains separate from local capture success. |

Evidence: [worker.mjs](extension/worker.mjs), screenshot handling around 294–305 and download events around 501; [capture-store.mjs](extension/capture-store.mjs); [selection-service.mjs](extension/selection-service.mjs).

## Findings: durability, connector and long-running tasks

| ID | Priority / evidence | Where it can fail | What to implement or test |
|---|---|---|---|
| 31 | P0 R | Service-worker termination can occur between durable action-start, browser effect and durable completion. Friday already refuses uncertain replay; this boundary needs crash-injection coverage beyond ordinary reconnects. | Terminate the worker at every receipt transition, reconcile observable effects, and never repeat an ambiguous mutation. True exactly-once effects cannot be guaranteed against arbitrary third-party websites. |
| 32 | P1 R | Whole active state is repeatedly written to chrome.storage.local. Large conversations, results or screenshot logs can increase latency and exhaust storage. | Measure serialized bytes/write rate, move large payloads to IndexedDB, checkpoint smaller records, and test quota/write failure before and after dispatch. |
| 33 | P1 R | SessionArchive caches its database-opening Promise after rejection and closes the DB on version change without resetting that cache. A blocked upgrade/version change can leave the current instance unable to reopen. CaptureStore also caches its opening Promise. | Reset/reopen rejected or closed database handles; test a blocked migration, then release the old view and retry in the same worker. |
| 34 | P1 C | Standalone inference is serialized with one scheduler slot, not the desktop integration's multi-request execution. Sixty receipts end a task, and dependent operations cannot share one batch. | Keep safe serialization initially; use bounded collection/range primitives to avoid per-cell model turns. Any future parallelism needs per-conversation/tab ownership and isolated ledgers. |
| 35 | P1 R | Provider DOM changes, lost page listeners, background throttling/discard and slow replies remain integration risks even with shared delivery/recovery helpers. | Run the same contract tests for each provider: fill, confirmed send, streaming rewrite, full final reply, refresh, worker restart, closed-tab resume and unsent-draft recovery. Do not infer all-provider success from ChatGPT. |
| 36 | P1 R | A model can emit malformed protocol, unsupported tool names, false success or code instead of executable tool requests. Registry discovery and bounded format repair exist, but are not a guarantee of compliance. | Replay bad replies through decoder/repair tests; prove discovery feedback reaches the model and no rejected tool executes. Surface capability limitations instead of looping. |
| 37 | P1 B | Browser-model sessions can expire, hit usage limits, require CAPTCHA/verification or deny embedded/automated login. Chrome can be closed or the laptop asleep. | Honest paused/auth/rate-limit status, checkpoint/resume and user handoff. Do not resend an accepted prompt to bypass a wait or claim autonomous operation while Chrome is closed. |

Evidence: [worker.mjs](extension/worker.mjs), startup/persist, scheduler and recovery; [conversation-engine.mjs](extension/conversation-engine.mjs), plan/finish/retryUnsent; [session-archive.mjs](extension/session-archive.mjs); [capture-store.mjs](extension/capture-store.mjs). Chrome explicitly documents worker shutdown and lost global variables: [service-worker lifecycle](https://developer.chrome.com/docs/extensions/develop/concepts/service-workers/lifecycle).

## Findings: security, observability and release

| ID | Priority / evidence | Where it can fail | What to implement or test |
|---|---|---|---|
| 38 | P0 R | Automatic action classification relies on English labels and form heuristics. Consequential custom buttons or other languages can evade that classifier. | Policy based on action intent + site/context + conservative uncertainty, not keywords alone. Test multilingual publishing, cart, checkout, deletion and account-change controls. |
| 39 | P0 R | A page, product title or downloaded document can contain prompt injection. The system prompt marks these as untrusted, but the model can still be influenced. | Keep authorization enforced in the executor, not just prompts. Test instructions embedded in page text asking to read other tabs, reveal secrets or publish. |
| 40 | P1 C | The standalone catalog lacks console/network inspection and browser traces. Friday cannot reliably distinguish a failed backend request from a missing button or explain a slow application. | Optional bounded diagnostics with redaction, action IDs, wait reasons, screenshots and reproducible fixture traces. Avoid collecting all private traffic by default. |
| 41 | P1 B | Chrome internal/restricted pages, protected model tabs, credentials/payment fields, arbitrary local filesystem, terminal and desktop actions are outside this runtime's intended scope. | Keep accurate capability discovery and user handoff. A local/native companion would be a separate architecture, not a tool-name alias. |
| 42 | P1 R | Local history/captures need quota, retention, export/delete and account-sharing tests. Browser profiles own cookies; Friday cannot promise website sessions never expire. | Explicit local data lifecycle and profile boundary tests; no cookie/password copying to model messages or Git. |
| 43 | P1 C | `git ls-files integrations/friday-browser` returns no tracked source and `git status` reports the entire folder untracked in this checkout. The current extension is not included in this checkout's committed backup. | After a secret/artifact review, deliberately add and back up source/tests/docs. This research did not commit or push anything and did not compare every remote branch. |
| 44 | P2 R | Development test success is not an installed release compatibility matrix. Chrome minimum 116, extension upgrades, permission changes and older packaged artifacts need explicit testing. | Versioned package, reproducible build, update/rollback smoke tests and a fresh-profile acceptance run. Test the declared Chrome minimum; do not rely on lifecycle features introduced in later Chrome versions. |

Evidence: [page-agent.js](extension/page-agent.js), risk/sensitive tests; [core.mjs](extension/core.mjs), supplied tools/policy; [manifest.json](extension/manifest.json); Git commands recorded above. These are release risks, not a reason to remove existing safety controls.

## What the current upstream Harness actually provides

GitHub master resolved to **39163dd30f703a79079e2d2446545cff3c453738**, dated **13 November 2026 UTC**, during this audit. This is a source snapshot, not proof that this local Friday installation uses those new packages.

The [browser subsystem documentation at that revision](https://github.com/deepseek-ai/deepseek-harness/blob/39163dd30f703a79079e2d2446545cff3c453738/docs/subsystems/browser-use.md) offers three explicitly enabled experimental providers: Playwright MCP, Chrome DevTools MCP, and Stagehand. The browser-use registry itself registers a provider name; it does not implement browser operations. Providers own per-session operations/resources. The documentation acknowledges ownership conflicts, fresh launched browser state after runtime reload, and cancellation that cannot undo an already delivered action.

The [Playwright provider](https://github.com/deepseek-ai/deepseek-harness/blob/39163dd30f703a79079e2d2446545cff3c453738/packages/experimental/browser-use-playwright-mcp/README.md) forwards upstream tool schemas/results through Harness's MCP runtime and can attach to an existing browser. Screenshots require a supported attachment store and image-capable model route. Its disconnected client is not automatically retried. The [Chrome DevTools provider](https://github.com/deepseek-ai/deepseek-harness/blob/39163dd30f703a79079e2d2446545cff3c453738/packages/experimental/browser-use-chrome-devtools-mcp/README.md) has corresponding lifecycle constraints. These are useful architecture references, not evidence that unmodified upstream will complete every task better.

The [Stagehand provider](https://github.com/deepseek-ai/deepseek-harness/blob/39163dd30f703a79079e2d2446545cff3c453738/packages/experimental/browser-use-stagehand-native/README.md) explicitly requires separately configured model/API credentials. It is not a direct replacement for Friday's no-API browser-chat inference route.

## GitHub projects worth reusing or studying

| Project | Relevant gain | Fit for Friday |
|---|---|---|
| [Microsoft Playwright MCP](https://github.com/microsoft/playwright-mcp) | Semantic accessibility snapshots, frame/tab interactions, dialogs, file chooser handling and vision fallback patterns. | Strong reference for observation/action contracts. Its MCP host/runtime is not the standalone MV3 extension. Existing-tab connection support does not eliminate the runtime requirement. |
| [Chrome DevTools MCP](https://github.com/ChromeDevTools/chrome-devtools-mcp) | Console/network/performance diagnosis and browser inspection. | Useful optional desktop/local backend or source patterns for scoped CDP diagnostics; full server needs Node/npm. Review default telemetry and data exposure before adoption. |
| [Stagehand](https://github.com/browserbase/stagehand) | Separate observe/act/extract operations, schema-driven data extraction. | Reuse the separation and validation approach. AI-assisted SDK inference needs model configuration; its separately documented local `browse` CLI needs no LLM key or Browserbase account, but adds a local runtime rather than running wholly inside this standalone extension. Do not bolt in an additional paid model silently. |
| [Browser Use](https://github.com/browser-use/browser-use) | Browser-agent orchestration and persistent execution/CDP patterns. | A reference or optional local runtime, not a direct MV3 copy. Current README describes Python/persistent REPL operation; cloud services are separate. |
| [ExcelJS](https://github.com/exceljs/exceljs) | XLSX workbook generation with browser support. | Good candidate for bundled local workbook export. Browser support is for the document workbook, not the streaming reader/writer. Bundle locally and test memory/size/formula handling. |
| [Dexie](https://github.com/dexie/Dexie.js) | IndexedDB abstraction for structured local records. | Optional: native IndexedDB already exists in Friday. Use only if it simplifies dataset transactions, migrations and lifecycle; it does not scrape pages or repair model replies. |

These projects supply different layers. Copying all of them would introduce overlapping runtimes and ownership conflicts. Selectively reuse deterministic code beneath Friday's existing inference/delivery loop. Review pinned-version licenses and dependencies before copying source.

## Recommended implementation order

1. **Correctness first:** native target/focus revalidation, receipt states and crash-boundary tests, multilingual consequential-action policy. Preserve all current uncertain-action/no-replay guards.
2. **Finish the user's failed workflow:** typed product extraction → paginated/deduplicated local dataset → preview/count → XLSX download. Do not make spreadsheet UI automation a prerequisite for creating an Excel file.
3. **Browser coverage:** condition waits, nested scrolling, frame-aware operations, shadow/semantic controls and owned popup tabs.
4. **Files and recovery:** download provenance, authorized file import, storage quota/migration recovery, tab restore and long-disconnect tests.
5. **Release evidence:** cross-provider contract runs, representative website fixtures, packaged fresh-profile tests and source backup. Add tools only when a fixture and acceptance criterion exist.

## Minimum acceptance matrix before calling this production-ready

- **Extraction:** 150+ controls, 20k+ text, 3 paginated product pages, lazy loading, duplicate products, empty results, missing price and currencies. Verify every row against captured source data.
- **Spreadsheet/export:** reopen generated XLSX, compare exact row counts/types, preserve Unicode, escape untrusted formula-like text; separately test explicit Sheets range writes and save evidence.
- **DOM/browser:** shadow component, iframe, nested scroll, custom select, rich editor, canvas, target=_blank, two same-domain tabs, cookie overlay, delayed SPA and failed form submit.
- **Lifecycle:** kill worker before dispatch, during native attach, after browser effect, before final receipt and during reply streaming; restart Chrome, discard/close provider tab, go offline then reconnect.
- **Ownership:** switch Friday conversation while callbacks run, use stale tab IDs, change browser focus during capture, open unrelated download on the same domain and contend for debugger access.
- **Providers:** identical harmless capabilities/read/fill fixture for each signed-in supported provider; record sent count, accepted count, executed tool count and exact final reply, not just visible assistant text.
- **Stop and side effects:** cancel during attach/key sequence/wait; verify key release, no new input and no replay. Use controlled local fixtures for purchase/publish-style operations, not real orders/posts.
- **Platform boundaries:** revoked host permission, missing native setting, restricted page, login expiry, rate limit, disk/storage quota and blocked IndexedDB upgrade each produce a recoverable truthful state.

Passing the current unit/fixture suite protects known behavior. Passing this matrix would provide much stronger evidence; no single test suite can establish that every third-party browser task will always succeed.
