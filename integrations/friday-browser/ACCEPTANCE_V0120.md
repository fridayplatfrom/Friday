# Friday Browser 0.12.0 — drawing tools

Implemented in the standalone Friday Browser extension. Friday Desktop and the original Harness connector sources are not replaced by this change.

## Use it

- **Controls → Drawings → New drawing** opens a blank drawing studio.
- **Draw** on a saved screenshot card opens its annotation editor. **Annotate** in that image's enlarged viewer opens the same editor.
- Choose Arrow, Rectangle, Ellipse, Highlight, Pen, Text or Redact. Enter label text before placing Text. Change color/stroke width, Undo/Redo or Clear, then **Save copy**.
- **Download PNG / SVG** saves an export to Space and downloads it. Saved scenes remain editable under Drawings. Existing captures and website contents stay intact.
- **Controls → Clear page drawing** removes the current task page's visual overlay. Existing Stop/Pause and permission controls remain in place.

The model discovers these schemas through the existing Harness-backed registry and `friday_tools`:

| Tool | Behavior |
| --- | --- |
| `drawing_create` | Creates bounded vector artwork/diagrams from rectangles, ellipses, arrows, lines, text and freehand point paths. Saves an editable scene and PNG chat preview. |
| `annotate_screenshot` | Creates a new annotated copy from an owned screenshot, using its actual image-pixel dimensions. |
| `draw_on_page` | Replaces a passive SVG overlay on a selected task page. Coordinates are document CSS pixels; optional observed element anchors follow window/nested scrolling and layout movement. |
| `clear_drawing` | Removes that overlay without editing the underlying website. |
| `export_drawing` | Saves a PNG or self-contained SVG in Space. Model calls do not silently start a download or upload the image to a provider. |

Examples: “Highlight the checkout button and add an arrow labelled Review total”; “Annotate this screenshot to show the layout problems”; “Draw an orbit diagram and save it as SVG.” The existing screenshot-sharing controls still decide whether a model receives image pixels. A model without vision should use observed element anchors rather than claim it inspected an unshared screenshot.

## Correctness and limits

- Website actions still use the existing executor, approvals, task-tab scope and receipt ledger. Drawings do not grant additional website, filesystem, download or account access. Provider chat tabs remain protected.
- Page overlays use a closed shadow root, ignore pointer events and never focus or alter a website field. Existing page input protection still applies while a task runs.
- Anchors retain the actual observed DOM element, so clearing transient action references during scrolling does not detach a valid highlight. Removed anchors are hidden. Page URL changes clear the overlay; old URL/document receipts cannot draw again until a fresh read.
- Screenshots record actual image dimensions plus viewport/scroll/device-pixel geometry. Capture checks for navigation/geometry changes and hides Friday's cursor and drawing overlay during capture, restoring them afterward.
- Source coordinates for annotations are image pixels, not CSS pixels. Page overlays use CSS pixels. `read` with `includeBounds: true` returns exact viewport CSS bounds for observed controls; it is opt-in so ordinary reads keep their existing size. Screenshot receipts expose the actual image-to-viewport scale, which need not equal `devicePixelRatio`. Overlays are transient visual guidance, not persisted edits to Canva, Slides, Sheets or another editor's document.
- The renderer accepts only bounded declarative shapes, hex colors and plain text. It does not accept arbitrary SVG, HTML, JavaScript, external images, remote fonts or executable paint URLs. SVG labels are escaped and page nodes use `createElementNS`/`textContent`.
- Redact is an opaque black cover. PNG exports contain the rendered copy. An SVG with any redaction embeds only the flattened annotated PNG, preventing removal of a vector cover to reveal the original pixels. The original image and editable scene remain saved privately in Friday; redaction does not erase originals, protect website DOM text or scrub metadata from unrelated files. Non-redacted SVGs retain vector shapes and embed their source screenshot when needed.
- Canvas artwork: 16–4096 pixels per side, at most 8 megapixels. Screenshot annotation: at most 8192 pixels per side / 16 megapixels, subject to existing 8 MB capture storage limits. At most 100 shapes, 500 points per stroke, 5000 points total and 500 characters per label. Drawing library holds up to 40 scenes per workspace and reports a limit instead of silently dropping older scenes.
- Stable operation identities coalesce concurrent local saves and reuse committed drawings after lost acknowledgements or worker recreation. Conflicting requests with the same identity are rejected. Export identity is deterministic per immutable drawing/format. No website action is repeated to create/export a drawing.
- This is vector/canvas drawing, not a new AI image-generation service. Fullscreen/restricted browser pages and editing a third-party document's native drawing surface are not universally supported. Page overlay rendering is checked periodically (250 ms) and on scroll/resize, rather than running a permanent animation loop.

## Validation — 20 November 2026

**200 automated tests passed**, including the existing shared-source equality, provider delivery, task queue, file/API/MCP and recovery checks. New tests cover shape/schema limits, SVG escaping and remote-asset rejection, workspace ownership, flattened-redaction exports, durable save deduplication and conflicting identities.

The real Chromium extension fixture uses a synthetic ChatGPT page and a local website. It verified eight native tool calls, full final reply returning to Friday, actual screenshot dimensions, element highlights following scrolling, a button clicked exactly once beneath the drawing, screenshot-overlay exclusion, freehand/vector artwork, redacted SVG export, card → editor opening, pointer drawing, Undo/Redo, saved copy, PNG/SVG downloads, retained editable scenes, refresh without resubmission, workspace isolation, user-controlled clearing and automatic clearing on SPA navigation. It was run at both 1× and 2× device-pixel ratios. Screenshots and machine-readable `result.json` reports are under `output/playwright/friday-browser/drawing/` and `drawing-2x/`.

Existing native API, queued attachments/workflows/recovery and PNG/TXT/PDF/DOCX upload Chromium fixtures were also rerun successfully. These are local browser tests, not certification of live signed-in provider accounts or every public website. No paid model requests, purchases or public posts were made.

## Activate

Extract `release/Friday-Browser-0.12.0.zip` into the existing unpacked extension directory and reload **that same extension** in Chrome. Refresh task pages to activate updated page scripts; save human drafts first. Alternatively, load this source tree's `extension` folder for a new development installation. Do not load a second copy expecting its separate extension ID to share history. No new Chrome permission is requested by this drawing update.

Build: `node build.mjs`. Unit tests: `npm test`. Drawing browser fixture: `node tests/drawing-browser-smoke.mjs`. Package: `node package.mjs`.

Package: **107 static files, 727,498 bytes**. SHA-256: `b84bcb09b33918649b345cafa026f2fb8bae3850b04231700118c029e1d301fd`. The ZIP contains extension code/assets only, with no browser profiles, login details, user images or runtime storage.
