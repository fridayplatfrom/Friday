# Friday Browser 0.2 acceptance — 15 November 2026

This update improves the separate browser-only extension. It does not replace the desktop Harness engine or change its provider connector.

## Changes

- `TabDirectory` separates local inventory, ranking, deduplicated opening and Chrome-owned tab state. Current Chrome tab, last normal website and task target have distinct identities. A task can start with no pinned tabs. Relevant existing tabs across normal windows are offered first, and `find_tabs` pages through the rest.
- The tool registry includes discovery, adopting tabs, exact/domain-root reuse, page observations, field entry, checkbox/select, hover, native key input, back/forward/reload, frame discovery and optional download tracking. Static content scripts implement DOM operations; a separate fixed-command debugger adapter implements explicitly enabled native input.
- Actions get before-validation and after-observation. Input values remain excluded from reads; field match checks return only booleans. Stale references fail before action dispatch. Child-frame actions require permission for that frame origin.
- Routine task mode permits navigation and low-risk field preparation; related tab adoption can proceed without manual pinning. Unrelated adoption and sensitive/unclassified actions remain approval cards. Classification is heuristic, not a guarantee about site semantics.
- Started receipts precede execution. Completed receipts, saved replies and unsent continuations are distinct. Worker recovery never automatically repeats a started action. Existing model requests can be observed through the existing adapter's `harness-pulse` contract, including hidden-tab wait wakeups. Model URLs and exact local task URLs support identity reconciliation after tab restoration.
- Replies and tool results remain data. The registry permits one malformed-format correction and at most three rejected-preflight corrections; neither grants authority to unknown tools or executes a rejected request.

## Automated evidence

**29 unit/workflow checks passed.** They cover parsing, tab scope, URL redaction, ranking across windows, pending/exact tab reuse, simultaneous open deduplication, duplicate approval rejection, automatic safe fields vs approval-required elements, stale-element correction, native key/click dispatch, detach after transport failure, saved final reply recovery, unsent-continuation recovery, restored IDs and uncertain-action blocking. Results are recorded in `output/playwright/friday-browser/unit-tests-v020.log`.

The isolated Chromium smoke test uses a **synthetic model website** routed to the existing ChatGPT DOM adapter, and a disposable local form server. Both standard DOM mode and enabled debugger mode passed. It starts without manual tab selection, approves field entry and a submit once, checks the actual server count, checks the full final reply, rejects a stale document reference, and exercises a select, checkbox and child-frame read. Separate basic/advanced artifact directories prevent evidence from overlapping. Debugger-mode action results all completed; no action was automatically replayed.

Additional real Chromium checks passed:

- `native-key-result.json`: background native text insertion and Enter, exactly one synthetic server submission.
- `tab-browser-result.json`: discovery across separate windows, redacted discovery URLs, reusing an existing same-origin tab for a homepage request, and one actual tab for simultaneous identical opens.

Artifacts live under `output/playwright/friday-browser/`. Download event tracking is implemented but was not live-accepted in this run. Uploads and model image input are not implemented.

The smoke test does not use a real ChatGPT account. The user's verification block was left alone. Existing model/provider capabilities, quotas and website layout changes remain independent limitations. No permissions are changed in the user's Chrome profile by these tests. Chrome discloses debugger access at installation; native controls require an additional in-app opt-in. Download tracking still requests optional permission.

## Release boundaries

These tests are targeted acceptance evidence, not a claim that every website or provider is production-ready. Live provider acceptance for this new standalone loop remains necessary. Downloads are metadata tracking only; file uploads, credentials and browser/OS dialogs remain user operations. Native input is top-frame only. Automated restore does not authenticate a logged-out account and does not recreate missing/ambiguous task tabs. Screenshots are not model vision. Additional provider testing, network-loss soak tests and real website coverage are still required before a public production release.
