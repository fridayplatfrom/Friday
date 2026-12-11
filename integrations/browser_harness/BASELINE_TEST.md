# ChatGPT desktop baseline — 2026-11-13

Outcome: **assisted end-to-end result, not unattended first-attempt acceptance**.
The task was submitted in Friday Desktop using ChatGPT. The operator did not
write or repair the portfolio source directly. Other providers were not tested
as part of this baseline.

## Scenario and observed results

- Create a new fictional designer portfolio in `friday-baseline-portfolio-20261113`
  using the native workspace file tools. HTML, CSS and JavaScript were created.
- The attempted Python background server exited with code 1. Its detailed job
  output was unavailable after backend restart; the underlying Python failure
  was not conclusively diagnosed.
- Use Friday's existing static-file preview instead: the native browser tool
  converted the actual file URL to a private HTTP preview and displayed it in
  the existing right panel. The navigation receipt was acknowledged.
- Browser evaluation clicked the filters: All showed 3 cards; Product design,
  UX research and Branding each showed 1. All was restored afterward.
- Empty contact submission produced required-field errors and a correction
  message. One valid synthetic submission produced the explicitly local demo
  success message and reset the fields. No email was sent or stored.
- Browser console inspection reported zero errors and Electron development CSP
  warnings. This does not certify the application's security configuration.
- The final reply returned to Friday. It truthfully declined an additional
  filter-exclusivity check because it believed its tool schema was absent; the
  earlier category counts and form results were confirmed by native results.

## Targeted fixes made during the baseline

1. Invalidate the provider's delivery checkpoint when an auxiliary request is
   admitted, including failed compaction. The next task reasserts its catalog.
2. Reject malformed `browser_tabs` action values before dispatch or receipt
   creation. One historical receipt was individually reviewed against its saved
   argument-validation failure and confirmed not applied; no action was replayed.
3. Match multiword discovery queries against any requested term rather than
   searching for the entire phrase literally. This prevents valid multi-tool
   searches from returning an empty catalog.

445 automated tests passed after these changes. Existing uncertainty receipts,
permission controls and saved login/profile locations remain in place.

## Findings identified by the audit

- Full discovery results are oversized and pruned, causing repeated lookup and
  compaction. Prefer a compact directory and bounded exact-schema responses.
- Incremental task continuations still rely on the website remembering earlier
  schemas. Include a small current discovery schema in every task continuation
  so the model can always recover without asking the user to paste tools.
- Reconnection notices can generate a website reply just before a task starts.
  The connector currently fails before sending when that reply is still active;
  passive busy-state waiting needs verification and improvement.
- Preserve completed background-job diagnostics across backend restart.
- Verify static-preview restoration across restart separately. This baseline
  does not prove that an ephemeral preview URL survives a backend restart.
- Responsive/mobile layouts and filter-button exclusivity were not fully tested.

## Adapter correction pass — v0.10.5

Local validation: **456 tests passed, zero failures or skips**. This included the
actual bundled Harness schema validator, scoped discovery paging, tool-free
auxiliary turns, editor remounts, cancellation, uncertain submissions, artifact
transfer, native permissions, AG-UI replay and all provider-switch variations.

Implemented the oversized-discovery, missing-continuation bootstrap and status
interference fixes above. Exact schema queries are bounded/paged and checked
against the actual bundled Harness JSON Schema validator. Invalid schema forms
found by the first live attempt were corrected; the discovery tool was not
invented or granted outside the native registry.

Editor handling now passively waits for an unrelated generation and recovers
transient missing/remounted editors before the only Send click. Gemini uses the
existing acknowledged multipart context transfer below its observed editor
limit. Malformed-format and unknown-tool correction both include current scoped
discovery. Tool-code extraction supports code elements without pre wrappers and
layout whitespace while preserving literal code and rejecting extra prose/math.

The correction pass also found a diagnostic performance problem: AG-UI's idle
subscriber repeatedly scanned its entire disk journal. Live polling now uses
recent memory and monotonic cursors after archive replay; full diagnostic reads
yield to other work. Regression coverage exercises replay outside the memory
window and proves that subsequent idle polling does not reread the archive.

Live evidence in Friday Desktop: an intentionally unknown ChatGPT tool was
rejected, one native `friday_tools` exact-schema query completed, and its full
final reply returned to Friday. That reused long test chat echoed an older test
marker, so this is transport/recovery evidence rather than clean task acceptance.
The old Gemini test session stopped with Harness's native blocked outcome before
a new connector request; it does not verify the new editor budget live.

A fresh native ChatGPT browser-verification task was then submitted. The backend
exited during the run, and both loopback ports stopped listening. Its error log
only reported a Crashpad connection failure. C: had about 200 MB free. The cause
of this backend crash is not established, and the interrupted task was not
resubmitted. Clean ChatGPT/Gemini live acceptance remains pending adequate disk
headroom and a backend restart at that stage. No completed browser write was replayed.

Further diagnosis found Windows committed memory near its limit (about 20.5 GB
of 20.8 GB); a separate test process failed to commit V8 semi-space at a small
heap size. Desktop status publication was waking saved, unused provider tabs.
It now leaves dormant tabs unloaded until explicit focus or actual task/readiness
messages. Already-loaded active background tasks remain renderable. After the
desktop restart, the saved chats and logins remained available, with only the
needed providers loaded; total observed system commit fell to about 14.7 GB.
This is one-machine evidence, not a general memory benchmark or definitive
diagnosis of the earlier native crash.

### Final live checks after recovery

- ChatGPT: exact schema discovery, one native browser navigation to the existing
  portfolio file, and one native snapshot completed. The actual page rendered
  in Friday's right panel and its complete final reply confirmed the actual
  title, `Alex Morgan — Product Designer`. No project file was edited.
- Gemini: three context fragments were acknowledged, with the largest request
  24,623 characters. The original broad request returned a text answer without
  using tools, so that attempt was not counted as a tool test. Explicit followups
  then completed one discovery query and one real `working_directory {}` call,
  with their native results and full replies returned to Friday.
- Gemini unknown-tool recovery: the deliberately unavailable request was rejected
  without execution, one corrected native discovery call completed, and the
  exact new test marker and full final reply returned successfully.
- The native task IDs and result IDs confirmed one navigation, one snapshot and
  one directory read, not repeated actions. The earlier interrupted task was
  closed by Harness on restart; the resumed verification was an explicit new
  test request. Provider website sign-ins were retained across the desktop restart.
- Friday was left online with zero active or queued requests, the sidebar
  collapsed, and the actual portfolio visible in the existing right browser.

Other open gates remain: detailed background-job diagnostics after restart,
restoration of ephemeral static-preview addresses, and the remaining responsive
portfolio checks. Unattended website-building and extended restart/resource
stress tests are still required. These are not claimed fixed by this adapter pass.

The local screenshot and detailed runtime evidence stay under ignored `output/`;
no authentication links, cookies or provider conversation URLs are included here.

## Website-build and desktop restart pass

ChatGPT created a self-contained coffee-menu site and Gemini created a reading-list site in separate friday-restart-* test folders. Both used native tools and read back their files; embedded JavaScript parsed. Gemini repaired two failed PowerShell formatting attempts before completing. Browser functionality of these two new sites is not yet accepted.

Two normal desktop close/reopen cycles retained all 28 provider tab records and exact saved pair URLs. The first restart left durable submission count unchanged at 670. Fresh text-only connection checks in both existing chats returned their exact RESTART_READY markers with zero tool calls and no new sign-in. File hashes stayed unchanged. This proves the scoped desktop restart checks, not arbitrary shell exactly-once execution, OS reboot, backend crash or repeated backend restart behavior.

Prompt guidance now prefers native write/edit over shell-embedded source and requires inspection of partial effects before repairing compound command failures. All 18 protocol tests pass. This guidance loads on the next backend restart; that restart is not included in this pass.

## Blank tabs and automatic Browser restore

Removed both production example.com bootstrap substitutions. Tool-created blank targets now use an empty, script-free local document on the existing bridge; ordinary user-created Browser tabs remain on the native empty address screen. Saved native Browser checkpoints automatically invoke the original restore control once when ready, including English and Chinese UI, without selecting tabs or resending tool calls/forms. Provider tabs are excluded.

All 460 tests pass. Backend and desktop were restarted with this change. In a subsequent desktop close/reopen check, Wikipedia loaded automatically in the same native right-side tab without a Restore page click. All 28 provider records kept the same URLs and durable submission receipts were unchanged. Existing profiles were retained.

Known separate limitation: a saved local HTML preview that uses a temporary workspace-preview port fails if its preview server has stopped (observed after backend restart). Automatic restoration attempts its saved URL but does not restart that server or replay the original browser tool. Durable local preview identity/server recovery remains unfinished.
