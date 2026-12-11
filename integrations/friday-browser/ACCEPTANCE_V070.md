# Friday Browser 0.7.0 implementation and acceptance

This upgrades the standalone Chrome extension, not Friday Desktop or the original Harness runtime. Provider delivery, draft ownership, saved chat URLs, permission cards and no-replay recovery retain the existing shared connector implementation. Existing login profiles are not opened, copied or cleared by the build/tests.

## Implemented

- Visual page cursor with actual target coordinates, click pulse, reading/typing/scrolling status, short transitions, reduced-motion support, idle expiry and Stop cleanup. Its closed shadow overlay has no pointer events and is excluded from observations. Controls includes a persisted cursor toggle.
- DOM reads traverse open shadow roots, expose more ARIA roles, retain bounded output, support query/offset/limit and report text/control truncation and next offset. Read results include sanitized link destinations and distinguish routes with opaque keys.
- Scroll-container references support vertical/horizontal movement. Scrolling uses four short steps rather than a long animation or blind fixed sleep.
- `wait` supports contains/absent text conditions, frame ID and a bounded deadline. It returns matched/timedOut explicitly and does not repeat a previous action.
- Native clicks/text recheck document identity, element context, viewport hit target and focus after debugger attachment; keyboard/text insertion checks focus before each new input. Per-tab debugger operations reject contention before dispatch; cancellation still releases already-pressed keys.
- Element fingerprints include surrounding row/product context. DOM clicks also reject covered targets. Consequential keywords cover additional languages; unrecognized custom buttons no longer receive routine automatic click approval solely because an English denylist missed them. This remains defense in depth, not a universal semantic classifier.
- Navigation-target events can attach a child tab opened during an executing, owned click to that task. Late/ambiguous/manual popups still need discovery/adoption rather than guessed ownership.
- `extract_products` and `extract_table` save observed scalar rows to conversation-owned IndexedDB datasets. Product detection is heuristic; missing fields remain null. Extraction reports loaded-page partial coverage. Repeated page collection deduplicates products, and receipt IDs prevent double appends. Table row provenance distinguishes identical row values.
- `dataset_read` pages saved data. `export_dataset` writes CSV/XLSX after approval and optional Downloads permission. Formula-like CSV strings are escaped; workbook external strings are literal cells. Same-task exports of unchanged data/format return the existing export receipt instead of starting another download.
- ExcelJS 4.4.0 is statically bundled for service-worker compatibility, with its MIT license and a build-time SHA-256 check. No remote code/eval/model API is introduced.
- Download attribution requires a recent owned action and matching page referrer, allowing CDN URLs without claiming every same-domain download. Exports have explicit download IDs. Downloads without sufficient provenance are deliberately not assigned.
- Screenshot data lives in capture IndexedDB, avoiding repeated base64 images in the active chrome.storage ledger. Screenshot sharing with the model is an explicit approval choice and checked against provider image capability. It queues the capture through the original attachment transfer; a local capture receipt is not an upload receipt.
- Blocked/failed IndexedDB opens can retry; version changes close and clear cached handles. Browser startup recreates the receipt recovery alarm. Receipt observation state separates unavailable observations from successful dispatch.
- Page agents are versioned and dispose earlier listeners when replaced; a legacy injection marker does not suppress the new page agent.

## Validation

`node build.mjs` verifies the pinned workbook bundle and copies 22 original connector files without patching their algorithms. Shared-source tests verify those copies.

`node --test tests/*.test.mjs`: **132 passed, 0 failed, 0 skipped** at the main regression checkpoint. Includes existing recovery/draft/approval tests and new dataset isolation/idempotence, CSV injection escaping, XLSX round-trip, database reopen, native target/focus race and download attribution tests. See [test log](../../output/friday-browser-upgrade-tests.log).

`node tests/control-browser-smoke.mjs`: real installed Chromium with the real extension, isolated profile and controlled local website; no real account. Covers:

1. More than 100 controls and 11,000 characters with honest coverage, paged reads and targeted open-shadow field fill.
2. Horizontal nested scrolling and an overlay covering the native target.
3. Observed product/table extraction, missing price preservation and secret-query redaction.
4. Dataset persistence across separate storage instances and deduplication.
5. XLSX generation inside the actual service worker, browser download completion, reopening and checking workbook rows.
6. Cursor visibility, dismissal, click-through behavior and screenshot evidence.
7. A **synthetic ChatGPT page** using the actual connector protocol: introduction → extraction tool → approved XLSX export → approved screenshot → complete final reply. Five model requests including introduction, three tool receipts, one export download. Refresh does not send another request.

Artifacts: [result](../../output/playwright/friday-browser/control-upgrade/result.json), [cursor](../../output/playwright/friday-browser/control-upgrade/automation-cursor.png), [full reply and screenshot card](../../output/playwright/friday-browser/control-upgrade/full-tool-flow.png), [sample workbook](../../output/playwright/friday-browser/control-upgrade/Friday-fixture.xlsx).

`node tests/engine-browser-smoke.mjs` also passed: existing shared-engine inline questions, full reply, persistent history and refresh without resubmission.

Additional existing checks passed: **152 original connector tests** covering content submission, delivery lifecycle, protocol, tab management and transfer content; Models browser health/picker smoke; and selection browser smoke including an actual image upload to the synthetic provider. The latter protects the existing attachment route; it is not a new authenticated screenshot-sharing test.

## Remaining work and boundaries

This is a substantial browser-control upgrade, not completion of every item in the 44-point research list or a production certification. In particular:

- No automatic all-pages crawler: the model must inspect the next page/scroll and append using datasetId. Product markup outside the supported heuristics needs an adapter; canvas-only data is unavailable.
- No bulk Google Sheets range writing/read-back, generic uploaded/downloaded document parsing, arbitrary disk access, drag/drop/right-click/double-click or native child-frame input. File pickers remain user controlled.
- No JavaScript-dialog tool or continuous console/network trace backend. Existing DOM dialogs can be handled through their exposed controls.
- One standalone inference slot and 60 receipt task limit remain intentional. No new parallel-agent scheduler is introduced.
- Storage is bounded for datasets, but long-running chat quota, retention/deletion UX, adversarial prompt-injection fixtures and broader crash-injection/release matrices need further work.
- Screenshot sharing uses the existing attachment mechanism, but this release's new acceptance loop tests **user-only screenshots**. A fresh live authenticated provider image-sharing test is still required; do not infer it passed from local capture success.
- All-provider live acceptance and real Amazon-to-export testing remain outstanding. These tests did not use a real logged-in ChatGPT account or perform purchases/publishing.
- CAPTCHA, account usage limits, expired site logins, Chrome-restricted pages and sleeping/closed Chrome require truthful user handoff; they cannot be eliminated by a cursor or universal retry loop.
- The source folder remains untracked in this checkout unless deliberately added/backed up in a separate reviewed Git action. This task does not push private data or make a remote backup.

## Activation

Reload the existing Friday Browser extension from the same loaded folder to activate 0.7.0. No new permission is added to the manifest. CSV/XLSX export needs the existing optional Downloads permission, enabled from Controls. Save any human provider draft before refreshing that provider page if needed. This task does not force-reload a possibly active user session or clear saved logins.
