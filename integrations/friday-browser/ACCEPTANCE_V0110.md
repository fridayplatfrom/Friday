# Friday Browser 0.11.0 — durable queue and workspace tools

This release expands the standalone Chrome extension. The existing browser-model connector files are still copied byte-for-byte from Harness/Friday at build time. Native API models and website models share the same validated execution loop, permissions, scope checks and receipt ledger.

## Where the features live

| Feature | Implementation and behavior |
| --- | --- |
| Queue | Send while a task is running to queue the next request. Each request freezes its model, conversation, workspace, context selection and attachments. Waiting requests can be reordered or removed. Stop pauses waiting work. |
| Recovery | Durable admission IDs and action receipts survive refresh/restart. A claimed but unconfirmed dispatch is held for review. Connection failures, paused work and uncertain actions block advancement. Known unsent requests resume only in their matching conversation/workspace. |
| Workflow builder | Tasks → Add step creates up to eight ordered steps, with a model per step and optional human review. Steps share committed conversation context. Cancelling a prerequisite cancels its dependent steps. They execute sequentially; existing bulk browser tools still process independent pages concurrently. |
| Reusable forms/tasks | Controls → Save task as workflow records intent and verified field labels/values, rather than stale selectors or blind click playback. Password/payment/OTP-like fields are excluded. Saved instructions can be edited in Tasks. |
| Checkpoints | Controls → Save checkpoint creates a named History entry after actions settle. Restoring it restores conversation/results; it does not undo website changes or replay actions. Earlier canonical tool-result cards are retained across follow-ups. |
| Computer files | Space → Connect computer folder stores a browser directory handle, scoped to the workspace. Browse subfolders, preview files, attach copies, refresh or unlink. Editing an original text file requires explicit write access and rejects changed originals. |
| Research | `save_source` records a fresh page observation. Research & shopping in Space shows saved sources. `library_read` provides bounded pages of saved observations; entries retain dates and provenance. |
| Shopping | `save_product` saves an actually extracted dataset row. The wishlist retains observed prices and previous changes. Old prices are labelled as observations; they are not advertised as current live prices. |
| Monitoring | `create_watch` creates a recurring read-only observation. Monitoring jobs refuse browser mutations in the executor. They run while Chrome is available in the selected workspace; account challenges remain user actions. |
| Tables/documents | `dataset_transform` projects, filters exact values and sorts into a new dataset. Source rows remain intact. Dataset reads paginate to a bounded response size; CSV/XLSX exports retain full saved data. `document_create` creates a Markdown file in Space, with optional verified saved-source citations. |
| Browser inspector | Controls → Live browser shows current task tabs/status and the last saved screenshot. It is not a continuous video feed. Existing screenshot cards, capture sharing and takeover controls remain. |
| Developer diagnostics | `browser_diagnostics` returns a bounded sample of errors recorded since observer installation and available resource timings. This does not retrieve complete past console/network history. |
| Model handoff | Controls → Hand off current task continues with committed messages/results. It refuses unsettled/uncertain actions. Workflow steps can use different providers as sequential specialists. |
| MCP/OAuth | Connected tools supports optional public-client authorization-code + PKCE sign-in. Configure the provider endpoints/client ID and register the displayed Chrome redirect URL. Tokens remain session-only. Expired authorization fails before tool dispatch where detectable; failed external mutations are not automatically retried. |
| Optional companion | A separate Node.js helper exposes a selected root through authenticated localhost MCP: folder listing, paged text reads, OS/memory information and optional hash-checked writes/literal edits. It has no shell executor or desktop mouse/keyboard automation. |

## Queue guarantees and boundaries

- At most one browser-agent task executes at a time. Queue admission is separate from tool dispatch; queuing does not interrupt the current request or claim success.
- Up to 50 pending requests, 50 recent terminal cards plus needed dependencies, and a durable admission-ID ledger. Completed card pruning does not forget admitted request identities. The ledger stops at 20,000 identities instead of silently evicting old IDs.
- Stable client request IDs also survive lost acknowledgments and a browser restart. Attachments remain saved and cannot be removed while referenced by waiting requests.
- A worker crash after claiming a request never causes blind redispatch. If a request has already been admitted, its saved task owns recovery. Otherwise it is held for review. Uncertain website or MCP actions are observed, not automatically replayed.
- Queue Stop/Resume and workflow review are scheduling controls. They do not change permission defaults or grant extra filesystem/website access.
- Workspaces organize history, files and tasks; they share the current Chrome profile's website cookies. They do not isolate different social-account logins into separate browser profiles.

## Computer-folder and companion boundaries

The browser-native folder picker needs a real user gesture and OS/Chrome permission. A saved handle can require Reconnect after restart or permission revocation. Linking a folder does not automatically upload its files. Attach copy uses the existing hashed model-upload path. Text editing is limited to 512 KB and compares the original content/size/modification time before saving.

The optional companion is not needed for the extension. It requires Node.js 20+ and an explicit `--root` argument, defaults to read-only and binds only to `127.0.0.1`. `--write` enables guarded writes. Pair its URL/private token in Connected tools. The token never belongs in a chatbot prompt. Writes use a durable operation ledger and a current-file hash; an interrupted write is not retried. See [companion instructions](companion/README.md).

OAuth uses Chrome's [Identity API](https://developer.chrome.com/docs/extensions/reference/api/identity) and [PKCE](https://www.rfc-editor.org/info/rfc7636). Public-client registration and service-specific requirements still apply. This is configurable OAuth, not automatic onboarding for every service or a way around Google sign-in restrictions.

## Validation

See the final verification log in `output/friday-011-unit.log` and the Chromium fixture reports under `output/playwright/friday-browser/`. Tests use actual extension workers, native file pickers, DOM tools and local HTTP/SSE/MCP endpoints, with synthetic chatbot pages. No real purchases, posts or paid-model requests are made.

Coverage includes queuing behind a running task, queued attachment delivery, both complete replies, lost-ack deduplication, terminal-card pruning, atomic workflow admission, review dependencies, cancellation, refresh/restart guards, read-only monitoring, actual saved-source/report tools, checkpoint restore, website-to-API handoff, directory-handle IndexedDB persistence, folder edit-conflict rejection, MCP root/auth guards, duplicate writes/edits across server restart and OAuth callback/PKCE validation.

Existing native-upload and API/browser-workflow regressions are rerun. The 22 shared connector source equality checks and pinned Harness API source receipt remain enabled.

**Not certified by these tests:** live signed-in provider accounts; the OS folder picker/write-permission dialog; real external OAuth client registration; public social publishing/checkout flows. The directory integration fixture uses Chrome's sandbox filesystem; it does not pretend a user selected an OS folder. Parallel model actors, automatic service-specific social dashboards and unrestricted computer control are not supplied by this browser build. Generic templates, sequential workflows and explicitly connected MCP tools cover the implemented routes.

## Updating

Final verification: **195 automated tests passed**. Chromium fixtures passed for queue/workflow review, native API, native uploads, browser workflows, MCP and bulk browser/model operations. The queue and API fixtures were rerun after the listener recovery fix. An empty Chrome health reply is now treated as missing liveness evidence; recovery probes are read-only, coalesced and generation guarded to avoid duplicate listeners or prompt submission.

Packages:

- `release/Friday-Browser-0.11.0.zip`: 101 files; SHA-256 `117ffaf99114ca293467cce035555f85130b97d66ae678fd919ee2aaf77c1eb5`.
- `release/Friday-Companion-0.11.0.zip`: optional helper source and instructions only; SHA-256 `88dba7c182d38f99157a6dc6ec959e26c3ea5c97da48c310f46257d86119b195`.
- Reproduce with `node build.mjs`, `node package.mjs` and, optionally, `node package-companion.mjs`. No browser profiles, runtime ledgers, login data or user uploads are included.

Replace files in the existing unpacked extension directory, then reload that same extension in Chrome. Loading a second copy from another directory can produce a different extension ID and separate local data. Optional identity permission is requested only when the user chooses OAuth. Website cookies, user-selected files and existing saved conversations are not deleted by this update.
