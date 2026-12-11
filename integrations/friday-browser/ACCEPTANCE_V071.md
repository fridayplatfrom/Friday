# Friday Browser 0.7.1 — chat cards

## Design and behavior

The existing side-panel chat retains Models, History, composer, permissions and browser controls. It now uses a charcoal/mint surface system, quieter borders, right-aligned user bubbles, a readable action trail and consistent media/file cards. The references informed spacing and hierarchy; this is an implementation in Friday's existing interface, not a separate demo page.

- **Uploaded images:** filename, known size, attachment label and thumbnail. Click to enlarge; Escape or Close dismisses the modal.
- **Screenshots:** appear where their tool result belongs in the conversation, with a preview and caption. The legacy screenshot event is deduplicated against its receipt. “Queued for model” is not relabeled as a confirmed upload.
- **Files:** existing exports/downloads show filename, type, known size, row count and real recorded download state. The arrow shows that existing item in Chrome Downloads after checking task/history ownership and the existing optional permission. File links render as compact file cards. Presentation does not add arbitrary filesystem access or new upload formats.
- **Products:** responsive cards from observed `extract_products` rows, with source domain, image when available, actual title/price/rating and a source link. Missing fields remain absent. Product links are not duplicated as ordinary link-preview cards in the same reply. Prompt guidance tells shopping tasks to collect observed products for cards rather than repeat them as a Markdown table.
- **Links:** shared URLs and answer links can show Open Graph/title/description/image metadata. Only HTTP(S) is accepted; unsafe/private-address/action/auth URLs are excluded from automatic metadata retrieval. Existing site permission is required, otherwise a user-controlled Load image preview button requests that exact origin. Metadata requests omit cookies, reject redirects, time out, cap HTML bytes and cache/deduplicate results. No source HTML is inserted into the UI. An inaccessible page or missing image falls back to a text link card.
- **Markdown:** links, images, tables, code, lists and emphasis remain supported. Raw HTML is text, executable links are rejected, and Markdown image URLs must pass the public-image URL policy.
- **Scrolling:** asynchronous image loads follow the chat only while the user was already following the bottom. Reading earlier messages does not force the user back down.

## Validation

- **136 standalone tests passed, zero failed/skipped** at the regression checkpoint, including preview URL/metadata safety, permission checks, request coalescing and existing connector/recovery tests. [Log](../../output/friday-chat-cards-tests.log).
- **Cards browser acceptance:** real Chromium with the real unpacked extension and an isolated temporary profile. Synthetic products/images and routed public-URL metadata, not real shopping claims. Checks uploaded image and screenshot cards, product/file/link rendering, actual browser metadata fetch binding, request deduplication, lightbox and Escape, XSS rejection, missing-image/no-price fallback and malformed file links. Layout checked at 340, 420 and 620 px with no horizontal overflow. [Result](../../output/playwright/friday-browser/chat-cards/result.json).
- Existing **control-browser-smoke**, **selection-browser-smoke** and **engine-browser-smoke** passed after the new renderer was connected. These cover extraction/export/screenshot/full reply, real screen-selection upload to a synthetic provider, Markdown, inline questions, saved history and refresh without resubmission. No authenticated provider task, purchase or publishing operation was performed in these tests.
- The browser test caught an unbound global fetch method that unit tests did not expose; default fetch now retains its global receiver. A modal-close assertion was also corrected to wait for the native close event.

Visual evidence:

- [Chat at 420 px](../../output/playwright/friday-browser/chat-cards/chat-420.png)
- [Product cards](../../output/playwright/friday-browser/chat-cards/product-cards.png)
- [Link and screenshot cards](../../output/playwright/friday-browser/chat-cards/media-and-files.png)
- [File card](../../output/playwright/friday-browser/chat-cards/file-card.png)

## Activation and limits

Reload the existing Friday Browser extension from its current source folder to activate 0.7.1. No manifest permissions were added. Keep that same extension/profile to preserve local chats and logins. Tests did not open, copy or clear the user's login profile.

Website metadata/images are not universally available: login walls, host permissions, blocked requests and missing metadata can prevent a cover image. A fallback remains usable and does not invent a replacement photo or price. This UI update does not complete the remaining browser-control audit items documented in 0.7.0.
