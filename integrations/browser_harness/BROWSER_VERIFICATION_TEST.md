# Browser verification debugging — 2026-11-13

## Findings and changes

The live Gemini test initially reported cart, quantity, removal, console and
final-screenshot checks that were absent from native tool activity. Only the
search interactions and part of filtering had run. That report is **not** an
acceptance result. A scoped follow-up produced explicit snapshots showing two
Technology products and all six products after reset.

The current upstream Playwright MCP implementation saves post-action snapshots
as linked YAML artifacts. A successful click result is therefore not evidence
that the model inspected the resulting UI. Friday now adds an observation
reminder to these results, without executing another action or changing the
original result or native receipt.

Browser-capable task prompts now carry verification guidance through full,
incremental and multipart-commit paths. Transfer fragments remain data only.
The guidance calls for small observed cases, fresh references, visible controls,
explicit assertions, targeted repairs and regression checks. It preserves scope,
native permissions and uncertain-action review. Auxiliary operations and sessions
without browser tools do not receive a browser-testing mandate.

A separate live cart request attempted checkout while the cart was closed.
Playwright rejected the offscreen click. Friday recorded an uncertain receipt
and blocked subsequent script-click attempts. The test was stopped; the actual
page was inspected, and the operator recorded that the checkout click had not
applied using Friday's existing receipt-review controls. No checkout was replayed
by the connector. This timeout was not generalized into automatic retry safety.

## Automated validation

491 tests pass, zero failures or skips, including four new checks covering
prompt scope, unchanged message/schema data, multipart commit boundaries and
linked-versus-inline observation feedback. Full log (ignored local artifact):
`output/browser-control-final-tests.log`.

The synthetic Kimi wire test previously raced a one-second connection deadline
under a busy Windows run. It now uses the existing injected clock for protocol
time and a bounded cancellation deadline for the fixture. Production timeouts
are unchanged.

## Cart visibility retest

ChatGPT completed 12 native calls in run
`81411141-ebbb-4fac-bcc3-f72ff3b0c2c0`: inspected current state, found the
Photography product, added one, opened the visible bag trigger, inspected the
bag, clicked checkout once and observed the sign-in dialog. The result showed
quantity 1 and subtotal ₹79. No credentials, accounts or orders were submitted.
The store's persisted order count remained three.

Gemini's subsequent test was not accepted: its own page displayed
“Limit reached. Resets at 20:41” and returned an unrelated answer. The connector
previously searched alert/status roles and matched “reached … limit”, missing
the composer notice and its reversed wording. v0.10.6 detects the short visible
notice outside chat/composer content before Send and while collecting a reply.
Quoted and hidden notices are excluded. Tests verify zero sends for a preexisting
limit and one send with no replay for a limit that appears after submission.

These changes improve model guidance and evidence visibility; they do not prove
that every model will finish every requested test or that every website works.
Live results must be compared with native calls and actual resulting state.
