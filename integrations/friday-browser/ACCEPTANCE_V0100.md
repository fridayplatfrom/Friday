# Friday Browser 0.10.0 — files, native API models and saved tasks

This release changes the standalone `integrations/friday-browser` Chrome extension. It does not install or replace Friday Desktop, copy login cookies, or patch the existing Harness connector. It is a development release, not a claim that every provider and website works perfectly.

## Implemented

- Composer attachments: choose files, drop files, or paste an image. Saving is chunked, SHA-256 checked and durable in IndexedDB. Sending waits until local saving finishes, then reads the latest authoritative attachment draft. Up to eight files per request, 32 MB per file. Library batches are bounded to 100 files / 128 MB.
- ChatGPT website uploads use the existing Harness `transfers.js` unchanged. Originals are transferred to the website file picker, checked against visible accepted-file chips, and awaited before Send. Local progress is **saving progress**, not a fabricated percentage for ChatGPT's processing. Site/account restrictions still apply. Other website adapters are not advertised as accepting arbitrary documents.
- Space: saved file library, search, file/folder upload, folders, move, attach, preview and download. Chat's existing download receipts link to Chrome Downloads. Deleting a library copy can make historical attachments unavailable; removing an in-use current attachment is blocked.
- API connections in Models: OpenAI-compatible Completions, OpenAI Responses and Anthropic Messages. Native streaming, usage, function schemas, tool calls and tool-result replay feed the **same** validated executor, receipt ledger, questions, action settings and recovery controls as website models. No second browser executor was introduced.
- API images use native image blocks when the model supports them. UTF-8 text/source attachments are literal untrusted input (256 KB per file). Native PDF input is available for Responses with document input enabled. Other binary formats such as DOCX/XLSX remain saved and require the ChatGPT website route; no false claim of universal API support is made. Attachment history is bounded to 32 MB per API inference.
- API keys are held in Chrome's extension-session storage, outside persistent profiles, public state, chat history, diagnostics and exported support reports. Chrome/extension restart requires re-entering keys. Website logins continue to belong to the existing Chrome profile. Test requests can be billed by the chosen API provider; there is no automatic paid connection test.
- API streams execute tools only after a complete validated terminal response. Incomplete/aborted replies execute no uncommitted tools. The SDK has automatic inference retries disabled. Explicit Continue starts a new inference using committed receipts; it is not an HTTP stream resume. Repeated historical native call IDs are rejected.
- Workspaces: saved workspace selection, scoped files/folders, separate saved conversation/model-tab bindings and composer drafts. Switching is blocked while a task is running. Returning restores the last saved task. Workspaces do **not** isolate Chrome cookies or create separate browser profiles.
- Tasks: editable prompt templates for research, shopping, forms, spreadsheets, testing, social drafts and monitoring. Save, edit, remove, run, or schedule a task. Minimum recurring interval is 15 minutes. Chrome must be running; only the selected workspace and model are eligible. Busy tasks defer; unavailable models/drafts produce a needs-attention run. Each scheduled occurrence is durably claimed before submission and is never automatically replayed after a crash or lost acknowledgment.

## Harness code reuse

The original 22 connector files are copied byte-for-byte by `build.mjs`; their hashes are tested. Generic API support is based on Harness `packages/llm/llm-pi-ai`, pinned at commit `39163dd30f703a79079e2d2446545cff3c453738`, and the exact `@earendil-works/pi-ai@1.3.0` SDK from its adapter. Harness `stream.ts` and `replay.ts` are compiled unchanged; `api-platform.mjs` provides the browser brand/error seam. This is not the entire Cordis/Harness host runtime.

Provenance: `extension/vendor/harness-api-sources.json`. Runtime notices: `extension/vendor/api-THIRD-PARTY-NOTICES.txt` and `harness-api-LICENSE.txt`. The build bundles dependencies; users do not install Node or npm packages. The API bundle is statically imported by the MV3 worker (Chrome disallows dynamic import there); Models configuration stays lightweight.

The upstream native Google adapter rejects a custom fetch transport, so it is deliberately absent from this release's API protocol selector. Gemini **website** support is unchanged. A provider's documented OpenAI-compatible endpoint can be configured as Completions; this is not a claim that every Gemini model supports that route.

## Validation and limits

Release validation: **179 / 179 unit and integration tests passed**. The original-source equality checks cover 22 shared connector files. Chromium API, native-attachment and existing browser-workflow fixtures passed. Package: 91 files, 688,352 bytes; SHA-256 `299e4adaf50615ff35d34f23067b3260e62254afacfc30a53684898e381b0c2c`.

The test fixtures use actual Chromium extension workers, DOM actions, native file pickers and local HTTP/SSE transports. Chatbot websites are synthetic. They do not certify signed-in ChatGPT, all live provider accounts, a real paid API account, live public posting or purchases. No real posts or purchases were made.

Fixture coverage includes native API read → fill once → fresh-state assertion → full reply; refresh without resubmission; interrupted API tools held without execution; a scheduled occurrence receiving two alarms but running once; file picker → original ChatGPT uploader with byte-for-byte PNG/TXT/PDF/DOCX delivery; Space and workspace restoration. Existing workflow regression covers cross-origin DOM frames, bulk extraction, verified form save, manual takeover and stale-action discard.

## Remaining roadmap — not presented as completed features

- Dedicated social-account dashboards, posting calendars, platform-specific publishing adapters and account analytics. Generic templates are available; provider accounts and exact publishing behavior still need live validation.
- Shopping alerts, saved wishlists and checkout-specific adapters; purchases need verified state, not blind retry.
- Visual workflow graphs, cross-workspace background workers, parallel specialist agents and a desktop companion with filesystem/OS tools.
- MCP OAuth, stdio/native messaging bridges, email/calendar service integrations and authenticated cloud sync.
- Canvas-only spreadsheet editing, merged-grid editing and native keyboard actions in child frames.
- Signed automatic extension updates, store distribution, persistent encrypted API-key storage and comprehensive accessibility/mobile acceptance.
- Fully automatic repair of arbitrary provider DOM changes. Existing diagnostics and conservative recovery remain; no connector can honestly guarantee it will never break.

These require additional implementation and validation. Buttons that pretend those services are connected have not been added.
