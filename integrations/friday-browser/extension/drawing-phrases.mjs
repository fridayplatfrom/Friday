const normalize = text => text.replace(/\s+/g, ' ').trim();
const excluded = 'script,style,noscript,input,textarea,select,[hidden],[aria-hidden="true"],[contenteditable],[data-private],[data-friday-overlay]';

function textRuns(root) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const runs = [];
  let run, node, scanned = 0, count = 0;
  while ((node = walker.nextNode()) && ++count <= 18000) {
    const parent = node.parentElement;
    if (!parent || parent.closest(excluded) || !parent.getClientRects().length) continue;
    const style = getComputedStyle(parent);
    if (style.visibility !== 'visible' || style.display === 'none') continue;
    let block = parent;
    while (block !== root && block.parentElement && getComputedStyle(block).display.startsWith('inline')) block = block.parentElement;
    if (!run || run.block !== block) {
      run = {block, text: '', nodes: []};
      runs.push(run);
    }
    const text = node.data;
    if ((scanned += text.length) > 200000) break;
    run.nodes.push({node, start: run.text.length});
    run.text += text;
  }
  return runs;
}

function* phraseMatches(runs, phrase) {
  const words = normalize(phrase).split(' ');
  const escape = word => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(words.map(escape).join('\\s+'), 'gu');
  for (const run of runs) {
    for (const match of run.text.matchAll(pattern)) {
      const start = match.index, end = start + match[0].length;
      if ((/[\p{L}\p{N}_]/u.test(match[0][0]) && /[\p{L}\p{N}_]/u.test(run.text[start - 1] || '')) ||
          (/[\p{L}\p{N}_]/u.test(match[0].at(-1)) && /[\p{L}\p{N}_]/u.test(run.text[end] || ''))) continue;
      const first = run.nodes.findLast(p => p.start <= start);
      const last = run.nodes.findLast(p => p.start < end);
      const range = document.createRange();
      range.setStart(first.node, start - first.start);
      range.setEnd(last.node, end - last.start);
      if (range.getClientRects().length) yield range;
    }
  }
}

export function findPhraseRange(root, phrase, occurrence, runs = textRuns(root)) {
  let seen = 0, result;
  for (const range of phraseMatches(runs, phrase)) {
    if (++seen > 1 && !occurrence) throw Error('That phrase appears more than once. Specify a phrase occurrence or an element anchor.');
    if (seen !== (occurrence || 1)) continue;
    if (occurrence) return range;
    result = range;
  }
  if (!result) throw Error('Phrase not found in visible page text. Use an exact phrase from a fresh page read.');
  return result;
}

export function selectedPhrase(expectedText, selection = window.getSelection()) {
  const text = normalize(expectedText);
  if (!text || text.length > 500) throw Error('Select up to 500 characters of page text.');
  if (selection?.rangeCount !== 1 || normalize(selection.toString()) !== text) {
    throw Error('The selection changed. Select the text and try again.');
  }
  const selected = selection.getRangeAt(0);
  let occurrence = 0;
  for (const range of phraseMatches(textRuns(document.body), text)) {
    if (++occurrence > 100) break;
    if (selected.compareBoundaryPoints(Range.START_TO_START, range) <= 0 &&
        selected.compareBoundaryPoints(Range.END_TO_END, range) >= 0) {
      return {text, occurrence, range};
    }
  }
  throw Error('Select complete words within one visible paragraph or heading.');
}

export function preparePhraseRanges(scene, resolve, skipMissing = false) {
  const cache = new Map();
  return scene.map(shape => {
    if (shape.type !== 'phrase_highlight') return null;
    const root = shape.elementId ? resolve(shape.elementId) : document.body;
    if (!cache.has(root)) cache.set(root, textRuns(root));
    try {
      return findPhraseRange(root, shape.text, shape.occurrence, cache.get(root));
    } catch (error) {
      if (!skipMissing) throw error;
      return undefined;
    }
  });
}

export function phraseRects(range, phrase) {
  if (!range.startContainer.isConnected || !range.endContainer.isConnected || normalize(range.toString()) !== normalize(phrase)) return [];
  const rects = [...range.getClientRects()].filter(rect => rect.width > 0 && rect.height > 0);
  const spans = [];
  for (const {x, y, width, height} of rects.slice(0, 64)) {
    const span = spans.find(r => Math.abs(r.y - y) < 2 && Math.abs(r.height - height) < 2 &&
      r.x <= x + width + 1 && x <= r.x + r.width + 1);
    if (!span) {
      spans.push({x, y, width, height});
      continue;
    }
    const left = Math.min(span.x, x);
    span.width = Math.max(span.x + span.width, x + width) - left;
    span.x = left;
  }
  return spans.slice(0, 32);
}
