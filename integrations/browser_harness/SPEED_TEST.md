# Browser latency changes — 13 November 2026

Activated in the running Friday backend. No extension update, new browser engine,
new permissions or model API key is required.

## Live ChatGPT test

Friday's native tools filled the local synthetic form, checked its test-data box,
submitted once and returned the verified result to the native conversation.
Fields were identical apart from the BEFORE/AFTER/WARM notes marker. No social
media post, upload or publishing schedule was performed.

| Run | End-to-end time | Native tool calls | Discovery calls | Outcome |
| --- | ---: | ---: | ---: | --- |
| Before activation | 235.574 s | 16 | 6 | Correct result; submission 1 |
| After activation/backend restart | 133.388 s | 5 | 0 | Correct result; submission 2 |
| Warm continuation | 100.486 s | 4 | 0 | Correct result; submission 3 |

The first updated case was 43.4% faster; the warm case was 57.3% faster than the
baseline. These are individual sequential observations, not a general speed
guarantee. The baseline created the local test tab; later runs reused it. The
first updated case also transferred three context fragments after the catalog
changed. Provider load, account behavior and local machine activity vary.

The fixture's actual counter ended at exactly three, with the WARM fields saved.
All three final replies returned to Friday with their matching result markers.
No unresolved native browser receipt remained after the updated case. The five
updated-case browser operations took approximately 2.15 seconds in total; website
round trips and context handling dominate the end-to-end duration.

Operator evidence in the local output directory:

- `friday-orbit-chatgpt-web-8c67d977-0aac-4e20-81be-43fe8ac6f992.json`
- `friday-orbit-chatgpt-web-ac8eb3e0-ca2e-45fd-866a-2a3356f20284.json`
- `friday-orbit-chatgpt-web-4f70a958-c455-4477-a18a-262ab964ab62.json`

## Changes

- Current scoped schemas are reused, with bounded complete schema hints in
  incremental messages. Discovery is only requested for missing definitions.
- Completed receipts awaiting their own acknowledgement no longer tell the model
  to add a tab-list poll. The native write barrier, uncertainty review, call IDs
  and result acknowledgement remain enforced.
- Small action-generated snapshots are returned inline from the workspace's
  private artifact directory. No extra browser command is issued. Outside-root,
  remote, oversized, missing and symlink-escaped files are not inlined.
- Context transfer commits identify their exact transfer explicitly, addressing
  the model's earlier incorrect request for another commit.
- Numeric timings separate transport stages and local browser setup, action and
  observation. No provider-internal inference time is claimed.

## Regression validation

`npm test`: **509 passed, 0 failed, 0 skipped**. Includes the actual bundled native
schema validator, scope/schema changes, snapshot path and size boundaries, real
bridge event timing, cancellation, uncertain outcomes and duplicate dispatch
protection, plus the existing provider/permission/attachment/streaming suites.

The live latency test used ChatGPT. Other providers received the common backend
changes and automated coverage, but were not live-benchmarked in this pass.

## Remaining draft-persistence limit

The existing Facebook login was still active after reconnecting, but its
unsubmitted composer text was not present when reopened. The known test text
remains in Friday's native chat/tool history and was restored through the native
browser tools, then verified as unpublished. These latency changes do not add
durable storage for third-party website drafts and must not be described as
proving that an unsaved composer survives reload or session reconstruction.
