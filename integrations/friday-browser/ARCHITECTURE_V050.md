# Friday Browser 0.5.0 — original connector protocol, Chrome platform ports

The 0.3/0.4 releases reused website handling but retained a separate simplified prompt/parser/session loop. That was not equivalent to the working connector. Version 0.5 removes that parser from the execution path and reuses the original conversation modules below.

## Source and runtime mapping

`build.mjs` copies **20 original files byte-for-byte** and records their SHA-256 hashes in `extension/vendor/sources.json`. Tests compare the bytes against this repository's original connector. Seven `.browser.mjs` builds change platform imports only, checked separately against `browser-imports.json`.

| Original source | Runtime use |
| --- | --- |
| `protocol.mjs` | Original introduction and acknowledgement, full request envelopes, provider wire encoding, context transfer fragments/commit and `ReplyDecoder`. |
| `context.mjs` | Original schema/catalog identity, committed-message hashes, confirmed incremental context, Gemini budget and lossless large-context fallback. |
| `session-store.mjs` | Original pairing/URL promotion, introduction invalidation and session metadata methods. Instantiated with `directory=null`; Chrome storage persists its session map. Disk/media methods are not exposed as browser tools. |
| `handoff.mjs` | Original provider handoff, per-provider checkpoints and confirmed-context updates. Model management remains restricted while a turn is active. |
| `adapter-compatibility.mjs`, `browser-testing.mjs`, `file-workflow.mjs`, `providers.mjs` | Original request metadata and protocol dependencies. Browser system policy clarifies that `read(tabId)` grants no local-file capability. |
| Extension `provider-catalog.js`, `content.js`, `turns.js`, `tab-manager.js`, `provider-icons.js` | Original selectors, literal editor input, unique request correlation, same-reply observation/recovery, provider binding and logos. |
| `tool-discovery.mjs`, `activity.mjs`, `interactions.mjs`, `request-scheduler.mjs`, `provider-contract.mjs` | Original scoped discovery, activity/interaction facts, inference admission and catalog validation. |
| `onboarding-client.mjs` | Original Models renderer. |
| `direct-model-menu.mjs` | Exact compatibility reference retained; the compact Chrome picker uses an adapter rather than the desktop React slot registry. |

`conversation-engine.mjs` is the browser host around these originals, not another reply parser. It supplies actual Chrome JSON schemas, committed role-based messages and actual tool-result IDs. `context-platform.mjs` prepares true WebCrypto SHA-256 identities for the original synchronous context code. `no-filesystem.mjs` throws for unsupported disk APIs; it does not fake file operations. Generated browser variants retain algorithm bodies unchanged.

## Connection and execution lifecycle

1. Resolve the active conversation's original tab binding and saved provider URL.
2. For ChatGPT, require the original `HARNESS_READY` introduction acknowledgement once per valid conversation/version. A tool reply to the introduction cannot execute anything.
3. Use original `prepareContext`: full snapshot or a continuation after a confirmed checkpoint. Large contexts use ordered acknowledged fragments and an explicit commit. A known wrong identifier gets one non-executable correction. Missing acknowledgement stops delivery; no partial-context tools execute.
4. Apply the original provider-specific wire encoding. Large escaped Kimi payloads use the same acknowledged-transfer mechanism with a smaller part budget; original message content is retained.
5. Reserve/persist a unique delivery before Send. Recover the identified existing reply; never resend a prompt to resolve uncertain delivery.
6. Decode streaming/final replies with the original `ReplyDecoder`. Tool protocol text is withheld from ordinary chat streaming. Preserve full text within the original 500,000-character limit.
7. Validate every member of a batch before admitting any. Chrome actions execute serially under their existing scope, website access, risk checks and approval controls. Dependent same-tab operations and mixed question batches are rejected. Each call has its own receipt and correlated result message. Uncertain execution stops unstarted batch members.
8. Send the original structured conversation continuation with committed assistant calls and actual tool results. Only successfully decoded task delivery confirms a context checkpoint.
9. Owner-checked terminal receipts acknowledge duplicate completion/error events even after another request begins, without dispatching another tool. Store at most 128 such receipts.

The active execution ledger remains in `chrome.storage.local`; IndexedDB holds historical task snapshots. **New chat** creates a new conversation identity without erasing old pairs. Follow-ups reuse the current conversation. History is read-only until **Continue this chat** restores its context; restoration itself sends nothing and executes nothing. A new user prompt is required to continue work. Started/uncertain effects are never silently replayed. Website logins remain owned by the same Chrome profile.

## Validation and limits

The automated regression run passes **194 tests**, including original protocol, context-transfer, session-store, handoff, provider, activity, discovery and permission/recovery regressions. It checks browser/Node context output and checkpoint parity, failed introduction gating, full-batch validation, per-conversation isolation, correction limits and duplicate terminal acknowledgements.

Evidence under repository `output/playwright/friday-browser`:

- `protocol-regression-v050.log`: 194 passing tests.
- `protocol-v050/result.json`: actual Chrome with a synthetic provider, original introduction, real JSON schemas, independent batch, approved form fill/submit, full **39,115-character** reply, refreshes and saved-conversation restoration. Five model messages, one form submission, zero duplicate model tabs. The fixture verifies structured request/result payloads rather than just responding to arbitrary text.
- `engine-v050/result.json`: actual Chrome inline question → answer → full reply → IndexedDB history, three model requests including introduction and zero refresh resubmissions.
- `advanced-v050/advanced-result.json`: native fill/click plus reply, approval/completion refreshes, select/checkbox/frame checks and native Enter. The task submits once; a separate explicit keyboard check intentionally submits a second time. No page errors.

These use synthetic websites and disposable Chrome profiles. They do not prove real model reasoning, every live provider, or production readiness. Signed-in user accounts were not exercised and the blocked ChatGPT account was not retried.

This is still a browser-only extension. The original localhost bridge, Node/Electron execution, terminal/computer tools, server journal, local-file attachment transport and download-file import require a local host and cannot run unchanged inside MV3. They are not advertised as browser capabilities. Download metadata, user-visible screenshot cards, existing Chrome permissions and browser tools remain available. Two-way chat remains off. No new permissions, cookies/password access or model API keys were added.

Package: `release/Friday-Browser-0.5.0.zip`. Replace files in the **same loaded extension folder** and reload Friday Browser to activate it while retaining its extension identity and local state. This work does not update Friday Desktop or the separately installed original connector.
