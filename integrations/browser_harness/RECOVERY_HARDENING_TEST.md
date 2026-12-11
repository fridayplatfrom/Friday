# Friday recovery hardening — 2026-11-13

## Changes

- A misplaced tool marker after a streamed preamble receives one correction.
  The already-delivered prose is closed as its own native text block; none of
  the rejected tool body executes. The correction is a new, strictly validated
  reply with distinct block indexes. Cancellation, transport failure, media,
  stop sequences and a second invalid reply retain their existing stop rules.
- Context fragments now repeat the exact acknowledgement after the opaque JSON
  payload. Historical request IDs inside that payload are explicitly data.
  An echoed request ID or wrong acknowledgement ID receives one data-only
  correction of that fragment. A tool reply, repeated mismatch or interrupted
  correction prevents task commit. No transfer acknowledgement executes a tool.
- The inspected installed `dsh-sandbox-local` provider caches a private temp
  capability in `materializeAclGrant` and returned it without checking the path.
  Friday checks that boundary before dispatch. A missing path retires its native
  SID allocation and asks the same native provider for a fresh private directory
  and grant. Permission modes, workspace grants and runner enforcement remain
  native. Unknown grant shapes or replacement paths fail closed. There is no
  command replay or unconfined fallback.
- Private `sandbox-health.jsonl` records grant observation, native cleanup,
  disappearance and renewal. Watches are released on disposal. Native SID cleanup
  failure is detached once and blocks that session, avoiding double-dispose.

## Evidence

- Full regression suite: **486 passed; zero failed/skipped**.
- Live ChatGPT deliberately streamed a long preamble with a misplaced tool
  request. The journal recorded exactly one correction. Four distinct read-only
  native calls completed, including exactly one normal-permission PowerShell
  invocation, and the complete `FRIDAY_MALFORMED_AND_SANDBOX_ACCEPTED` reply
  returned. The rejected tool body was not executed.
- A synthetic 42,840-character human fixture plus saved native context required
  **15 Gemini context fragments**. All 15 acknowledged, with both boundary
  sentinels returned. No tool ran during transfer. The initial final response
  incorrectly claimed tool execution despite zero new calls; it was not counted
  as tool acceptance. A subsequent scoped request completed exactly two actual
  native calls and returned `FRIDAY_LARGE_GEMINI_TOOLS_VERIFIED`.
- Fault tests cover missing cached directories and fresh native grant identity,
  isolation from other sessions, foreign replacements, unsupported grant shape,
  native cleanup classification and SID cleanup failure. Live normal-permission
  execution is correlated with the actual observed native temp directory.
- Final live Gemini recovery completed ten native calls/results under normal
  permissions. A naturally occurring misplaced marker recovered with one
  correction; its original job-output request did not execute. The corrected
  job-output call ran once. Exactly one managed store startup completed, APIs
  returned six products, and the browser navigation/snapshot plus complete final
  reply returned to Friday. The actual TEMP path matched the guard's observation
  record. All three existing database orders were retained; the third order
  predates this pass's first native test, and no checkout was requested here.

## Attribution limit

The stale-cache failure mechanism is confirmed from installed source and the
observed runner error. The historical process that removed `dsh-R2EAKS` cannot
be identified from available evidence: file-deletion auditing is unavailable in
this session. Do not attribute it to Windows cleanup, antivirus or native teardown
without evidence. New diagnostics distinguish observed native cleanup from an
otherwise unexplained loss; they do not retroactively identify a process.

Private transport evidence and synthetic fixtures remain in ignored `output/`.
No authentication data is included in this report. This acceptance pass is not
a claim that website models cannot make reasoning or protocol mistakes.
