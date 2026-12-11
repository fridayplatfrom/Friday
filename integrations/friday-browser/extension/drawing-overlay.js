(() => {
  // extension/drawing-phrases.mjs
  var normalize = (text) => text.replace(/\s+/g, " ").trim();
  var excluded = 'script,style,noscript,input,textarea,select,[hidden],[aria-hidden="true"],[contenteditable],[data-private],[data-friday-overlay]';
  function textRuns(root) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const runs = [];
    let run, node, scanned = 0, count = 0;
    while ((node = walker.nextNode()) && ++count <= 18e3) {
      const parent = node.parentElement;
      if (!parent || parent.closest(excluded) || !parent.getClientRects().length) continue;
      const style = getComputedStyle(parent);
      if (style.visibility !== "visible" || style.display === "none") continue;
      let block = parent;
      while (block !== root && block.parentElement && getComputedStyle(block).display.startsWith("inline")) block = block.parentElement;
      if (!run || run.block !== block) {
        run = { block, text: "", nodes: [] };
        runs.push(run);
      }
      const text = node.data;
      if ((scanned += text.length) > 2e5) break;
      run.nodes.push({ node, start: run.text.length });
      run.text += text;
    }
    return runs;
  }
  function* phraseMatches(runs, phrase) {
    const words = normalize(phrase).split(" ");
    const escape = (word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const pattern = new RegExp(words.map(escape).join("\\s+"), "gu");
    for (const run of runs) {
      for (const match of run.text.matchAll(pattern)) {
        const start = match.index, end = start + match[0].length;
        if (/[\p{L}\p{N}_]/u.test(match[0][0]) && /[\p{L}\p{N}_]/u.test(run.text[start - 1] || "") || /[\p{L}\p{N}_]/u.test(match[0].at(-1)) && /[\p{L}\p{N}_]/u.test(run.text[end] || "")) continue;
        const first = run.nodes.findLast((p) => p.start <= start);
        const last = run.nodes.findLast((p) => p.start < end);
        const range = document.createRange();
        range.setStart(first.node, start - first.start);
        range.setEnd(last.node, end - last.start);
        if (range.getClientRects().length) yield range;
      }
    }
  }
  function findPhraseRange(root, phrase, occurrence, runs = textRuns(root)) {
    let seen = 0, result;
    for (const range of phraseMatches(runs, phrase)) {
      if (++seen > 1 && !occurrence) throw Error("That phrase appears more than once. Specify a phrase occurrence or an element anchor.");
      if (seen !== (occurrence || 1)) continue;
      if (occurrence) return range;
      result = range;
    }
    if (!result) throw Error("Phrase not found in visible page text. Use an exact phrase from a fresh page read.");
    return result;
  }
  function selectedPhrase(expectedText, selection = window.getSelection()) {
    const text = normalize(expectedText);
    if (!text || text.length > 500) throw Error("Select up to 500 characters of page text.");
    if (selection?.rangeCount !== 1 || normalize(selection.toString()) !== text) {
      throw Error("The selection changed. Select the text and try again.");
    }
    const selected = selection.getRangeAt(0);
    let occurrence = 0;
    for (const range of phraseMatches(textRuns(document.body), text)) {
      if (++occurrence > 100) break;
      if (selected.compareBoundaryPoints(Range.START_TO_START, range) <= 0 && selected.compareBoundaryPoints(Range.END_TO_END, range) >= 0) {
        return { text, occurrence, range };
      }
    }
    throw Error("Select complete words within one visible paragraph or heading.");
  }
  function preparePhraseRanges(scene, resolve, skipMissing = false) {
    const cache = /* @__PURE__ */ new Map();
    return scene.map((shape) => {
      if (shape.type !== "phrase_highlight") return null;
      const root = shape.elementId ? resolve(shape.elementId) : document.body;
      if (!cache.has(root)) cache.set(root, textRuns(root));
      try {
        return findPhraseRange(root, shape.text, shape.occurrence, cache.get(root));
      } catch (error) {
        if (!skipMissing) throw error;
        return void 0;
      }
    });
  }
  function phraseRects(range, phrase) {
    if (!range.startContainer.isConnected || !range.endContainer.isConnected || normalize(range.toString()) !== normalize(phrase)) return [];
    const rects = [...range.getClientRects()].filter((rect) => rect.width > 0 && rect.height > 0);
    const spans = [];
    for (const { x, y, width, height } of rects.slice(0, 64)) {
      const span = spans.find((r) => Math.abs(r.y - y) < 2 && Math.abs(r.height - height) < 2 && r.x <= x + width + 1 && x <= r.x + r.width + 1);
      if (!span) {
        spans.push({ x, y, width, height });
        continue;
      }
      const left = Math.min(span.x, x);
      span.width = Math.max(span.x + span.width, x + width) - left;
      span.x = left;
    }
    return spans.slice(0, 32);
  }

  // extension/drawing-style.mjs
  var STICKERS = Object.freeze(["\u2728", "\u{1F4CC}", "\u{1F4A1}", "\u2B50", "\u2764\uFE0F", "\u2705", "\u{1F525}", "\u{1F3AF}", "\u{1F440}", "\u26A0\uFE0F"]);
  var PASTELS = Object.freeze({
    Mint: "#83e6ba",
    Lavender: "#ad9cef",
    Rose: "#f092be",
    Sky: "#70cff1",
    Amber: "#ffcf70"
  });
  var FONTS = Object.freeze({
    sans: "Arial, sans-serif",
    serif: "Georgia, serif",
    handwritten: '"Segoe Print", "Comic Sans MS", cursive',
    emoji: '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif'
  });
  function arrowGeometry(shape) {
    const { x, y, x2, y2, bend = 0 } = shape;
    const length = Math.hypot(x2 - x, y2 - y) || 1;
    const cx = (x + x2) / 2 - (y2 - y) / length * bend;
    const cy = (y + y2) / 2 + (x2 - x) / length * bend;
    const angle = Math.atan2(y2 - cy, x2 - cx);
    const tip = Math.min(length * 0.65, Math.max(12, (shape.strokeWidth || 3) * 4));
    const wing = (offset) => [x2 - tip * Math.cos(angle + offset), y2 - tip * Math.sin(angle + offset)];
    return { cx, cy, head: [wing(-0.5), [x2, y2], wing(0.5)] };
  }
  function markerPoints({ x, y, width, height }) {
    return [
      [x, y + height * 0.12],
      [x + width * 0.33, y + height * 0.02],
      [x + width * 0.7, y + height * 0.09],
      [x + width, y],
      [x + width * 0.985, y + height * 0.87],
      [x + width * 0.67, y + height],
      [x + width * 0.3, y + height * 0.92],
      [x + width * 5e-3, y + height]
    ];
  }
  function dashPattern(style, width) {
    if (style === "dashed") return [width * 2.5, width * 1.75];
    if (style === "dotted") return [0, width * 2.3];
    return [];
  }
  function sparklinePoints({ x, y, width, height, values }) {
    const low = Math.min(...values), high = Math.max(...values);
    return values.map((value, index) => [
      x + width * index / (values.length - 1),
      y + height * (high === low ? 0.5 : 1 - (value - low) / (high - low))
    ]);
  }

  // extension/drawing.mjs
  var num = { type: "number", minimum: 0, maximum: 16384 };
  var str = { type: "string" };
  var id = { type: "string", maxLength: 100 };
  var shapeSchema = { type: "object", additionalProperties: false, required: ["type", "x", "y"], properties: { type: { enum: ["rect", "highlight", "redact", "ellipse", "line", "arrow", "text", "path", "marker", "sticker", "phrase_highlight", "sparkline"] }, x: num, y: num, rotation: { type: "number", minimum: -180, maximum: 180 }, bend: { type: "number", minimum: -2048, maximum: 2048 }, dash: { enum: ["solid", "dashed", "dotted"] }, font: { enum: ["sans", "serif", "handwritten"] }, emoji: { enum: STICKERS }, values: { type: "array", minItems: 2, maxItems: 80, items: { type: "number", minimum: -1e12, maximum: 1e12 } }, occurrence: { type: "integer", minimum: 1, maximum: 100 }, width: num, height: num, x2: num, y2: num, text: { type: "string", maxLength: 500 }, color: str, fill: str, strokeWidth: { type: "number", minimum: 1, maximum: 32 }, fontSize: { type: "number", minimum: 8, maximum: 160 }, points: { type: "array", minItems: 2, maxItems: 500, items: { type: "array", minItems: 2, maxItems: 2, items: num } }, elementId: { type: "string", pattern: "^e[0-9]{1,8}$" } } };
  var shapes = { type: "array", maxItems: 100, items: shapeSchema };
  var size = { type: "integer", minimum: 16, maximum: 4096 };
  var tool = (description, properties, required) => ({ description, arguments: Object.fromEntries(required.map((k) => [k, k])), parameters: { type: "object", additionalProperties: false, properties, required } });
  var DRAWING_TOOLS = {
    annotate_screenshot: tool("Create a saved annotated COPY of an owned screenshot. Coordinates are source image pixels; inspect screenshot dimensions first. Supports marker highlights, stickers, curved or dashed arrows, handwritten or serif labels, and redaction. Original is unchanged. Not automatically shared with the model.", { captureId: id, title: str, shapes }, ["captureId", "title", "shapes"]),
    drawing_create: tool("Create vector artwork/diagrams from bounded shapes on a blank canvas. Pixel coordinates. Saves PNG preview and editable scene. No arbitrary SVG or image generation.", { title: str, width: size, height: size, background: str, shapes }, ["title", "width", "height", "background", "shapes"]),
    draw_on_page: tool("Replace Friday\u2019s visual drawing overlay on this task page. Use documentId from a fresh read. Coordinates are CSS pixels in document space (follow window scroll). Optional elementId attaches that shape to an observed element; x/y are offsets from its top-left. Use phrase_highlight with exact text and optional 1-based occurrence for wrapping phrase highlights. x/y are required but ignored for this shape. Marker, sticker, curved and dashed arrow styles also work. Sparkline draws a small chart from supplied real values. Hidden on URL changes; missing anchors are hidden.", { tabId: { type: "integer", minimum: 0 }, documentId: id, shapes }, ["tabId", "documentId", "shapes"]),
    clear_drawing: tool("Remove Friday\u2019s page drawing overlay. Does not undo website changes or remove saved artwork.", { tabId: { type: "integer", minimum: 0 } }, ["tabId"]),
    export_drawing: tool("Save this workspace\u2019s drawing to Space as PNG or self-contained SVG. Does not automatically start a browser download. SVG includes the screenshot when applicable.", { drawingId: id, format: { enum: ["png", "svg"] } }, ["drawingId", "format"])
  };
  function color(value, fallback = "#a9dec3") {
    if (value === void 0) return fallback;
    if (typeof value !== "string" || !(/^(#[a-f0-9]{3}|#[a-f0-9]{6}|#[a-f0-9]{8})$/i.test(value) || value === "none")) throw Error("Use a hex color or none.");
    return value;
  }
  function validateShapes(shapes2, { anchors = false } = {}) {
    if (!Array.isArray(shapes2) || shapes2.length > 100) throw Error("Draw at most 100 shapes.");
    let count = 0;
    for (const s of shapes2) {
      if (!s || typeof s !== "object" || Array.isArray(s) || Object.keys(s).some((k) => !Object.hasOwn(shapeSchema.properties, k)) || !shapeSchema.properties.type.enum.includes(s.type)) throw Error("Unsupported drawing shape.");
      for (const k of ["x", "y", "width", "height", "x2", "y2"]) if ((["x", "y"].includes(k) || s[k] !== void 0) && (!Number.isFinite(s[k]) || s[k] < 0 || s[k] > 16384)) throw Error("Drawing coordinates must be finite pixels between 0 and 16384.");
      if (["rect", "highlight", "redact", "ellipse", "marker", "sparkline"].includes(s.type) && (!s.width || !s.height)) throw Error("A shape needs a positive width and height.");
      if (["line", "arrow"].includes(s.type) && (s.x2 === void 0 || s.y2 === void 0)) throw Error("A line needs its endpoint.");
      if (["text", "phrase_highlight"].includes(s.type) && (typeof s.text !== "string" || !s.text.trim() || s.text.length > 500)) throw Error("Use 1\u2013500 characters of drawing text.");
      if (s.text !== void 0 && (typeof s.text !== "string" || s.text.length > 500 || /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(s.text))) throw Error("Invalid drawing text.");
      for (const [k, min, max] of [["strokeWidth", 1, 32], ["fontSize", 8, 160]]) if (s[k] !== void 0 && (!Number.isFinite(s[k]) || s[k] < min || s[k] > max)) throw Error("Invalid " + k + ".");
      if (s.type === "phrase_highlight" && !anchors) throw Error("Phrase highlights require a live browser page. Use a marker on a screenshot.");
      if (s.type === "sparkline" && (!Array.isArray(s.values) || s.values.length < 2 || s.values.length > 80 || s.values.some((value) => !Number.isFinite(value) || Math.abs(value) > 1e12))) throw Error("A sparkline needs 2\u201380 finite data values.");
      if (s.type === "sticker" && !STICKERS.includes(s.emoji)) throw Error("Choose a sticker from the offered set.");
      if (s.font !== void 0 && !["sans", "serif", "handwritten"].includes(s.font)) throw Error("Invalid drawing font.");
      if (s.dash !== void 0 && !["solid", "dashed", "dotted"].includes(s.dash)) throw Error("Invalid line style.");
      if (s.occurrence !== void 0 && (s.type !== "phrase_highlight" || !Number.isInteger(s.occurrence) || s.occurrence < 1 || s.occurrence > 100)) throw Error("Invalid phrase occurrence.");
      for (const [key, limit] of [["rotation", 180], ["bend", 2048]]) if (s[key] !== void 0 && (!Number.isFinite(s[key]) || Math.abs(s[key]) > limit)) throw Error("Invalid " + key + ".");
      color(s.color);
      color(s.fill, "none");
      if (s.elementId !== void 0 && (!anchors || typeof s.elementId !== "string" || !/^e\d{1,8}$/.test(s.elementId))) throw Error("Element anchors require a current page observation.");
      if (s.type === "path" || s.points !== void 0) {
        if (!Array.isArray(s.points) || s.points.length < 2 || s.points.length > 500 || s.points.some((p) => !Array.isArray(p) || p.length !== 2 || p.some((n) => !Number.isFinite(n) || n < 0 || n > 16384))) throw Error("Invalid freehand points.");
        count += s.points.length;
      }
    }
    if (count > 5e3) throw Error("Use at most 5000 freehand points.");
    return structuredClone(shapes2);
  }
  function shapeNodes(s) {
    const c = color(s.color), w = s.strokeWidth || 3, base = { stroke: c, "stroke-width": w, "stroke-linecap": "round", "stroke-linejoin": "round", fill: color(s.fill, "none") }, node = (tag, attrs, text) => ({ tag, attrs, text });
    if (["rect", "highlight", "redact"].includes(s.type)) return [node("rect", { ...base, x: s.x, y: s.y, width: s.width, height: s.height, ...s.type === "highlight" ? { fill: c, "fill-opacity": 0.28, stroke: "none" } : s.type === "redact" ? { fill: "#000000", stroke: "none" } : { rx: 6 } })];
    if (s.type === "ellipse") return [node("ellipse", { ...base, cx: s.x + s.width / 2, cy: s.y + s.height / 2, rx: s.width / 2, ry: s.height / 2 })];
    if (s.type === "marker") return [node("polygon", { points: markerPoints(s).map((p) => p.join(",")).join(" "), fill: c, "fill-opacity": 0.42 })];
    if (s.type === "text" || s.type === "sticker") {
      const sticker = s.type === "sticker";
      return [node("text", { x: s.x, y: s.y, fill: sticker ? "#ffffff" : c, "font-family": FONTS[sticker ? "emoji" : s.font || "sans"], "font-size": s.fontSize || (sticker ? 44 : 24), "font-weight": sticker ? 400 : 600, "dominant-baseline": "text-before-edge", ...s.rotation ? { transform: "rotate(" + s.rotation + " " + s.x + " " + s.y + ")" } : {} }, sticker ? s.emoji : s.text)];
    }
    if (s.type === "sparkline") return [node("polyline", { ...base, fill: "none", points: sparklinePoints(s).map((p) => p.join(",")).join(" ") })];
    if (s.type === "path") return [node("polyline", { ...base, points: s.points.map((p) => p.join(",")).join(" ") })];
    const lineStyle = { ...base, fill: "none" };
    const dash = dashPattern(s.dash, w);
    if (dash.length) lineStyle["stroke-dasharray"] = dash.join(" ");
    if (s.type === "line") return [node("line", { ...lineStyle, x1: s.x, y1: s.y, x2: s.x2, y2: s.y2 })];
    const { cx, cy, head } = arrowGeometry(s);
    return [
      node("path", { ...lineStyle, d: "M " + s.x + " " + s.y + " Q " + cx + " " + cy + " " + s.x2 + " " + s.y2 }),
      node("polyline", { ...base, fill: "none", points: head.map((p) => p.join(",")).join(" ") })
    ];
  }

  // extension/drawing-overlay.mjs
  if (!globalThis.FridayDrawingOverlay) {
    let clear = function() {
      host?.remove();
      host = root = null;
      scene = [];
      ranges = [];
      phraseKeys = [];
      resolver = null;
      observer?.disconnect();
      observer = null;
      clearInterval(timer);
      timer = null;
    }, render = function() {
      scheduled = false;
      if (!host) return;
      if (location.href !== url) {
        clear();
        return;
      }
      const display = hidden ? "none" : "block";
      if (host.style.display !== display) host.style.setProperty("display", display, "important");
      for (const [index, shape] of scene.entries()) {
        const group = root.children[index];
        if (ranges[index]) {
          const rects = phraseRects(ranges[index], shape.text);
          const geometry = rects.map((r) => [r.x, r.y + r.height * 0.1, r.width, r.height * 0.84]);
          const key = JSON.stringify(geometry);
          if (phraseKeys[index] !== key) {
            phraseKeys[index] = key;
            group.replaceChildren(...geometry.map(([x2, y2, width, height]) => {
              const rect = document.createElementNS(ns, "rect");
              for (const [k, v] of Object.entries({ x: x2, y: y2, width, height, rx: 3, fill: color(shape.color), "fill-opacity": 0.36 })) rect.setAttribute(k, String(v));
              return rect;
            }));
          }
          continue;
        }
        let x = -scrollX, y = -scrollY;
        if (shape.elementId) {
          const e = resolver(shape.elementId);
          if (!e?.isConnected || !e.getClientRects().length) {
            group.setAttribute("display", "none");
            continue;
          }
          const r = e.getBoundingClientRect();
          x = r.x;
          y = r.y;
        }
        group.removeAttribute("display");
        const transform = `translate(${x},${y})`;
        if (group.getAttribute("transform") !== transform) group.setAttribute("transform", transform);
      }
    }, schedule = function() {
      if (host && !scheduled) {
        scheduled = true;
        requestAnimationFrame(render);
      }
    };
    let host, root, scene = [], url = "", hidden = false, resolver, scheduled = false, observer, timer, ranges = [], phraseKeys = [];
    const ns = "http://www.w3.org/2000/svg";
    addEventListener("scroll", schedule, true);
    addEventListener("resize", schedule);
    addEventListener("popstate", schedule);
    addEventListener("hashchange", schedule);
    globalThis.FridayDrawingOverlay = {
      set(shapes2, resolve, preparedRanges) {
        validateShapes(shapes2, { anchors: true });
        for (const s of shapes2) if (s.elementId && !resolve(s.elementId)?.isConnected) throw Error("Drawing anchor expired. Read the page again.");
        const prepared = preparedRanges || preparePhraseRanges(shapes2, resolve);
        clear();
        url = location.href;
        scene = structuredClone(shapes2);
        resolver = resolve;
        ranges = prepared;
        host = document.createElement("div");
        host.id = "friday-drawing-overlay";
        host.setAttribute("aria-hidden", "true");
        host.style.cssText = "all:initial!important;position:fixed!important;inset:0!important;z-index:2147483500!important;pointer-events:none!important;overflow:hidden!important;";
        const shadow = host.attachShadow({ mode: "closed" });
        root = document.createElementNS(ns, "svg");
        root.setAttribute("width", "100%");
        root.setAttribute("height", "100%");
        root.style.cssText = "display:block;overflow:hidden;pointer-events:none";
        for (const shape of scene) {
          const group = document.createElementNS(ns, "g");
          for (const n of shape.type === "phrase_highlight" ? [] : shapeNodes(shape)) {
            const node = document.createElementNS(ns, n.tag);
            for (const [k, v] of Object.entries(n.attrs)) node.setAttribute(k, String(v));
            if (n.text !== void 0) node.textContent = n.text;
            group.append(node);
          }
          root.append(group);
        }
        shadow.append(root);
        document.documentElement.append(host);
        observer = new MutationObserver(schedule);
        observer.observe(document.body, { childList: true, subtree: true });
        timer = setInterval(schedule, 250);
        render();
        return { drawn: true, count: scene.length, visualOnly: true, coordinateSpace: "document-css-pixels", url: location.origin + location.pathname };
      },
      highlightSelection(expectedText, fill) {
        const { text, occurrence, range } = selectedPhrase(expectedText);
        const shape = { type: "phrase_highlight", x: 0, y: 0, text, occurrence, color: fill };
        validateShapes([shape], { anchors: true });
        if (!host?.isConnected || location.href !== url) {
          this.set([shape], () => null, [range]);
          return { count: 1 };
        }
        const previous = ranges.findIndex((r, index) => r && scene[index].text === text && r.startContainer.getRootNode() === range.startContainer.getRootNode() && r.compareBoundaryPoints(Range.START_TO_START, range) === 0 && r.compareBoundaryPoints(Range.END_TO_END, range) === 0);
        if (previous >= 0) {
          scene[previous].color = fill;
          phraseKeys[previous] = void 0;
        } else {
          if (scene.length >= 100) throw Error("This page has 100 marks. Save or hide the current overlay first.");
          scene.push(shape);
          ranges.push(range);
          root.append(document.createElementNS(ns, "g"));
        }
        render();
        return { count: scene.length };
      },
      snapshot(describe) {
        if (!host?.isConnected || location.href !== url || !scene.length) throw Error("There are no visible page annotations to save.");
        const entries = [];
        for (const shape of scene) {
          const { elementId, ...rest } = shape;
          const anchor = elementId ? describe(resolver(elementId)) : null;
          if (elementId && !anchor) continue;
          entries.push({ shape: structuredClone(rest), anchor });
        }
        return { entries, viewportWidth: innerWidth, skipped: scene.length - entries.length };
      },
      restore(snapshot, findAnchor) {
        const targets = /* @__PURE__ */ new Map(), candidate = [];
        for (const [index, { shape, anchor }] of snapshot.entries.entries()) {
          if (!anchor) {
            if (shape.type === "phrase_highlight" || snapshot.viewportWidth === innerWidth) candidate.push(shape);
            continue;
          }
          const target = findAnchor(anchor);
          if (!target) continue;
          const elementId = "e" + (index + 1);
          targets.set(elementId, target);
          candidate.push({ ...shape, elementId });
        }
        const resolve = (id2) => targets.get(id2);
        validateShapes(candidate, { anchors: true });
        const found = preparePhraseRanges(candidate, resolve, true);
        const shapes2 = candidate.filter((_, index) => found[index] !== void 0);
        const skipped = snapshot.entries.length - shapes2.length;
        if (!shapes2.length) return { restored: 0, skipped };
        this.set(shapes2, resolve, found.filter((range) => range !== void 0));
        return { restored: shapes2.length, skipped };
      },
      clear() {
        clear();
        return { cleared: true, visualOnly: true };
      },
      visibility(value) {
        hidden = value;
        render();
      },
      inspect() {
        return { count: scene.length, visible: !!host && !hidden, url };
      }
    };
  }
})();
