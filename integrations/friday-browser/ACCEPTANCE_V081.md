# Friday Browser 0.8.1 — action settings and MCP

## Action prompts

Friday's **Ask before actions** setting is off by default, including for existing installations without an explicit preference. It applies to individual actions, form batches, screenshots, exports, adopting/closing tabs and MCP calls. Enable it in Controls to restore the previous review behavior. Switching it off releases a pending action review when its outcome is not already uncertain.

The setting is local and persistent. It does not grant Chrome permissions or remove task scope, protected provider tabs, sensitive-field restrictions, stale-target checks or receipt ownership. An uncertain action still cannot be blindly repeated. Preferences/questions genuinely needed to complete a task can still appear; those are not action approvals.

For fewer website-access prompts, **Controls → Allow all task websites** requests the extension's existing optional HTTP/HTTPS permissions once through Chrome. The user can revoke access in Chrome. Friday cannot suppress Chrome's own site/debugger/download permission controls, account verification or website prompts. No new manifest permissions are added by this release.

## Connected MCP tools

**Controls → Connected tools · MCP** opens the server manager. Supply a short server ID, name, Streamable HTTP endpoint and optional bearer token; Connect saves the endpoint and tests discovery. Test checks discovery without invoking a tool. Disconnect removes the endpoint, session and token.

Friday acts as an MCP **client**. It supports the 2025-06-18 protocol, initialize/initialized handshake, server session headers, paginated tools/list and tools/call over JSON or POST SSE responses. Requests omit cookies and referrers, refuse redirects, and use the exact permitted endpoint. HTTPS is required except localhost HTTP. Endpoints with embedded credentials, query strings or fragments are rejected.

The model discovers connected servers through `mcp_tools`, requests a server's exact tool schemas with `mcp_tools({serverId})`, and invokes tools through `mcp_call({serverId,tool,input})`. The calls use the existing task ledger, activity and model-result path. Approval-on mode reviews external calls. Approval-off mode executes calls requested for the task without an additional Friday approval.

Tokens and MCP session IDs live in Chrome's trusted extension session storage, outside public chat state and diagnostics. They survive service-worker suspension but are cleared on browser restart or extension reload/update; authenticated servers need their token entered again. Endpoints persist. This version does not implement OAuth login/refresh, stdio process launching, legacy SSE transport, MCP resources/prompts/subscriptions, sampling/elicitation, or an inbound MCP server exposing Chrome to other applications. A stdio-only server needs a separately configured HTTP bridge.

Server data and tool descriptions remain untrusted. No remote JavaScript is evaluated. Responses are capped at 1 MB and model-facing tool results at 32,000 characters with explicit truncation. Large directories fail explicitly. Binary MCP image/audio blocks are reported as unsupported rather than pretending they were uploaded or previewed. Use the existing screenshot/file workflows for media.

Each HTTP request has a 25-second deadline. Tool calls are never automatically retried after timeout, disconnect or expired session: the server may have already changed external data. The existing execution receipt is marked uncertain and retained. Stop prevents further model/tool work; it cannot undo an external operation already dispatched.

## Verification

Automated and Chromium evidence is recorded under `output/friday-mcp-tests.log` and `output/playwright/friday-browser/mcp/`. The Chrome test uses a real local MCP server and a synthetic chatbot, not an authenticated live provider. It checks server connection UI, JSON/SSE discovery, one external call, form fill/submission without approval cards, full reply return, preference persistence and refresh without resubmission. Existing approval-on browser workflows remain separately tested.

Final results:

- **158 extension tests passed, zero failed/skipped**. Includes default approval-off policy, opt-in review and stale approval races, persisted preferences, releasing an old undispatched review once, MCP JSON/SSE/session/permission behavior, response bounds and Stop before dispatch. [Log](../../output/friday-mcp-tests.log).
- **145 selected original connector regression tests passed, zero failed/skipped**. [Log](../../output/friday-mcp-shared-tests.log). Build retained 22 byte-identical shared source files.
- Real Chromium MCP acceptance passed with **one external call, one field write, one local test submission, zero approval cards and zero refresh resubmissions**. The full reply returned to Friday. [Result](../../output/playwright/friday-browser/mcp/result.json).
- Approval-on bulk forms, extraction/export/download/screenshot and premium chat-card browser workflows passed. The final MCP workflow was rerun after cancellation and old-review recovery changes.
- Version 0.8.1 ZIP was built twice with identical SHA-256 `f528ce89d3f519a13190da2f43bf308e0f058f1530bbe97da4cfa891f1ba5650`; its 75 entries include the new policy/client/manager modules. No user Chrome profile was loaded by these tests.

## Activation

Reload the existing Friday extension after current tasks settle; keep the same extension folder/profile. This release does not clear chat history, website cookies or downloaded files. Use the 0.8.1 ZIP for a separate source package; do not replace an existing loaded directory/profile with a differently identified extension if you want to retain its data.

Chrome session-storage behavior follows its [storage documentation](https://developer.chrome.com/docs/extensions/reference/api/storage).

Protocol references: [Streamable HTTP](https://modelcontextprotocol.io/specification/2025-06-18/basic/transports), [Tools](https://modelcontextprotocol.io/specification/2025-06-18/server/tools).
