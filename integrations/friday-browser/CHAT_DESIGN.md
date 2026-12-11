# Friday chat cards

Visual thesis: a quiet charcoal conversation, generous rhythm and mint accents, with compact media and file surfaces grounded in actual browser results.

Content plan: user bubble and attachment → readable activity trail → observed product/file/screenshot card → assistant explanation. Keep Models, History, composer, approvals and browser behavior in the existing layout. Do not turn every paragraph into a card.

Interaction thesis: restrained message entrance, clear card hover affordance, keyboard-accessible image enlargement. Honor reduced motion, preserve manual scroll and keep previews from causing unwanted scrolling.

QA inventory:

- 340/420/620 px layouts without horizontal overflow; user bubbles, assistant prose, image/file/link/product cards and activity trail use consistent spacing.
- Screenshot and uploaded-image thumbnails open a modal and close with Escape; missing images remain usable; metadata and captions never execute HTML.
- File cards reflect actual download state; their action shows an existing download, never starts another one.
- Product cards use observed rows only; missing price/image remains missing and source links stay explicit.
- Link metadata requires existing site permission or an explicit Load image preview click. No cookies, auth URLs, private-address preview fetches or remote HTML rendering. Requests are cached/deduplicated and bounded.
- Full history/refresh, approvals, Markdown tables, screen selections and the existing connector tool loop continue working.
