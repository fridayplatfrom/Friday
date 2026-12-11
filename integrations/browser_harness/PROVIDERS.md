# Friday browser providers — 0.11.0

Friday now includes 13 provider choices in the existing Models/setup page, model menu, desktop profiles and Chrome connector. New choices do not change an existing user's selected model, default model, setup completion, enabled-site choices or login storage. A website opens only when requested.

| Added provider | Website |
| --- | --- |
| Claude | https://claude.ai/new |
| Grok | https://grok.com/ |
| Qwen | https://chat.qwen.ai/ |
| Mistral | https://chat.mistral.ai/ |
| Z.ai | https://chat.z.ai/ |
| MiniMax | https://agent.minimax.io/ |
| Meta AI | https://www.meta.ai/ |
| Microsoft Copilot | https://copilot.com/ |
| Perplexity | https://www.perplexity.ai/ |

ChatGPT, DeepSeek, Gemini and Kimi remain available. The nine additions are experimental and marked `awaiting-live-test` in the provider catalog and public diagnostics. Their adapters support the common text/tool-request protocol; native attachments, image transfer and two-way capture are not advertised for these additions. A successful short connection test verifies a text reply only, not every tool or website capability. Providers can require sign-in, account eligibility or a subscription.

## Implementation and maintenance

`extension/provider-catalog.js` owns provider IDs, exact website hosts, selectors, authentication navigation hosts and capability limits. `assets/provider-marks.json` contains locally bundled SVG marks. Their sources and hashes are recorded in `assets/provider-logos/sources.json`; the vendored Lobe Icons package is MIT licensed, with attribution in `assets/provider-icons-LICENSE.txt`.

Run `node build-provider-content.mjs` after changing the catalog or logo map. It generates the content fallback, native model/setup choices, desktop preload hosts, Chrome content-script matches and popup logos. `node build-provider-content.mjs --check` detects unsynchronized generated output.

Each provider uses its own saved profile and per-conversation chat binding. Submission must be correlated to the actual user turn before reading an assistant reply. A missing editor or unconfirmed submission does not authorize resending a prompt. Adding platforms does not increase the existing concurrency limit or change Harness permission controls.

## Validation, 2026-11-13

- The complete automated suite ran 542 tests: 541 passed and one old four-provider expectation failed. After updating that expectation to use the catalog, all 12 tests in the affected recovery file passed.
- The focused provider, desktop, onboarding, content and bridge suite passed 122 tests.
- Tests cover exact origins, unsafe URL rejection, local logos, existing-user migration, submitted-turn correlation, cancellation, synthetic tool requests and complete replies, and saved provider context.
- Synthetic DOM and mock bridge tests are not evidence that each provider's current authenticated website works. The nine new providers still need individual live sign-in, streaming, tool-call, background, refresh and saved-chat tests.

## Activation

The running desktop was left undisturbed because a separate Friday task was active. Restart the backend and desktop normally after that task finishes to load these source changes. Do not force an update during generation or replay an interrupted task.

Chrome's separately installed extension also needs the updated extension files and may ask for access to the newly added websites. Preserve its local `config.json`, browser storage and profiles when updating; source files contain no login credentials. Chrome's approval of additional website access is separate from Friday's model connection test.
