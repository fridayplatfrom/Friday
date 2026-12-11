export const STICKERS = Object.freeze(['✨', '📌', '💡', '⭐', '❤️', '✅', '🔥', '🎯', '👀', '⚠️']);
export const PASTELS = Object.freeze({
  Mint: '#83e6ba', Lavender: '#ad9cef', Rose: '#f092be', Sky: '#70cff1', Amber: '#ffcf70'
});
export const FONTS = Object.freeze({
  sans: 'Arial, sans-serif',
  serif: 'Georgia, serif',
  handwritten: '"Segoe Print", "Comic Sans MS", cursive',
  emoji: '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif'
});

export function arrowGeometry(shape) {
  const {x, y, x2, y2, bend = 0} = shape;
  const length = Math.hypot(x2 - x, y2 - y) || 1;
  const cx = (x + x2) / 2 - (y2 - y) / length * bend;
  const cy = (y + y2) / 2 + (x2 - x) / length * bend;
  const angle = Math.atan2(y2 - cy, x2 - cx);
  const tip = Math.min(length * .65, Math.max(12, (shape.strokeWidth || 3) * 4));
  const wing = offset => [x2 - tip * Math.cos(angle + offset), y2 - tip * Math.sin(angle + offset)];
  return {cx, cy, head: [wing(-.5), [x2, y2], wing(.5)]};
}

export function markerPoints({x, y, width, height}) {
  return [[x, y + height * .12], [x + width * .33, y + height * .02],
    [x + width * .7, y + height * .09], [x + width, y],
    [x + width * .985, y + height * .87], [x + width * .67, y + height],
    [x + width * .30, y + height * .92], [x + width * .005, y + height]];
}

export function dashPattern(style, width) {
  if (style === 'dashed') return [width * 2.5, width * 1.75];
  if (style === 'dotted') return [0, width * 2.3];
  return [];
}

export function sparklinePoints({x, y, width, height, values}) {
  const low = Math.min(...values), high = Math.max(...values);
  return values.map((value, index) => [
    x + width * index / (values.length - 1),
    y + height * (high === low ? .5 : 1 - (value - low) / (high - low))
  ]);
}
