# Friday provider acceptance audit — 14 November 2026

This is an audit of the local Friday desktop/browser connector, not a claim of production readiness. All 13 configured provider websites received an isolated native-tool test attempt. Only synthetic files and print-only commands were used. Saved authentication profiles were retained. ChatGPT was left blocked at the user's request; no verification bypass was attempted.

## Live results

| Provider | Observed result |
| --- | --- |
| DeepSeek | Verified native read, one receipt write, one PowerShell print and full final reply back in Friday. |
| Gemini | Verified the same native tool and full-reply sequence. Image testing remains pending onboarding and attachment adapter support. |
| Claude | Verified native read, one write and one print. The final continuation stopped on an editor mismatch. A separate report-only recovery returned the complete result with zero additional tools; this is recovered success, not an uninterrupted pass. |
| Z.ai | Verified native read, one write, one print and full reply after excluding website reasoning/control decorations from reply extraction. |
| ChatGPT | Website unusual-activity block. User explicitly requested leaving it blocked. No retry after that instruction. |
| Kimi | Free usage quota exhausted; website reports its reset date. No upgrade purchased. |
| Grok | Website requires age verification. Not completed by automation. |
| Mistral | Verified native read, one write, one print and full reply after repairing listener readiness, the ProseMirror composer and extraction of the actual response body. |
| Qwen | Submission could not be correlated with a unique website turn. No automatic resubmission. |
| MiniMax | Its official authentication destination was previously blocked by navigation policy; narrowly allowed for MiniMax. Subsequent submission/timeout failures remain. |
| Meta AI | Editor readiness/response timeout; no verified native tools. |
| Microsoft Copilot | Editor readiness/response timeout; no verified native tools. |
| Perplexity | Editor/send or submission-correlation failures; no verified native tools. |

## Fixes made

- Added bounded detection of a bare tool JSON reply. It asks for a protocol-correct replacement once; the bare JSON never executes. Ordinary JSON, examples, unknown tools and tool-free replies do not gain execution authority.
- Added scoped native text insertion for non-ChatGPT desktop editors. It validates the assigned job and isolated preload target, passes text literally, and restores the prior view's focus. The established ChatGPT insertion path is retained.
- Narrowed Claude extraction to the observed assistant markdown body and excluded controls/live announcements.
- Excluded observed Z.ai thinking-chain and control decorations while preserving prose and literal code.
- Added Mistral's observed ProseMirror composer and bounded markdown-body extraction.
- Allowed `account.minimax.io` only as MiniMax's authentication destination. This does not grant cookie access or inject connector scripts into the login host.
- Added bounded DOM-shape diagnostics. They contain selectors and character counts, not message text, input values, credentials or private URLs.
- Shared desktop script injection between preload and load-ready signals. There is at most one attempt per trusted document generation; old navigation completion cannot make a new page ready. This recovery does not submit a prompt or reload a page.
- Added editor mismatch character-count diagnostics without logging the prompt contents.

## Images and files

The current connector advertises attachment support only for ChatGPT. The other 12 adapters still reject images/files before website submission. The audit verifies this rejection is explicit and preserves the original source message; it does **not** prove those providers can receive or understand images through Friday.

Actual image/file round trips on every provider are unfinished. Each needs an explicit upload/completion/result adapter and live acceptance evidence. Website support for images alone is insufficient. ChatGPT's live image/file recheck was blocked by its website restriction. Gemini onboarding choices were left to the user.

## Validation and limits

- Full regression: **614 passed, 0 failed** (`output/friday-provider-audit-complete.log`).
- After final selector/diagnostic edits: **129 focused tests passed, 0 failed** (`output/friday-provider-final-focused.log`).
- Syntax and generated-provider-contract checks passed.
- After graceful desktop restart, all **67** previously checkpointed saved tab IDs remained; **72** tabs were then saved including audit tabs. This checks tab persistence, not the login state of every website.
- Verified fixture providers each recorded one successful native receipt write and one print command. No uncertain submission or completed fixture action was blindly replayed.
- Only read/write/print tools were exercised live. This does not establish that every Harness tool, website interaction, upload, download or permission combination works on all models.

Local machine-readable evidence is in `output/friday-provider-acceptance-final.json`, with original attempts, short-text isolation results and individual native AG-UI run records beside it. Those local files are not a substitute for the distinctions above.

## Remaining work

Resolve the remaining website-specific editor, response and turn-correlation contracts, then rerun fresh synthetic fixtures. Preserve existing chats whenever submission outcome is uncertain. Complete image/file adapters provider by provider, using visual-content questions that cannot be answered from filenames. Recheck authentication and quota gates only after the user resolves them. Keep experimental providers marked as such until they pass their own live tests.
