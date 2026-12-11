# Original connector versus Friday Browser

## Finding

Friday Browser shares the original website adapter and substantial protocol/session code, but it is not the original Harness runtime packaged as a Chrome extension. Its request controller, persistence wiring, permission UI and browser executor are new. Copying the helpers did not preserve every lifecycle guarantee supplied by the original backend and background worker.

This audit covers the request path relevant to the observed failures: original bridge, extension background/page/tab manager, protocol/context/session adapters, standalone controller, recovery, permissions and browser-tool dispatch. It is not a claim that every repository file or provider account has been fully audited or live-certified. The original manifest itself labels the integration experimental; previous successful workflows do not establish fault-free behavior.

## Comparison

| Area | Original connector / Harness | Standalone implementation and finding |
| --- | --- | --- |
| Task owner | `bridge.mjs` owns jobs, queue admission, activity and journal; `extension/background.js` reserves a running job before its first asynchronous lookup | `extension/worker.mjs` supplies a new controller. Its earlier overlapping planning/recovery paths could interrupt one another. Planning, delivery and recovery now share per-request in-flight guards. |
| Start ACK | Original background retains job ownership when a start port is rejected or hangs, awaiting a job-owned terminal event | Earlier standalone catch paused immediately and could reject a later valid reply as expired. It now races start acknowledgment against terminal completion, retains ownership on lost ACK, and never resends merely to recover the acknowledgment. |
| Opening a model tab | Original background acquires a tab, then waits for its expected document before delivering | Standalone acquired once for planning and again for delivery. Chrome's transient `about:blank` plus `pendingUrl` was misclassified as a moved tab. Pending navigation is now validated against the saved provider/chat; the raw placeholder is not treated as a ready document. |
| Fresh tab metadata | Original readiness checks inspect the actual page and expected navigation URL | Standalone waited for the tab but reused the pre-wait tab object. It now uses refreshed metadata. A current foreign URL without a valid matching pending destination still fails closed. |
| Stop and late errors | Original running-map cancellation prevents inactive jobs from continuing | Standalone `pause()` previously checked task ID alone and could revive a stopped task after a delayed error. Terminal phases are now immutable to late pause callbacks, with job identity checked where applicable. |
| Session ownership | Original commands carry explicit session and provider ownership | Standalone used mutable global state during asynchronous acquisition. It now checks that the task and conversation still own the result before updating bindings. |
| Existing drafts | Original page adapter was intentionally allowed to replace editor contents in its paired chat. The separate original browser driver also preserves drafts in some paths | Standalone added a blanket `hasDraft` stop. That protected human text but also stranded Friday's own unsent envelope. New recovery requires a locally owned request ID, exact SHA-256 content identity, same tab/provider/chat and a page receipt proving Send had not started. Legacy/unproven and human-edited drafts remain protected. |
| Ambiguous submission | Original page receipts distinguish submission from response processing; recovery requires a positively identified turn | An interrupted post-click correlation could have no saved turn key. The page can now promote a `submitting` receipt only after observing exactly one user turn with that request's marker in the same chat. Recovery observes the existing reply and does not click Send. |
| Send lookup | Shared adapter searched the composer form, falling back to the whole document | A whole-document lookup could include another composer. Send is now scoped to the current editor's form/nearest container; a disabled local control does not authorize using an unrelated one. Multiple enabled local Send controls still block submission. |
| Completion detection | Shared helper was also used for copy/completion affordances | The Send ambiguity rule was incorrectly shared with read-only completion observations. Multiple completion affordances no longer become a false "multiple Send controls" failure. |
| Website permission | Original manifest registers content scripts on specific provider sites | Standalone uses optional host permission and dynamic injection. The actual Chrome session denied ChatGPT access. This is a platform/permission difference, not a Google Sheets login failure. Reconnect now requests only the selected provider's declared origins through the user's click. |
| Browser actions | Harness retains its existing native browser/desktop tool implementations and permission system | Standalone `page-agent.js`, `core.mjs` and `debugger-input.mjs` are a smaller replacement executor. They cannot be described as the full Harness browser or computer-use system. Sheet semantics, frames, native input and file capabilities require their own acceptance tests. |
| Persistence | Original backend maintains an on-disk journal and running-job state independently of the chat UI | Standalone uses Chrome storage for the current ledger and IndexedDB for archives. MV3 workers may stop. Recovery must reconstruct actual ownership and receipts, not infer success or replay a command. |
| Diagnosis | Original journal/background status preserve transport errors | The minimal standalone UI collapsed distinct failures into a generic reconnect message. An optional Connection details control now exposes the actual local status without filling ordinary chat with tool schemas or transcripts. |
| Test realism | Original regression coverage includes lost start ports and provider recovery | Some standalone fixtures returned final URLs immediately and used fixed sleeps for completion. They did not expose Chrome's pending navigation or every asynchronous scheduling race. Pending-URL and ownership cases were added; assertions now wait for actual delivery rather than assuming a fixed sleep is sufficient. |

## What was actually shared

`build.mjs` now copies 22 original files and records their SHA-256 values in `extension/vendor/sources.json`. Seven browser variants adjust platform imports so the existing algorithms can run without Node filesystem/crypto APIs. These include the protocol decoder, context transfer, session store, handoff, provider catalog, page adapter, tab manager, uploader, activity, interactions and discovery helpers. Version 0.6.4 also shares `delivery-lifecycle.js` with the original relay for start/terminal acknowledgment ownership and in-flight guards.

The independent controller is still `extension/worker.mjs`. The Chrome browser executor is still local to this extension. Shared source hashes verify copied files; they do not prove that their new callers schedule them correctly, that Chrome's real page timing matches a fixture, or that the complete original Harness feature set exists here.

## Confirmed live observations versus inference

- Live: Chrome denied model-site access during one reconnect. A later reconnect passed that check.
- Live: an old editor draft was an actual unsent Friday envelope, not placeholder text.
- Live: a fresh ChatGPT chat received the introduction and returned `HARNESS_READY`.
- Live: the full-task acceptance did not complete, and an unsent envelope remained. No Google Sheet cell edit was verified.
- Live: Connection details exposed the "paired website tab was navigated to another website" error during a freshly opened provider tab.
- Source/test finding: pending-URL handling, stale metadata, lost ACK ownership, cancellation and overlapping recovery are concrete gaps. Tests reproduce the relevant cases, but this does not prove each gap caused every earlier failure.
- Live testing stopped when the user pressed Escape. The final navigation/ownership changes were not activated and revalidated afterward. Earlier legacy drafts were not erased or silently resent.

## Validation and sign-off

The final combined regression run passed **337 tests, with zero failures, cancellations or skips** (`audit-final-v063.log`). The shared-source checks also passed all 28 checks, verifying the copied files and permitted import adaptations.

Regression tests cover ACK loss/hang, concurrent recovery, late cancellation errors, proven unsent-draft replacement, rejection of human/foreign/submitted/unknown drafts, marker-only observation recovery, pending tab reuse, foreign pending destinations, full/incremental protocol context, tool receipts, approvals and original provider adapter behavior. Logs are under `output/playwright/friday-browser/`, including `audit-final-v063.log`, `transport-audit.log`, `content-audit.log` and `audit-navigation.log`.

Offline tests are not live acceptance. The remaining required check is one complete real sequence in the existing Chrome profile: introduction → task submission → browser read/tool result → full answer in Friday, followed by refresh/Stop/reconnect checks without duplicate submission. Sheet writes should then use a separate disposable test sheet and verify saved cell contents. No production-ready or perfect claim is justified before these pass.

## Recommendation

Keep one shared website adapter, protocol/context implementation and tab manager. Extract the original running-job/terminal-ACK/cancellation state machine into a reusable platform-neutral controller rather than maintaining two independently evolving implementations. Keep the Chrome-specific execution and storage behind explicit adapters. Use the same failure-injection cases against both controllers, and add real-Chrome navigation/large-editor acceptance to release criteria. Feature expansion should wait until the current live round trip passes reliably.

## Follow-up implementation: 0.6.4

The ACK/terminal wait and in-flight guard are now shared source used by both runtimes. Stop is checked again before page dispatch, debugger input and new-tab creation; native input releases an already pressed key/button without typing another character after cancellation. Page-preparation and queued model callbacks cannot revive a stopped task or mutate a new conversation. Manual connection callbacks capture their original session, and opening a provider no longer silently retries through an unguarded fallback.

Saved provider pairs carry a validated remote `chatId` alongside their URL and ephemeral Chrome tab ID. Temporary ChatGPT draft IDs and login query strings are excluded. Pending homepage-to-chat navigation cannot overwrite an established chat URL. Existing tab recovery and closed-tab reopening use the saved URL, without submitting prompts or replaying browser actions.

The browser executor now exposes read-only `browser_capabilities` and an approval-controlled `close_tab`. These are real registered tools. Capability discovery explicitly reports native-input readiness, frame limits, screenshot/attachment limits and absence of terminal, arbitrary filesystem and desktop control. Full Harness runtime parity is **not implemented** by these changes; those native capabilities require a local runtime integration, not another website selector.

The real-browser smoke uncovered another adapter gap: a direct-body editor could not find its sibling Send. It now accepts only direct sibling controls in that layout, ignoring nested foreign controls and still rejecting ambiguity. This fix is shared with the original connector.

Validation: **352 combined regression tests passed** (`lifecycle-fixes-regression.log`). Isolated real Chrome extension tests passed in DOM and native-input modes, with full replies, approval/completion refresh and one task form submission. The native test separately sends a deliberate Enter afterward and verifies that additional submission as a separate test action. The disposable canvas-sheet test passed with one model-task commit; additional direct diagnostic edits are separate explicit tests. Model readiness/picker checks passed with zero prompts sent and zero duplicate provider tabs. These model pages are synthetic; they are not live ChatGPT or signed-in Google Sheets acceptance. Existing user tabs and logins were not changed by those tests.
