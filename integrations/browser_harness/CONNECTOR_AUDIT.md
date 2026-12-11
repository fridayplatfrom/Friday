# Friday connector audit — staged, 2026-11-13

This is an isolated source audit and hardening pass. No app restart, extension deployment, version increase, website submission or profile migration was performed. It is not a certification that every provider currently works in production.

## Findings and fixes

| Finding | Staged change | Evidence |
| --- | --- | --- |
| Ordered provider capture could accept an old identical user message after Send | Exclude preexisting user nodes; reject ambiguous independent matches; collapse nested selector matches | All 12 ordered providers reject the old-turn fixture after exactly one Send |
| Ordered reply ownership used DOM ordering without rejecting disconnected nodes | Shared `provider-turns.mjs` rejects disconnected nodes and replies beyond a later user turn | Unit regression covers ordering, nested selectors and ambiguity |
| Saved response URL was checked only in the ChatGPT recovery branch | Check saved chat identity for all providers before recovery | All 13 providers reject another chat without Send |
| A frozen listener could keep connection-status publication permanently busy | Bound individual tab lookup and listener-message waits | Frozen first page cannot prevent second page or later offline updates |
| Provider health always reported revision 1 | Read the declared provider revision | Source check and existing health tests; no successful task is inferred from readiness |
| Every provider's accepted-request activity named ChatGPT | Use the actual catalog name | Existing bridge suite remains passing |
| Generated provider lists could silently remain stale after a source marker changed | Validate the catalog and require exactly one replacement marker before writing | Tests reject duplicate hosts, missing capabilities, unsafe URLs and missing/duplicate build markers |
| Running status used upstream whale branding and “Deep diving” | Read-only status adapter decorates the existing native row with activity labels and icons | Native source inspected; status mapping, DOM preservation, cleanup and read-only requests tested |

ChatGPT's editor insertion, Send selection, image handling, completion detection and tool wire protocol were deliberately retained. The shared saved-chat check preserves its existing recovery restriction. The existing ChatGPT regression cases passed in the isolated suite.

## Architecture

Keep responsibilities in these existing layers rather than creating another agent runtime:

1. **Provider contract:** `extension/provider-catalog.js` defines identity, exact hosts, selectors, revisions and capabilities. `provider-contract.mjs` validates it before generation. A provider's website readiness is distinct from a completed connection test.
2. **Page interaction:** `extension/content.js` owns editor preparation, one Send, correlated response observation and artifact collection. The small `provider-turns.mjs` module owns shared ordered-turn rules and is embedded by the existing generator so standalone content loading still works.
3. **Transport and tab ownership:** `extension/background.js`, `tab-manager.js` and the desktop transport preserve request/session/provider ownership, two active slots and queued work. Reconnection observes the owned request; it does not authorize another Send.
4. **Durable delivery:** `bridge.mjs`, `journal.mjs`, `session-store.mjs` and artifact services retain receipts, complete replies and checkpoints. Acknowledged event retries are separate from website submission retries.
5. **Harness execution:** `index.mjs` and the native tool registry remain responsible for admitted tool calls, permissions, compacting, cancellation and tool results. Model output does not grant permissions.
6. **Presentation:** `activity.mjs`, AG-UI and `task-status-client.mjs` describe recorded activity. UI refresh is read-only. Status polling never starts a task or presses a website control.

The safety property is **no automatic replay of an uncertain action**, not a universal exactly-once guarantee across arbitrary websites. An external website can commit an action before a connection fails; uncertainty must remain visible until reconciled.

## Chat status behavior

The native running row remains in its original position. The presentation adapter hides its old decorative content while mounted, adds an accessible status label, and restores the original presentation on cleanup. It does not replace React-owned transcript nodes, timers, permissions or controls.

Supported labels include Working, Thinking (when explicitly reported), Searching requested, Reading requested, Writing requested, Browsing requested, Receiving reply, Creating image, Uploading, Waiting, Waiting for approval, Waiting for your answer, Connecting and Reconnecting. Completion and errors remain based on native task outcome; a pending tool never receives a success checkmark. Elapsed time is visual and does not repeatedly interrupt screen readers. The existing expandable activity section retains tools, results and screenshots.

Short narrative progress updates are a useful next presentation layer, but should come from observable events or a validated structured progress field. Do not mix arbitrary website commentary into the strict executable tool-request parser or expose raw internal prompts as progress.

## Audit coverage

Reviewed provider declaration/generation; editor and Send logic; response correlation/completion; tab binding and queue ownership; reconnect/cancel paths; loopback authentication and origin fences; session/journal persistence; tool parsing and recovery; upload/download ownership; desktop delegation; and native chat status presentation. Existing tests cover cross-session event rejection, two-slot scheduling, tool admission, duplicate receipts, interrupted transfers, context compaction, permission cards, persisted profiles and AG-UI replay.

Full isolated suite: **551 tests, 550 passed, 0 failed, 1 skipped**. The skipped case requires the separately materialized packaged Harness registry validator under `desktop/.packaging`; that payload was intentionally not copied into the isolated source tree. Test log: `output/audit-full-tests.log` in the original workspace. Generator synchronization and JavaScript syntax checks also passed.

## Remaining release gates

- The nine newly added website adapters are still experimental. Their synthetic DOM fixtures exercise the shared engine but do not independently validate real selectors, response grouping, completion controls, login routes or saved-chat paths.
- Run each provider against an authorized real account or guest session: one plain reply, one harmless native tool call and result, background streaming, same-chat refresh, interrupted delivery, cancellation, and return after a model switch. Log account/region/plan requirements separately from connector errors.
- Broad Copy selectors and response selectors need observed real-page fixtures. Some sites render several answer blocks or code-copy controls; selecting only the final block or treating an early code-copy button as completion is a release risk until verified per website.
- Non-ChatGPT providers still do not advertise native image/file transfer or two-way capture. Do not infer those capabilities from a logo or a successful text test.
- DOM contracts remain sensitive to website releases, localization and account variants. Ship reviewed contract updates with regression fixtures; do not let another model rewrite and activate connector code autonomously.
- Check the staged status row visually at normal and narrow widths after activation is authorized. Its native anchor was verified from the installed source, but the live application was intentionally left untouched.

## Review and eventual activation

The isolated workspace is under `output/friday-connector-audit/workspace`. `changes.json` records each proposed file's original and staged SHA-256. `changes.diff` is the review patch. Compare each original hash before copying any change into the live checkout; reconcile differences rather than overwriting concurrent work. Run the generated-output check and focused tests again if that reconciliation changes code. Activation and real-provider testing are separate later steps, as requested by the user.
