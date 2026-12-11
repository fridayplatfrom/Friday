# Friday Browser 0.6.4 recovery verification

## Scope and acceptance inventory

| Requirement | Check and evidence |
| --- | --- |
| Overlapping start/recovery | Per-task planning/recovery and per-step delivery share a tested single-flight guard; worker tests verify one preparation and delivery under concurrent recovery. |
| Lost/hung ACK | Both runtimes import the same `websiteDelivery`; loss/hang, rejection, terminal completion and pre-dispatch cancellation are tested. No resend to recover an ACK. |
| New/loading/closed tabs | Tests cover pending placeholder navigation, preservation of pinned chat URLs, stale tab IDs, closed-tab reopening, exact URL reuse and foreign destinations. |
| Own versus human drafts | Tests require matching hash, local ownership and an unsent page receipt before replacement; human edits, uncertain submissions and other chats are rejected. |
| Conversation ownership | Tests cover late failures after Stop, new-session isolation, restoration without replay, Stop during page preparation followed by a new task, and immutable stopped state. Connection paths capture session ownership. |
| Stop during native input | Debugger tests verify no input after a canceled attach and key release without typing the next character. Tab discovery cannot create a late tab after Stop. |
| Actual browser capabilities | `browser_capabilities` reports registered tools and runtime limits. Worker tests verify no input is performed by discovery. `close_tab` requires one approval and protects provider tabs. |
| Native controls/form actions | Real Chrome extension: read → approved fill → approved click → complete reply, with observed form state and one task submission. Both DOM and native modes pass. |
| Refresh | Real Chrome extension: approval card call/job identities survive panel refresh; final reply survives refresh; model request and submission counts remain unchanged. |
| Model selection | Real Chrome Models/picker test reuses saved tab, submits zero prompts and creates zero duplicate model tabs. |
| Spreadsheet input | Disposable canvas-sheet test verifies native typing/Enter, Unicode, editor changes, Escape and read-only rejection. Model-task commit count is one. No user Google Sheet is edited. |

## Results

- Combined regression: **352 passed; 0 failed, skipped or cancelled**.
- Real Chrome DOM-mode form round trip: passed; one task submission; no page errors.
- Real Chrome native-mode form round trip: passed; one task submission; no page errors. A later deliberate standalone Enter diagnostic accounts for the second total synthetic submission.
- Disposable spreadsheet round trip: passed; full model reply, approvals and refresh; one task commit. Extra direct diagnostic writes are separate from the model task.
- Models/picker: passed; readiness-only checks; no test prompt or duplicate tab.
- Final-source combined native browser run, including saved model selection: passed (`lifecycle-final-chrome.log`).
- Native-input transport, overlapping recovery, canceled preparation, human-draft protection, saved chat identity and original relay recovery are included in regression coverage.

Logs: `output/playwright/friday-browser/lifecycle-fixes-regression.log`, `lifecycle-basic-chrome.log`, `lifecycle-native-chrome.log`, `lifecycle-final-chrome.log`, `lifecycle-sheets-chrome.log`, `lifecycle-models-chrome.log`.

Real browser smoke fixtures use disposable profiles and simulated provider pages. They do not validate current live provider UI, persisted account authentication or every production website. The latest source must be loaded in the existing extension before live acceptance. No full Harness terminal/filesystem/desktop parity or production-ready claim is made.

An attempt to attach to the existing Chrome session did not establish a control session and was cancelled. No live provider acceptance or activation in the user's existing extension is claimed.
