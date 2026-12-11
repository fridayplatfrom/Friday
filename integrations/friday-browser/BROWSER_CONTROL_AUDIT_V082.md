# Friday browser-control audit and cursor update — 0.8.2

Scope: the standalone Friday Browser extension's task lifecycle, page observer/executor, native input, tab ownership, cancellation, model connector integration and on-page feedback. This is a source audit plus controlled Chromium testing, not certification of every website or authenticated provider.

## Changed now

The disappearing cursor was caused by `expiry=setTimeout(hide,2000)` after every visual update. It had no persistent connection to task state. The replacement keeps the cursor alive through the task, preserves its last observed position, and displays **Thinking…** while the website model is answering. It does not invent cursor movement or expose private model reasoning.

Task pages have a compact lavender/dark bottom bar: current status and **Stop task**, with “Stop to take over this page.” It uses the existing task cancellation/receipt path. **Escape** requests the same cancellation from the page. Completion and confirmed Stop remove the indicator and release input protection. Turning off Show automation cursor hides the pointer while retaining the Stop control.

**Protect page during tasks**, enabled by default in Controls, intercepts accidental trusted user clicks, typing, scrolling, paste and drag events in the task's main document. Fixed native Chrome events receive short-lived, event-specific permits so Friday's own native typing/clicking still works. DOM executor events retain their existing behavior. This is a best-effort accidental-interference guard, not an OS lock or a security boundary: it cannot lock Chrome's address bar, browser menus, native dialogs, other applications or every cross-origin iframe. Website scripts can still change their own page. Trusted automation and physical input matching the same permitted event at the same instant cannot be perfectly distinguished.

Overlay updates are throttled, refreshed by heartbeats and reattached on navigation. Provider/model tabs and incognito tabs are excluded; optional website permissions still apply. Overlay messages require an acknowledgment: an unrelated listener returning nothing is not mistaken for a working cursor listener. The overlay is excluded from normal page text/element extraction.

A **15-second lease** prevents a lost extension connection from trapping the page. If updates stop, the pointer disappears, input protection releases, and the bar reports “Connection lost · Page unlocked.” This does not claim the task was cancelled. Stop remains available to request confirmation. No tool or prompt is retried by the overlay.

## What the executor already does well

- Task-owned tab IDs and document/element references; protected model tabs; exact URL reuse and pending-open coalescing.
- Observe → act → after-snapshot flow, preflight checks for stale/covered targets, and explicit uncertainty after lost action acknowledgments.
- Receipts persisted before dispatch; old results cannot authorize a second execution. Stop cancels queued work and preserves completed receipts.
- Bulk reads/extraction/opening with bounded three-page concurrency; bulk standard form fields with per-field results. Dependent or consequential actions are not blindly parallelized.
- Native mouse/keyboard, DOM controls, open shadow-root observation, nested scrolling, screenshot capture, observed product/table extraction and CSV/XLSX exports.
- Saved chat URLs, human-draft protection, request ownership and existing connector recovery. Cursor work does not rewrite provider scripts or introduce another execution engine.

## Remaining gaps and recommended order

| Priority | Area | Source finding / limit | Improvement |
|---|---|---|---|
| First | Success verification | Many actions return an after snapshot; the model still judges success. A dispatched click is not proof that an order/post/save succeeded. | Add declarative assertions for expected URL, visible text, field state, row count and server acknowledgment. Separate “input sent” from “verified success” in cards. |
| First | Recovery UX | Unknown mutations are correctly held for inspection; the user still needs to understand the difference between retryable observation and an uncertain write. | Show one recovery card with last verified state, failed observation, and safe next read. Retry reads automatically within bounds; never replay an unknown write. |
| First | Frame targeting | Frame IDs are offered, but native input explicitly rejects child frames. Main-document input protection does not comprehensively cover cross-origin frames. | Implement frame geometry/focus and per-origin frame ownership before extending native input/guards. Test embedded forms and payment/login frames without handling credentials automatically. |
| First | Spreadsheet reliability | Canvas pixels are not cell values. Current Sheets support uses accessible editors/keyboard grids; it is not a general range writer. | Add a dedicated observed-range operation, write/read-back checks and explicit overwrite handling. Use a connected Sheets API/MCP tool when the user configures one. Do not claim an export edited an existing sheet. |
| Next | Observation cost | `page-agent.js` resets its root cache per message and traverses DOM/open shadow roots; large pages can be costly. | Narrow queries, bounded per-frame indexes, incremental observations and mutation-driven invalidation. Measure P50/P95 for observe/act/verify separately. |
| Next | Readiness waits | Loading/settling and wait helpers poll. Network idle alone would also be unreliable on continuously updating pages. | Wait for a specific actionable control or outcome with a bounded deadline, then verify. Keep screenshot/vision fallback for ambiguous states. |
| Next | Native typing cost | Canvas typing emits characters individually and validates focus repeatedly. | Keep safe `fill`/insertText for ordinary fields. Benchmark batched keyboard chunks only for tested editors, with focus checks and read-back after each chunk. |
| Next | Custom controls | Standard inputs/selects/checks are covered; custom date pickers, virtual lists, drag/drop, rich editors and closed shadow roots vary. | Add capability-driven adapters and fixtures for each control type; report unsupported controls explicitly. |
| Next | Data extraction | Product extraction relies on known DOM selectors and loaded content; it does not prove complete pagination or dynamic-list coverage. | Add configurable field maps, pagination coverage, row provenance, incremental deduplication and missing-field indicators. Preserve observed facts rather than inventing values. |
| Next | Manual takeover | Stop works; there is no separate general pause/inspect/resume transaction for every site flow. | Add Pause and Take over, then resume only after a fresh observation and pending-action reconciliation. Keep Stop as a distinct terminal action. |
| Next | Progress presentation | Status is phase-based; the model generally supplies no reliable percentage or ETA. | Show actual completed steps, elapsed time, current tab/site and concise receipt summaries. Avoid fabricated percentages and constant unnecessary cursor motion. |
| Next | Screenshots | Cursor/Stop UI may appear in screenshots; screenshots are not a universal automatic vision loop. | Hide only overlay visuals briefly during capture while retaining cancellation ownership, then restore them. Offer before/after comparison and capability-checked model sharing. |
| Next | Small screens/accessibility | The bar has semantic controls, keyboard Stop and reduced-motion styling; more website/viewport coverage is needed. | Test 320px widths, zoom, RTL, keyboard-only use, screen readers and pages with sticky bottom controls. Make the bar repositionable without obscuring targets. |
| Later | Site workflows | General browser primitives require many model decisions for recurring tasks. | Add versioned, user-visible playbooks for product collection, forms and account dashboards. Each step needs assertions and an idempotency strategy. |
| Later | Downloads/uploads | Exports and selected screenshots/images work; Chrome/native file pickers and arbitrary filesystem access remain separate capabilities. | Add explicit capability checks and file receipts. A browser-only extension cannot silently pick arbitrary local files. |
| Later | External tools | MCP now supports HTTP tools, but OAuth, local stdio and binary MCP media are not complete. | Add OAuth with token refresh, then a separately installed local bridge if needed. Keep remote tool results untrusted and unknown writes non-retryable. |
| Ongoing | Provider drift | Provider DOM selectors, login checks, rate limits and anti-automation blocks remain external dependencies. | Maintain provider-specific contracts, deterministic fixtures and opt-in live canaries. Isolate fixes so one provider cannot break the stable ChatGPT path. |
| Ongoing | Release readiness | Local fixtures prove bounded cases, not universal behavior. | Keep a real-site acceptance matrix, long-running restart/dropout tests, resource budgets, diagnostic redaction and signed distribution/rollback. |

Recommended next milestone: **declarative browser assertions plus a clear recovery card**, followed by iframe/Sheets hardening. These improve completion reliability more than adding more cursor animations.

## Key source locations

- Task lifecycle and cancellation: `extension/worker.mjs`
- New task-owned UI lifecycle: `extension/task-overlays.mjs`
- Cursor, Stop and main-document input guard: `extension/automation-cursor.js`
- Observation/DOM execution: `extension/page-agent.js`
- Native input and pre-dispatch permits: `extension/debugger-input.mjs`
- Tab reuse and discovery: `extension/tab-directory.mjs`
- Safe liveness retries: `extension/browser-probe.mjs`
- Bulk execution: `extension/bulk.mjs`
- Model ownership/draft recovery: `extension/conversation-engine.mjs`, `extension/owned-drafts.mjs` and copied provider connector files

## Validation and activation

The cursor acceptance uses real isolated Chromium, a synthetic chatbot and a local form. It verifies persistence beyond the old timeout, Thinking without position reset, manual click/type/scroll protection, actual native fill/click, completion release, navigation reattachment, pointer preference, on-page Stop, Escape and no prompt resubmission. Additional tests cover overlay acknowledgments, throttling, task-ending races and stale Stop ownership. MCP and existing export/screenshot workflows are rerun.

Artifacts: [cursor result](../../output/playwright/friday-browser/task-cursor/result.json), [Thinking screenshot](../../output/playwright/friday-browser/task-cursor/thinking.png), [unit/regression log](../../output/friday-cursor-tests.log).

Final checkpoint: **164 automated tests passed, zero failed/skipped**. The real Chromium cursor acceptance passed, including page-removal recovery and lease-expiry unlock. The MCP tool round trip and existing export/screenshot browser workflow passed with the new task overlay enabled. The final interrupted-state status refinement passed its focused overlay tests. Build retained 22 exact shared connector source copies.

An earlier isolated connection attempt returned not-ready before task start; a subsequent complete run passed. That rerun is not proof that all cold-start intermittency is eliminated. Repeated startup/reconnect testing remains part of the release-readiness work above. The cursor acceptance also found and fixed an unrelated-listener acknowledgment bug before passing.

The 0.8.2 package contains 76 extension files. SHA-256: `f18807fe854ee41743d23dbfb578546d29b2fd6f2ae5c94fd976cec55677d6ec`.

Reload the same installed extension folder after current tasks settle to activate 0.8.2. Saved chats and website logins are not cleared. This does not make every website controllable or guarantee that an already-dispatched remote action can be undone by Stop.
