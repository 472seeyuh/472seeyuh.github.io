// The pictures on the Mercedes-AMG GT3: Kessa, an original race driver made up for
// this site, with her own colors, lettering and number. Drawn as flat shapes.
//
// A picture is a list of layers from back to front on a square, u to the right
// and v up, both 0-100:
//   { c, poly }            a filled shape with straight sides
//   { c, blob }            the same, with its corners rounded into curves
//   { c, oval: [u, v, ru, rv, turn] }
//   { c, line, w }         a line w wide (curve: true to round it)

export const COLORS = {
  sea: [22, 186, 178], coral: [255, 104, 72], navy: [30, 40, 92], silver: [222, 230, 240],
  steel: [138, 156, 188], skin: [236, 178, 140], shade: [206, 138, 104], white: [255, 255, 255],
  ink: [16, 18, 34], amber: [255, 176, 32], red: [226, 40, 52],
};

export const KESSA = [
  // a short bob, longer on one side
  { c: 'steel', blob: [[50, 96], [68, 92], [80, 78], [83, 58], [81, 42], [74, 32], [62, 36], [36, 36], [24, 26], [17, 40], [17, 60], [21, 80], [33, 92]] },
  // race suit: navy, a coral collar zipped to the top
  { c: 'navy', blob: [[4, -6], [8, 12], [24, 20], [40, 25], [60, 25], [76, 20], [92, 12], [96, -6]] },
  { c: 'silver', poly: [[8, 0], [14, 15], [22, 18], [18, 0]] }, { c: 'silver', poly: [[92, 0], [86, 15], [78, 18], [82, 0]] },
  { c: 'shade', poly: [[42, 38], [58, 38], [59, 22], [41, 22]] },
  { c: 'coral', poly: [[36, 29], [50, 23], [64, 29], [66, 17], [50, 10], [34, 17]] },
  { c: 'silver', line: [[50, 23], [50, 0]], w: 1.8 },
  // face
  { c: 'skin', blob: [[28, 68], [29, 53], [35, 41], [44, 33], [50, 31], [56, 33], [65, 41], [71, 53], [72, 68], [62, 80], [38, 80]] },
  { c: 'shade', line: [[50.6, 48.4], [49.2, 46.2], [51, 45.8]], w: 1.1 },
  // a crooked, closed smile
  { c: 'ink', line: [[43.5, 39.6], [49, 38.4], [55, 39.4], [58.5, 42]], w: 1.5, curve: true },
  // narrow eyes: white, iris, pupil, highlight, a heavy upper lid
  ...[[39.5, 1], [61, -1]].flatMap(([u, s]) => [
    { c: 'white', oval: [u, 55.5, 6, 4.4, 0] },
    { c: 'amber', oval: [u, 55.8, 3.5, 4.3, 0] },
    { c: 'ink', oval: [u, 55.8, 1.5, 2.6, 0] },
    { c: 'white', oval: [u + 1.4, 57.4, 1.1, 1.1, 0] },
    { c: 'ink', line: [[u - 6.8 * s, 57.4 + (s > 0 ? 2.2 : 0)], [u, 60.6], [u + 6.6 * s, 57.2]], w: 2.2, curve: true },
    { c: 'steel', line: [[u - 6 * s, 66.4], [u + 1 * s, 66.8], [u + 5.4 * s, 64]], w: 1.7, curve: true },
  ]),
  // the fringe, swept across from one side
  { c: 'silver', blob: [[22, 56], [21, 78], [34, 92], [52, 96], [70, 90], [80, 74], [80, 50], [75, 42], [74, 60], [70, 73], [60, 68], [50, 70], [38, 78], [31, 70]] },
  { c: 'silver', blob: [[21, 70], [30, 66], [30, 46], [27, 28], [19, 36], [18, 54]] },
  ...[[[64, 91], [48, 84], [34, 74]], [[70, 87], [62, 78], [52, 71]], [[76, 78], [76, 62], [77, 48]], [[25, 68], [25, 50], [24, 36]]]
    .map((line) => ({ c: 'steel', line, w: 1.4, curve: true })),
  // team radio headset, its microphone in front of the cheek
  { c: 'coral', line: [[19, 60], [22, 82], [36, 96], [52, 99], [68, 95], [80, 82], [83, 60]], w: 4.2, curve: true },
  { c: 'navy', oval: [19, 54, 6.4, 9.6, 0] }, { c: 'coral', oval: [19, 54, 3.4, 5.6, 0] },
  { c: 'navy', oval: [83, 54, 5.4, 9.6, 0] }, { c: 'coral', oval: [83, 54, 2.8, 5.6, 0] },
  { c: 'navy', line: [[20, 46], [26, 38], [36, 36]], w: 2, curve: true }, { c: 'navy', oval: [37.5, 36.2, 3.4, 2.2, 0.1] },
];

// The door's number board: 47 over a coral strip.
export const BOARD = [
  { c: 'white', poly: [[0, 0], [100, 0], [100, 100], [0, 100]] },
  { c: 'coral', poly: [[0, 0], [100, 0], [100, 14], [0, 14]] },
  { c: 'navy', line: [[36, 26], [36, 88], [10, 46], [48, 46]], w: 11 },
  { c: 'navy', line: [[56, 84], [90, 84], [68, 26]], w: 11 },
];

// Her name across the front of the hood, in square, open letters.
const LETTERS = {
  K: [[[0, 94], [0, 6]], [[14, 94], [2, 50], [14, 6]]],
  E: [[[14, 94], [0, 94], [0, 6], [14, 6]], [[0, 50], [11, 50]]],
  S: [[[14, 94], [0, 94], [0, 50], [14, 50], [14, 6], [0, 6]]],
  A: [[[0, 6], [0, 94], [14, 94], [14, 6]], [[0, 42], [14, 42]]],
};
export const NAME = [...'KESSA'].flatMap((l, i) => LETTERS[l].map((line) => ({ c: 'white', line: line.map(([u, v]) => [4 + i * 20.5 + u * .72, v]), w: 4.6 })));

// ---------------------------------------------------------------- reading them
const crom = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
function curved(pts, closed, steps = 6) {
  const n = pts.length, at = (i) => (closed ? pts[(i + n) % n] : pts[Math.min(n - 1, Math.max(0, i))]), out = [];
  for (let i = 0; i < (closed ? n : n - 1); i++) for (let k = 0; k < steps; k++) {
    out.push([0, 1].map((c) => crom(at(i - 1)[c], at(i)[c], at(i + 1)[c], at(i + 2)[c], k / steps)));
  }
  if (!closed) out.push(pts[n - 1]);
  return out;
}
function within(poly, x, y) {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}
function nearLine(pts, x, y, r) {
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1], dx = pts[i][0] - ax, dy = pts[i][1] - ay;
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
    if ((x - ax - dx * t) ** 2 + (y - ay - dy * t) ** 2 < r * r) return true;
  }
  return false;
}
// the box a layer sits in, to skip it quickly
function box(l) {
  if (l.oval || l.ring) { const [u, v, a, b] = l.oval || l.ring, r = Math.max(a, b) + (l.w || 0); return [u - r, v - r, u + r, v + r]; }
  const pts = l.path = l.line ? (l.curve ? curved(l.line, false) : l.line) : l.blob ? curved(l.blob, true) : l.poly, r = (l.w || 0) / 2;
  const us = pts.map((p) => p[0]), vs = pts.map((p) => p[1]);
  return [Math.min(...us) - r, Math.min(...vs) - r, Math.max(...us) + r, Math.max(...vs) + r];
}
function covers(l, u, v) {
  const [u0, v0, u1, v1] = l.box ||= box(l);
  if (u < u0 || u > u1 || v < v0 || v > v1) return false;
  if (l.oval) {
    const [cu, cv, ru, rv, turn] = l.oval, c = Math.cos(turn), s = Math.sin(turn), a = u - cu, b = v - cv;
    return ((a * c + b * s) / ru) ** 2 + ((b * c - a * s) / rv) ** 2 < 1;
  }
  if (l.ring) {
    const [cu, cv, ru, rv] = l.ring, d = Math.hypot((u - cu) / ru, (v - cv) / rv);
    return Math.abs(d - 1) < l.w / 2 / Math.min(ru, rv);
  }
  if (l.line) return nearLine(l.path, u, v, l.w / 2);
  return within(l.path, u, v);
}
// the color showing at a point of a picture, or null where there's nothing
export function colorAt(layers, u, v) {
  for (let i = layers.length - 1; i >= 0; i--) if (covers(layers[i], u, v)) return layers[i].c;
  return null;
}
