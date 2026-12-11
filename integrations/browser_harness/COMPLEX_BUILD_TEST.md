# Friday complex website build — 2026-11-13

Outcome: assisted end-to-end acceptance of the scenarios below, with real failures
found, fixed and retested. This is not a claim of production readiness or exhaustive
coverage of all websites/providers.

## Build and preview

ChatGPT, connected through Friday Desktop, wrote the actual `index.html`, `app.css`
and `app.js` in the isolated `friday-studio-dashboard-20261113` workspace project.
The operator did not write or repair the website's source directly. Test fixtures
were generated separately in the workspace browser artifacts directory.

Phase 1 created a three-column project dashboard with eight fictional tasks and
opened it in the existing right-side Browser. Phase 2 added task editing, search,
priority/assignee filters, metrics, localStorage and JSON import/export. The same
preview changed from “Scaffold ready” to “Live build complete” while the model
updated files, with no second navigation or manual reload during that build phase.
Native history compaction also occurred during the task.

Live reload is opt-in via `?friday-live=1`. The local preview polls content tags
for its document and local stylesheet/script files. It never resends agent actions
and stops auto reload after user input to protect drafts.

## Failures and repairs

| Observed failure | Repair and evidence |
| --- | --- |
| ChatGPT returned `tool` instead of `name`; the build stopped before any call ran. | Strict envelope validation remains. Wrong/extra fields, invalid argument objects and invalid batch sizes now receive one correction attempt before execution. A live Gemini test deliberately sent the wrong field and recovered to exactly one successful read-only discovery call, followed by the complete reply. Repeated malformed replies stop. |
| Desktop opened after the bridge was ready but before the server owner link was written. | Bounded wait for the newest server link. Subsequent startup and reconnection succeeded without the premature “start server” error. No fallback to an older sign-in link. |
| Native model selection required a redundant intermediate menu. | Automatically enter its model list only when the root pane has a single browser-model action. Native selection, locks, reasoning controls and handoff remain authoritative. Live list opening and single-Escape closure passed. |
| An upload inside the workspace was denied because Windows path capitalization differed from upstream's allowed root. | Resolve real files, check workspace containment and forward the exact allowed-root spelling. Outside files, redirected links and directories fail before dispatch/receipt creation. The live mixed-case invalid and valid uploads both passed after activation. |

The old rejected upload receipt was reviewed as confirmed-not-applied only after
its exact native pre-upload access-denial result was inspected. It was not blindly
retried. The model stopped on that error instead of proceeding with another write.

## Functional checks

- Empty task title produced the inline validation error.
- Created one synthetic completed task: totals changed from 8 to 9 and completion
  from 25% to 33%.
- Edited that task's title and status: still 9 tasks, now 4 in progress, 2 completed,
  3 to do, with 22% completion. The test task was not duplicated.
- Combined description search, high-priority and assignee filters returned that
  one task; a nonmatching priority produced empty-column states.
- JSON export downloaded into the existing workspace browser artifacts directory.
  The actual 2,898-byte JSON was inspected: 9 tasks, 9 unique IDs, one edited test
  task, and the expected status totals.
- Native invalid JSON-structure upload produced the website's validation message
  and preserved the current 8-task starter board after backend preview recovery.
- Native valid upload imported the exact exported 9-task board, including the
  edited task. Full native results and the final report returned to Friday.
- Desktop-only close/reopen restored the same preview URL automatically, with 9
  tasks and the edited item intact. All 28 provider URLs and durable submission
  receipts were unchanged. No new prompt was sent by that restart.

The final full integration suite passed **471 tests**. Focused tests cover strict
bounded tool repair, direct-menu Escape behavior, startup readiness, live preview
and workspace upload containment. `git diff --check` passed.

## Limits observed in the initial pass

- A backend restart stops the temporary preview server. Reopening the workspace
  file creates another preview origin; this run explicitly restored its test data
  from the verified export. Durable preview origin/server recovery remains open.
- While browser automation is attached, its pending upload chooser is handled
  through the native `browser_file_upload` tool. A direct click did not open the
  OS file picker during this test; a seamless manual picker handoff is unverified.
- ChatGPT once acknowledged phase 2 without implementing it. An explicit operator
  follow-up was required. Semantic task-completion checking is not solved by
  protocol repair; an acknowledgement is not evidence of completed work.
- Destructive deletion, corrupt localStorage, phone layouts, backend/database
  functionality, OS reboot and prolonged offline recovery were not accepted in
  this pass. Browser reports showed zero console errors and one warning; the
  warning was not classified.

Local screenshot evidence is in `output/friday-studio-scaffold.png` and
`output/friday-studio-final.png`. Private transport logs, provider chat URLs and
sign-in data are not included in this report.

## Follow-up recovery acceptance — 2026-11-13

- Preview identity (port and capability path) is now durable in private workspace state. Backend restarts prewarm these servers without opening browser contexts or replaying actions. Live restart restored the exact old preview origin and its nine-task localStorage board. Occupied-port recovery fails without rotating the origin.
- Idle native browser automation no longer owns every file chooser. Active agent calls and their pending upload chooser retain interception; idle direct clicks open the Windows picker. The live manual invalid-import selection displayed the expected validation error and preserved all nine tasks. A subsequent native snapshot succeeded.
- A narrow tool-free readiness/status acknowledgement receives one bounded continuation correction. A live Gemini deliberate readiness reply recovered to exactly one discovery call and its complete final marker. This does not certify arbitrary semantic task completion.
- Uncommitted transient DOM rewrites are held until a validated final reply. Already-emitted prose, uncertain sends and transport failures are never silently replayed.
- Current human task metadata is repeated in full, incremental and multipart context; native auxiliary compaction requests remain auxiliary. This addresses observed stale-task replies after compaction.
- Full integration suite after these changes: 478 passed; no failed or skipped tests.

Backend website and observer-reconnect acceptance results are recorded below when completed. Synthetic fixtures and private transport evidence remain under ignored output files.

The live progress observer was disconnected during a real ChatGPT build and reattached to the same run from its saved event cursor. All 342 characters of the final report were recovered exactly, including RUN_FINISHED. The run retained 12 unique tool call IDs; observer reconnect used GET only and did not resubmit or cancel the native task. The report disclosed a real SQL failure; transport completion is not website acceptance.

A further live long-session failure was reproduced: native compaction replaced the original human turn with a compact-checkpoint. Sending activeRequest:null incorrectly caused the model to stop with “No new coding task is active.” The adapter now carries that native checkpoint as the compacted active task, with explicit receipt authority, while auxiliary compaction still has no execution request. A new real-shape regression covers checkpoints, tool results, runtime context and a subsequent overriding human instruction. Full suite after this repair: 479 passed.

The stress run then reproduced compaction churn: a 47,161-character registry plus system/checkpoint and source excerpts crossed the 32K planning window’s 19,660-token pressure threshold. The operator stopped the inspection-only run; no source edits had occurred. The default local planning window is now 64K (pressure threshold 39,321), while native compaction, multipart message admission and all retry protections remain enabled. A budget regression includes the observed registry/system/checkpoint/read footprint. This is a planning budget, not a guarantee about website model context capacity.

The real workshop-store build and repair were performed through Friday/ChatGPT native write/edit/pwsh tools. An independent operator API acceptance script passed all nine groups: six seeded products, unauthenticated rejection, static file containment, malformed input 4xx, signup/session flags, invalid quantities, four concurrent same-key checkouts yielding one database-priced order, logout/login/order history, and invalid login rejection. The first generated SQL failed at runtime and a subsequent repair failed syntax validation; both errors returned through Friday and were repaired by the model. No operator source edits were applied to the website. Fixtures are local test accounts/orders only; no payment integration or external purchase occurred.

Visible UI acceptance: the synthetic API account signed in through the real right-side browser form. One Creative Coding Lab item was added, the Photography filter hid it from the catalog, and the cart still retained the original item. Increasing quantity to two produced the correct 17,800-paise total. One click on the clearly labelled local-test checkout created order #2; authenticated API history contained exactly the original API order and the new UI order, with two unique IDs. CSS classes replaced blocked inline styles without adding unsafe-inline to the security policy.

The longer ChatGPT turn ran 70 native calls including repairs and checks, then stopped on a misplaced tool prefix after prose. No call was emitted from that rejected reply. A new Gemini handoff stopped at unacknowledged context part 5/11 (the website echoed a request ID instead of the required acknowledgement); no local tool ran from that uncommitted transfer. These are retained failures, not successful runs. Native Compact recovery and a scoped return/handoff are tested next.

Windows environment issue observed during final checks: native pwsh rejected a command before execution because its dsh sandbox temp directory was missing. The operator recreated only the exact validated directory under the OS Temp root, without changing permission defaults. The native handler had already allowed one syntax-only escalation before the operator inspected its card; the operator did not grant it. Root cause of that external temp removal is not established. Native Compact initially followed the previous Gemini request route and failed its fragment acknowledgement; after a completed scoped ChatGPT return, Compact succeeded (nine history items, about 4,032 tokens). The Gemini retry then required four fragments rather than eleven.

## Final acceptance outcome

- Full source regression suite: **479 passed, zero failed/skipped**. git diff --check passed.
- Independent backend acceptance: **9/9 groups passed**. A separate read-only SQLite connection observed six products, exactly two committed synthetic orders (IDs 1 and 2), and hashed passwords.
- Gemini after native Compact: four context fragments acknowledged; exactly three native calls (pwsh APIs, browser snapshot, console) completed with three results and the full FRIDAY_GEMINI_HANDOFF_ACCEPTED report. Normal sandbox permissions worked after the temp directory restoration. Actual console result: zero errors and zero warnings.
- A normal desktop close/reopen preserved all **30 provider tab records**, exact pair URLs, native session ID, receipts and submission records byte for byte. Submission count stayed at **867**. The same right-side storefront reopened already signed in as the synthetic account; no restore click, login or action replay was needed.
- Switching back to the saved ChatGPT chat after that restart completed exactly one native snapshot and returned the full FRIDAY_CHATGPT_POSTRESTART_ACCEPTED report with the actual page title and signed-in label. No source write, form, checkout or process action was requested in that return test.
- Friday was left running with the store in the existing right Browser and ChatGPT selected. Screenshot evidence: ignored output/friday-workshop-postrestart.png.

This completes the scoped recovery/build acceptance pass, not a guarantee of perfect or unattended execution. Provider replies can still be malformed or semantically inaccurate: the initial ChatGPT return incorrectly attributed earlier API facts to Gemini, so only actual native receipts were counted. Large Gemini transfers can require native Compact. The cause of the missing upstream sandbox temp directory is not established; restoring it fixed the observed normal-permission checks, but this is not a permanent upstream fix. OS reboot, extended real network outages and all provider/account/site variations remain separate release gates. No installer or Git push was performed in this pass.
