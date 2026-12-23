// The buddies, drawn as pixel art.
//
// Each pet is a list of simple shapes (ellipses, polygons, thick lines) laid
// out on a 0–1 square. They're turned into pixels at the pet's resolution,
// which grows with rarity: 16×16 house pets up to 32×32 legends. Then every
// shape gets a darker lower edge and a lighter upper edge, and the whole pet
// a 1-pixel outline in a deep version of the color next to it, the way
// 16-bit sprites were shaded by hand.
//
// Each pet also has a tint: its main color, which it unlocks for the site
// (see js/tint.js).

export const RARITIES = [
  // res: pixels across; free / special: odds on a normal / special roll (%)
  { id: 'common', res: 16, free: 55, special: 20 },
  { id: 'uncommon', res: 20, free: 27, special: 30 },
  { id: 'rare', res: 24, free: 12, special: 30 },
  { id: 'epic', res: 28, free: 5, special: 15 },
  { id: 'legendary', res: 32, free: 1, special: 5 },
  // the secret buddies: never in the normal odds (see SECRET below)
  { id: 'secret', res: 36, free: 0, special: 0 },
  // one of a kind: also never in the normal odds (see YOU below)
  { id: 'unique', res: 40, free: 0, special: 0 },
];

// The rainbow buddies are secret: each one isn't in the collection, the tint
// menu or the roll reel until you have it. A special roll has a small chance
// of one (either is as likely), and so does a trip to deep sky (js/trips.js). A pity roll, of either
// kind, has a better one.
export const SECRET = { special: 0.005, pity: 0.05, deepSky: 0.025 };
// You: the rarest of all, and there's only one. Once you have it, it can't be
// rolled again or sold. Nothing on the site may hint at it before then: no
// cell, no count, no odds, not even after another secret is found.
export const YOU = { id: 'you', special: 0.001, pity: 0.01 };
// left out of everything until owned
export const isSecret = (p) => p.rarity === 'secret' || p.rarity === 'unique';

// ---- shapes (coordinates and sizes as fractions of the sprite)
const E = (cx, cy, rx, ry, c, flat) => ({ t: 'e', cx, cy, rx, ry, c, flat });
const P = (pts, c, flat) => ({ t: 'p', pts, c, flat });
const L = (x1, y1, x2, y2, w, c, flat) => ({ t: 'l', x1, y1, x2, y2, w, c, flat });
const R = (x, y, w, h, c, flat) => ({ t: 'r', x, y, w, h, c, flat });
const EYE = (x, y) => ({ t: 'eye', x, y });
const FLAT = true;
// a shape and its mirror image (for left/right pairs: ears, eyes, feet)
const M = (s) => [s, mirror(s)];
function mirror(s) {
  switch (s.t) {
    case 'e': return { ...s, cx: 1 - s.cx };
    case 'p': return { ...s, pts: s.pts.map(([x, y]) => [1 - x, y]) };
    case 'l': return { ...s, x1: 1 - s.x1, x2: 1 - s.x2 };
    case 'r': return { ...s, x: 1 - s.x - s.w };
    default: return { ...s, x: 1 - s.x };
  }
}

const K = '#17171c', W = '#ffffff', PINK = '#ff9db4';

export const PETS = [
  // ================= common: house pets, 16×16
  {
    id: 'tabby', name: 'Tabby', rarity: 'common', tint: '#f0a040',
    shapes: [
      L(0.76, 0.86, 0.94, 0.6, 0.08, '#f0a040'),
      M(P([[0.12, 0.1], [0.18, 0.44], [0.42, 0.3]], '#f0a040')),
      E(0.5, 0.78, 0.3, 0.19, '#f0a040'),
      E(0.5, 0.46, 0.36, 0.26, '#f0a040'),
      M(P([[0.17, 0.2], [0.21, 0.38], [0.33, 0.31]], '#ffb3a8', FLAT)),
      R(0.44, 0.2, 0.12, 0.08, '#c97a22', FLAT),
      E(0.5, 0.82, 0.15, 0.12, '#ffe2b8'),
      E(0.5, 0.58, 0.13, 0.07, '#ffe2b8', FLAT),
      M(EYE(0.35, 0.45)),
      R(0.44, 0.52, 0.12, 0.05, PINK, FLAT),
    ],
  },
  {
    id: 'pup', name: 'Pup', rarity: 'common', tint: '#b07a44',
    shapes: [
      L(0.78, 0.84, 0.92, 0.62, 0.08, '#b07a44'),
      E(0.5, 0.78, 0.29, 0.19, '#b07a44'),
      E(0.5, 0.45, 0.33, 0.27, '#b07a44'),
      M(E(0.17, 0.5, 0.1, 0.2, '#6a4322')),
      E(0.5, 0.6, 0.16, 0.11, '#e8bc86'),
      E(0.5, 0.82, 0.14, 0.11, '#e8bc86'),
      R(0.43, 0.52, 0.14, 0.06, K, FLAT),
      M(EYE(0.37, 0.42)),
    ],
  },
  {
    id: 'nib', name: 'Nib', rarity: 'common', tint: '#e8b45a',
    shapes: [
      M(E(0.24, 0.3, 0.09, 0.09, '#e8b45a')),
      M(E(0.24, 0.3, 0.045, 0.045, PINK, FLAT)),
      E(0.5, 0.64, 0.41, 0.32, '#e8b45a'),
      E(0.5, 0.75, 0.26, 0.18, '#fff0d4'),
      M(E(0.28, 0.62, 0.11, 0.08, '#fff0d4')),
      M(EYE(0.36, 0.5)),
      R(0.44, 0.58, 0.12, 0.05, PINK, FLAT),
      M(E(0.36, 0.94, 0.07, 0.04, PINK, FLAT)),
    ],
  },
  {
    id: 'bubbles', name: 'Bubbles', rarity: 'common', tint: '#ff7a3a',
    shapes: [
      P([[0.06, 0.28], [0.32, 0.5], [0.06, 0.74]], '#ffb070'),
      P([[0.38, 0.32], [0.52, 0.14], [0.64, 0.32]], '#ffb070'),
      P([[0.44, 0.66], [0.52, 0.82], [0.6, 0.66]], '#ffb070'),
      E(0.54, 0.5, 0.32, 0.22, '#ff7a3a'),
      R(0.64, 0.4, 0.03, 0.2, '#d0501a', FLAT),
      EYE(0.74, 0.45),
      E(0.9, 0.2, 0.05, 0.05, '#bfe6ff', FLAT),
      E(0.84, 0.08, 0.035, 0.035, '#bfe6ff', FLAT),
    ],
  },
  {
    id: 'bun', name: 'Bun', rarity: 'common', tint: '#ff9ec0',
    shapes: [
      M(E(0.36, 0.22, 0.08, 0.2, '#f4f4f4')),
      M(E(0.36, 0.24, 0.035, 0.13, PINK, FLAT)),
      E(0.8, 0.84, 0.07, 0.07, '#f4f4f4'),
      E(0.5, 0.78, 0.29, 0.19, '#f4f4f4'),
      E(0.5, 0.52, 0.3, 0.22, '#f4f4f4'),
      M(EYE(0.38, 0.5)),
      R(0.45, 0.58, 0.1, 0.05, PINK, FLAT),
    ],
  },
  {
    id: 'kiwi', name: 'Kiwi', rarity: 'common', tint: '#7ed957',
    shapes: [
      L(0.14, 0.92, 0.86, 0.92, 0.05, '#8a5a34'),
      L(0.46, 0.76, 0.66, 0.98, 0.08, '#3a8fd0'),
      E(0.48, 0.58, 0.23, 0.28, '#7ed957'),
      E(0.38, 0.6, 0.13, 0.19, '#4aa83a'),
      E(0.52, 0.3, 0.2, 0.18, '#ffe066'),
      P([[0.66, 0.28], [0.8, 0.36], [0.66, 0.42]], '#f0a860', FLAT),
      EYE(0.6, 0.28),
      R(0.4, 0.84, 0.05, 0.06, PINK, FLAT),
      R(0.54, 0.84, 0.05, 0.06, PINK, FLAT),
    ],
  },
  {
    id: 'peep', name: 'Peep', rarity: 'common', tint: '#ffe45c',
    shapes: [
      M(R(0.34, 0.9, 0.12, 0.06, '#ff9a1f', FLAT)),
      P([[0.42, 0.24], [0.46, 0.04], [0.6, 0.24]], '#ffe45c'),
      E(0.5, 0.56, 0.36, 0.36, '#ffe45c'),
      M(E(0.13, 0.62, 0.08, 0.15, '#f2c230')),
      E(0.5, 0.78, 0.2, 0.13, '#fff8cc'),
      M(EYE(0.34, 0.47)),
      P([[0.4, 0.52], [0.6, 0.52], [0.5, 0.68]], '#ff9a1f', FLAT),
    ],
  },

  // ================= uncommon: less usual pets, 20×20
  {
    id: 'hopper', name: 'Hopper', rarity: 'uncommon', tint: '#5cc15c',
    shapes: [
      M(E(0.2, 0.92, 0.13, 0.05, '#5cc15c')),
      E(0.5, 0.76, 0.37, 0.2, '#5cc15c'),
      M(E(0.3, 0.27, 0.13, 0.13, '#5cc15c')),
      E(0.5, 0.52, 0.41, 0.25, '#5cc15c'),
      E(0.5, 0.78, 0.24, 0.14, '#eef2a0'),
      M(E(0.3, 0.26, 0.08, 0.08, W, FLAT)),
      M(EYE(0.31, 0.27)),
      L(0.33, 0.6, 0.67, 0.6, 0.025, '#2f7a2f', FLAT),
      M(E(0.24, 0.6, 0.05, 0.03, '#ff9ab0', FLAT)),
    ],
  },
  {
    id: 'mossback', name: 'Mossback', rarity: 'uncommon', tint: '#4e9a52',
    shapes: [
      E(0.25, 0.86, 0.07, 0.08, '#9ad66a'),
      E(0.66, 0.86, 0.07, 0.08, '#9ad66a'),
      E(0.84, 0.6, 0.12, 0.11, '#9ad66a'),
      E(0.5, 0.78, 0.38, 0.1, '#9ad66a'),
      E(0.46, 0.62, 0.33, 0.27, '#4e9a52'),
      R(0.1, 0.74, 0.74, 0.04, '#3a7a3e', FLAT),
      E(0.34, 0.54, 0.07, 0.05, '#2f6b33', FLAT),
      E(0.52, 0.46, 0.07, 0.05, '#2f6b33', FLAT),
      E(0.58, 0.62, 0.07, 0.05, '#2f6b33', FLAT),
      E(0.4, 0.68, 0.05, 0.04, '#2f6b33', FLAT),
      EYE(0.87, 0.56),
    ],
  },
  {
    id: 'hoot', name: 'Hoot', rarity: 'uncommon', tint: '#a0703f',
    shapes: [
      M(P([[0.16, 0.08], [0.24, 0.32], [0.38, 0.22]], '#8a5a34')),
      M(E(0.17, 0.62, 0.09, 0.22, '#6a4322')),
      E(0.5, 0.56, 0.36, 0.38, '#8a5a34'),
      E(0.5, 0.68, 0.24, 0.23, '#d9b88a'),
      M(E(0.35, 0.38, 0.14, 0.13, '#f2dcb0')),
      M(E(0.35, 0.38, 0.08, 0.08, '#ffd23f', FLAT)),
      M(EYE(0.35, 0.38)),
      P([[0.45, 0.45], [0.55, 0.45], [0.5, 0.56]], '#ff9a1f', FLAT),
      M(R(0.36, 0.64, 0.08, 0.025, '#a07a4a', FLAT)),
      M(R(0.42, 0.74, 0.08, 0.025, '#a07a4a', FLAT)),
      M(R(0.36, 0.93, 0.09, 0.04, '#ff9a1f', FLAT)),
    ],
  },
  {
    id: 'ember', name: 'Ember', rarity: 'uncommon', tint: '#ff7a2f',
    shapes: [
      L(0.72, 0.86, 0.93, 0.56, 0.13, '#ff7a2f'),
      E(0.93, 0.53, 0.07, 0.07, '#fff3e0'),
      M(P([[0.1, 0.06], [0.19, 0.44], [0.42, 0.3]], '#ff7a2f')),
      M(P([[0.16, 0.17], [0.21, 0.37], [0.33, 0.3]], '#5a2a10', FLAT)),
      E(0.5, 0.8, 0.26, 0.17, '#ff7a2f'),
      E(0.5, 0.83, 0.12, 0.12, '#fff3e0'),
      E(0.5, 0.47, 0.35, 0.22, '#ff7a2f'),
      M(E(0.36, 0.58, 0.15, 0.1, '#fff3e0')),
      R(0.45, 0.62, 0.1, 0.05, K, FLAT),
      M(EYE(0.36, 0.45)),
    ],
  },
  {
    id: 'waddle', name: 'Waddle', rarity: 'uncommon', tint: '#3d5a9a',
    shapes: [
      M(E(0.38, 0.96, 0.09, 0.04, '#ff9a1f')),
      M(E(0.19, 0.62, 0.08, 0.22, '#34467a')),
      E(0.5, 0.58, 0.3, 0.38, '#34467a'),
      E(0.5, 0.67, 0.21, 0.28, '#f4f4f4'),
      E(0.5, 0.36, 0.2, 0.14, '#f4f4f4'),
      M(EYE(0.42, 0.34)),
      P([[0.44, 0.42], [0.56, 0.42], [0.5, 0.5]], '#ff9a1f', FLAT),
      M(E(0.36, 0.43, 0.04, 0.025, '#ff9ab0', FLAT)),
    ],
  },
  {
    id: 'pinch', name: 'Pinch', rarity: 'uncommon', tint: '#f0483e',
    shapes: [
      M(L(0.24, 0.72, 0.05, 0.8, 0.05, '#c9302a')),
      M(L(0.28, 0.8, 0.12, 0.95, 0.05, '#c9302a')),
      M(L(0.17, 0.36, 0.24, 0.58, 0.08, '#f0483e')),
      M(P([[0.02, 0.24], [0.06, 0.06], [0.14, 0.2], [0.24, 0.04], [0.3, 0.24], [0.22, 0.4], [0.1, 0.4]], '#f0483e')),
      M(L(0.38, 0.52, 0.36, 0.36, 0.05, '#f0483e')),
      E(0.5, 0.68, 0.33, 0.2, '#f0483e'),
      E(0.5, 0.79, 0.2, 0.07, '#ffb199', FLAT),
      M(E(0.36, 0.33, 0.08, 0.08, W, FLAT)),
      M(EYE(0.37, 0.33)),
      L(0.43, 0.69, 0.57, 0.69, 0.03, '#8f1d18', FLAT),
      M(E(0.3, 0.66, 0.05, 0.03, '#ff8f80', FLAT)),
    ],
  },

  // ================= rare: strange and a little magical, 24×24
  {
    id: 'lotl', name: 'Lotl', rarity: 'rare', tint: '#ff8fbf',
    shapes: [
      L(0.6, 0.84, 0.93, 0.7, 0.1, '#ffb3d1'),
      M(L(0.22, 0.36, 0.06, 0.22, 0.05, '#ff5a8a')),
      M(L(0.2, 0.45, 0.03, 0.44, 0.05, '#ff5a8a')),
      M(L(0.22, 0.53, 0.06, 0.64, 0.05, '#ff5a8a')),
      M(E(0.3, 0.93, 0.07, 0.04, '#ffb3d1')),
      E(0.5, 0.78, 0.26, 0.16, '#ffb3d1'),
      E(0.5, 0.48, 0.34, 0.22, '#ffb3d1'),
      E(0.5, 0.8, 0.12, 0.1, '#ffd6e6', FLAT),
      M(EYE(0.35, 0.46)),
      L(0.43, 0.58, 0.57, 0.58, 0.02, '#c94a7a', FLAT),
      M(E(0.27, 0.56, 0.05, 0.03, '#ff7aa8', FLAT)),
    ],
  },
  {
    id: 'boo', name: 'Boo', rarity: 'rare', tint: '#a8a8ff',
    shapes: [
      M(E(0.26, 0.84, 0.08, 0.08, '#eef0ff')),
      E(0.5, 0.86, 0.08, 0.08, '#eef0ff'),
      R(0.18, 0.42, 0.64, 0.42, '#eef0ff'),
      E(0.5, 0.42, 0.32, 0.3, '#eef0ff'),
      M(E(0.38, 0.42, 0.06, 0.09, K, FLAT)),
      M(E(0.36, 0.38, 0.02, 0.025, W, FLAT)),
      E(0.5, 0.6, 0.05, 0.05, K, FLAT),
      M(E(0.27, 0.53, 0.05, 0.03, '#ffb3d1', FLAT)),
    ],
  },
  {
    id: 'gloop', name: 'Gloop', rarity: 'rare', tint: '#3fd0c0',
    shapes: [
      E(0.5, 0.68, 0.41, 0.28, '#3fd0c0'),
      E(0.5, 0.5, 0.27, 0.26, '#3fd0c0'),
      R(0.11, 0.78, 0.78, 0.14, '#3fd0c0'),
      E(0.38, 0.44, 0.06, 0.09, '#c8fff6', FLAT),
      M(EYE(0.38, 0.62)),
      E(0.5, 0.73, 0.07, 0.03, '#1f7a70', FLAT),
      E(0.66, 0.82, 0.03, 0.03, '#c8fff6', FLAT),
      E(0.28, 0.8, 0.02, 0.02, '#c8fff6', FLAT),
    ],
  },
  {
    id: 'antler', name: 'Antler', rarity: 'rare', tint: '#c8a070',
    shapes: [
      M(L(0.4, 0.3, 0.2, 0.04, 0.04, '#efe4c8')),
      M(L(0.27, 0.14, 0.12, 0.12, 0.035, '#efe4c8')),
      M(L(0.31, 0.2, 0.36, 0.02, 0.03, '#efe4c8')),
      M(E(0.33, 0.26, 0.06, 0.15, '#c8a070')),
      M(E(0.33, 0.28, 0.025, 0.1, PINK, FLAT)),
      E(0.8, 0.84, 0.07, 0.07, '#f2e6d0'),
      E(0.5, 0.78, 0.28, 0.19, '#c8a070'),
      E(0.5, 0.53, 0.29, 0.21, '#c8a070'),
      E(0.5, 0.82, 0.14, 0.11, '#f2e6d0'),
      E(0.5, 0.6, 0.12, 0.07, '#f2e6d0', FLAT),
      M(EYE(0.38, 0.5)),
      R(0.45, 0.56, 0.1, 0.04, PINK, FLAT),
    ],
  },
  {
    id: 'spore', name: 'Spore', rarity: 'rare', tint: '#4f6bff',
    shapes: [
      M(E(0.38, 0.95, 0.09, 0.04, '#d8c8a8')),
      E(0.5, 0.74, 0.21, 0.2, '#f6ecd8'),
      E(0.5, 0.5, 0.38, 0.09, '#2c3a9c'),
      P([[0.05, 0.5], [0.09, 0.32], [0.2, 0.16], [0.36, 0.06], [0.5, 0.04], [0.64, 0.06], [0.8, 0.16], [0.91, 0.32], [0.95, 0.5]], '#4f6bff'),
      E(0.5, 0.18, 0.1, 0.07, '#d6e2ff', FLAT),
      M(E(0.24, 0.32, 0.08, 0.07, '#d6e2ff', FLAT)),
      E(0.46, 0.4, 0.05, 0.04, '#d6e2ff', FLAT),
      M(EYE(0.41, 0.69)),
      L(0.46, 0.8, 0.54, 0.8, 0.03, '#8a6a4a', FLAT),
      M(E(0.35, 0.78, 0.04, 0.025, '#ffb0a0', FLAT)),
      // glowing spores drifting off it
      E(0.12, 0.68, 0.03, 0.03, '#9db4ff', FLAT),
      E(0.88, 0.62, 0.03, 0.03, '#9db4ff', FLAT),
      E(0.84, 0.82, 0.03, 0.03, '#9db4ff', FLAT),
    ],
  },

  // ================= epic: mythical, 28×28
  {
    id: 'prism', name: 'Prism', rarity: 'epic', tint: '#b48cff',
    shapes: [
      L(0.27, 0.5, 0.1, 0.76, 0.08, '#ff8fc8'),
      L(0.27, 0.54, 0.14, 0.82, 0.05, '#a98bff'),
      R(0.38, 0.62, 0.06, 0.29, '#dcdcea'),
      R(0.7, 0.62, 0.06, 0.29, '#dcdcea'),
      E(0.52, 0.6, 0.27, 0.15, '#f6f6fb'),
      R(0.3, 0.62, 0.07, 0.3, '#f6f6fb'),
      R(0.62, 0.62, 0.07, 0.3, '#f6f6fb'),
      P([[0.62, 0.56], [0.7, 0.28], [0.84, 0.3], [0.8, 0.58]], '#f6f6fb'),
      E(0.8, 0.3, 0.12, 0.1, '#f6f6fb'),
      E(0.9, 0.36, 0.07, 0.06, '#f6f6fb'),
      P([[0.73, 0.21], [0.75, 0.1], [0.8, 0.22]], '#f6f6fb'),
      P([[0.8, 0.21], [0.88, 0.0], [0.86, 0.22]], '#ffd23f'),
      E(0.7, 0.32, 0.06, 0.14, '#ff8fc8'),
      E(0.66, 0.42, 0.05, 0.11, '#a98bff'),
      E(0.74, 0.22, 0.05, 0.05, '#7fd3ff'),
      EYE(0.83, 0.29),
      R(0.3, 0.9, 0.07, 0.04, '#ffd23f', FLAT),
      R(0.62, 0.9, 0.07, 0.04, '#ffd23f', FLAT),
    ],
  },
  {
    id: 'mirage', name: 'Mirage', rarity: 'epic', tint: '#6fb6ff',
    shapes: [
      L(0.56, 0.84, 0.8, 0.28, 0.12, '#9fd0ff'),
      L(0.56, 0.84, 0.94, 0.44, 0.12, '#9fd0ff'),
      L(0.56, 0.84, 0.98, 0.68, 0.12, '#9fd0ff'),
      E(0.8, 0.26, 0.06, 0.06, W),
      E(0.95, 0.42, 0.06, 0.06, W),
      E(0.98, 0.68, 0.05, 0.05, W),
      M(P([[0.1, 0.06], [0.19, 0.44], [0.42, 0.3]], '#9fd0ff')),
      M(P([[0.16, 0.17], [0.21, 0.37], [0.33, 0.3]], '#3a6aa0', FLAT)),
      E(0.5, 0.8, 0.26, 0.17, '#9fd0ff'),
      E(0.5, 0.83, 0.12, 0.12, W),
      E(0.5, 0.47, 0.35, 0.22, '#9fd0ff'),
      M(E(0.36, 0.58, 0.15, 0.1, W)),
      R(0.45, 0.62, 0.1, 0.05, '#2a3a5a', FLAT),
      M(EYE(0.36, 0.45)),
      E(0.5, 0.33, 0.03, 0.05, '#ff5a8a', FLAT),
    ],
  },
  {
    id: 'talon', name: 'Talon', rarity: 'epic', tint: '#d9a441',
    shapes: [
      M(P([[0.24, 0.46], [0.02, 0.28], [0.06, 0.5], [0.02, 0.58], [0.1, 0.66], [0.28, 0.72]], '#efe0b8')),
      M(L(0.12, 0.46, 0.22, 0.6, 0.02, '#c8b48a', FLAT)),
      L(0.7, 0.86, 0.9, 0.7, 0.04, '#d9a441'),
      E(0.92, 0.68, 0.05, 0.05, '#8a5a20'),
      M(E(0.37, 0.95, 0.08, 0.04, '#d9a441')),
      E(0.5, 0.76, 0.26, 0.18, '#d9a441'),
      M(P([[0.42, 0.24], [0.38, 0.08], [0.49, 0.2]], '#f6f2e8')),
      E(0.5, 0.43, 0.25, 0.22, '#f6f2e8'),
      E(0.5, 0.65, 0.12, 0.08, '#f6f2e8', FLAT),
      P([[0.43, 0.48], [0.57, 0.48], [0.5, 0.63]], '#ffb000'),
      M(EYE(0.4, 0.41)),
    ],
  },
  {
    id: 'fathom', name: 'Fathom', rarity: 'epic', tint: '#c24fd6',
    shapes: [
      // a young kraken: four pairs of arms, the outer ones raised and curled
      M(L(0.34, 0.62, 0.12, 0.72, 0.09, '#9a35b0')),
      M(L(0.12, 0.72, 0.05, 0.54, 0.07, '#9a35b0')),
      M(L(0.05, 0.54, 0.13, 0.44, 0.055, '#9a35b0')),
      M(L(0.36, 0.66, 0.2, 0.84, 0.085, '#c24fd6')),
      M(L(0.2, 0.84, 0.07, 0.86, 0.06, '#c24fd6')),
      M(L(0.41, 0.68, 0.33, 0.9, 0.085, '#c24fd6')),
      M(L(0.33, 0.9, 0.25, 0.96, 0.06, '#c24fd6')),
      M(L(0.47, 0.68, 0.45, 0.95, 0.075, '#c24fd6')),
      M(E(0.2, 0.75, 0.02, 0.02, '#ffc4f2', FLAT)),
      M(E(0.27, 0.8, 0.02, 0.02, '#ffc4f2', FLAT)),
      M(E(0.36, 0.84, 0.02, 0.02, '#ffc4f2', FLAT)),
      M(P([[0.3, 0.24], [0.14, 0.2], [0.27, 0.42]], '#9a35b0')),
      E(0.5, 0.34, 0.27, 0.32, '#c24fd6'),
      E(0.5, 0.58, 0.24, 0.13, '#c24fd6'),
      E(0.42, 0.14, 0.06, 0.04, '#eaa0f2', FLAT),
      E(0.58, 0.22, 0.03, 0.03, '#8a2ba0', FLAT),
      E(0.5, 0.28, 0.03, 0.03, '#8a2ba0', FLAT),
      M(E(0.38, 0.5, 0.09, 0.08, '#ffe066', FLAT)),
      M(EYE(0.39, 0.5)),
      L(0.45, 0.63, 0.55, 0.63, 0.025, '#5a1a6a', FLAT),
    ],
  },

  // ================= legendary: 32×32
  {
    id: 'drake', name: 'Drake', rarity: 'legendary', tint: '#3fbf6a',
    shapes: [
      M(P([[0.32, 0.54], [0.04, 0.22], [0.1, 0.4], [0.01, 0.46], [0.11, 0.56], [0.05, 0.64], [0.26, 0.68]], '#ff6a4a')),
      M(L(0.3, 0.56, 0.08, 0.32, 0.02, '#c8402a', FLAT)),
      L(0.64, 0.86, 0.92, 0.74, 0.08, '#3fbf6a'),
      P([[0.9, 0.64], [0.99, 0.72], [0.91, 0.8]], '#2a8a4a'),
      M(E(0.36, 0.95, 0.09, 0.04, '#3fbf6a')),
      E(0.5, 0.74, 0.25, 0.2, '#3fbf6a'),
      E(0.5, 0.78, 0.13, 0.15, '#ffd23f'),
      R(0.4, 0.72, 0.2, 0.015, '#d8a820', FLAT),
      R(0.4, 0.8, 0.2, 0.015, '#d8a820', FLAT),
      M(P([[0.34, 0.27], [0.25, 0.05], [0.41, 0.23]], '#f2e6c8')),
      E(0.5, 0.4, 0.27, 0.2, '#3fbf6a'),
      E(0.5, 0.51, 0.17, 0.1, '#62d885'),
      M(E(0.44, 0.51, 0.02, 0.02, '#1f5a33', FLAT)),
      M(E(0.37, 0.38, 0.06, 0.05, '#fff08a', FLAT)),
      M(EYE(0.37, 0.38)),
      P([[0.47, 0.2], [0.5, 0.12], [0.53, 0.2]], '#2a8a4a', FLAT),
    ],
  },
  {
    id: 'pyre', name: 'Pyre', rarity: 'legendary', tint: '#ff7a1a',
    shapes: [
      L(0.5, 0.7, 0.28, 0.98, 0.07, '#ff3d2e'),
      L(0.5, 0.7, 0.72, 0.98, 0.07, '#ff3d2e'),
      L(0.5, 0.7, 0.5, 1.0, 0.08, '#ff7a1a'),
      L(0.5, 0.74, 0.5, 0.94, 0.03, '#ffd23f', FLAT),
      M(P([[0.38, 0.5], [0.02, 0.18], [0.08, 0.33], [0.0, 0.4], [0.1, 0.48], [0.03, 0.56], [0.18, 0.6], [0.36, 0.66]], '#ff7a1a')),
      M(P([[0.36, 0.54], [0.12, 0.34], [0.22, 0.58]], '#ffd23f', FLAT)),
      M(L(0.46, 0.2, 0.36, 0.04, 0.04, '#ffd23f')),
      L(0.5, 0.18, 0.5, 0.0, 0.04, '#ff3d2e'),
      E(0.5, 0.58, 0.17, 0.2, '#ff7a1a'),
      E(0.5, 0.64, 0.1, 0.13, '#ffd23f'),
      E(0.5, 0.3, 0.15, 0.13, '#ff7a1a'),
      P([[0.46, 0.34], [0.54, 0.34], [0.5, 0.42]], '#ffe680', FLAT),
      M(EYE(0.41, 0.29)),
    ],
  },
  {
    id: 'sol', name: 'Sol', rarity: 'legendary', tint: '#ffb81f',
    shapes: [
      // a lion with the sun for a mane
      L(0.68, 0.88, 0.9, 0.8, 0.05, '#e8942a'),
      P([[0.86, 0.84], [0.89, 0.66], [0.94, 0.74], [0.99, 0.7], [0.95, 0.86]], '#ff6a2a'),
      E(0.5, 0.8, 0.22, 0.16, '#f0a83a'),
      M(R(0.33, 0.8, 0.11, 0.13, '#f0a83a')),
      M(E(0.38, 0.95, 0.08, 0.035, '#ffd98a')),
      ...Array.from({ length: 14 }, (_, i) => {
        const a = (i / 14) * Math.PI * 2 - Math.PI / 2, at = (r, d) => [0.5 + Math.cos(a + d) * r, 0.42 + Math.sin(a + d) * r];
        return P([at(0.29, -0.23), at(0.42, 0), at(0.29, 0.23)], i % 2 ? '#ffd23f' : '#ff7a2a');
      }),
      E(0.5, 0.42, 0.31, 0.31, '#ffb81f'),
      M(E(0.31, 0.25, 0.07, 0.07, '#f0a83a')),
      M(E(0.31, 0.25, 0.035, 0.035, '#8a4a1e', FLAT)),
      E(0.5, 0.43, 0.22, 0.2, '#ffd98a'),
      M(E(0.45, 0.53, 0.07, 0.055, '#fff4d8')),
      P([[0.44, 0.45], [0.56, 0.45], [0.5, 0.52]], '#8a3a1e', FLAT),
      M(EYE(0.4, 0.4)),
      E(0.5, 0.29, 0.03, 0.04, '#ff7a2a', FLAT),
    ],
  },

  // ================= secret: 36×36, a dragon side-on with its wings up, the rainbow in its wings
  {
    id: 'rainbowdragon', name: 'Rainbow Dragon', rarity: 'secret', tint: '#b36bff', rainbow: true,
    shapes: [
      // the far wing, peeking up behind the neck
      P([[0.56, 0.5], [0.6, 0.14], [0.68, 0.1], [0.66, 0.24], [0.7, 0.3], [0.62, 0.48]], '#5a3fb0'),
      // the far legs, in shadow
      L(0.57, 0.66, 0.6, 0.78, 0.065, '#5a3fb0'),
      L(0.6, 0.78, 0.58, 0.9, 0.055, '#5a3fb0'),
      L(0.42, 0.7, 0.36, 0.8, 0.065, '#5a3fb0'),
      L(0.36, 0.8, 0.42, 0.91, 0.055, '#5a3fb0'),
      // the tail, ending in a spade
      L(0.32, 0.62, 0.16, 0.7, 0.11, '#7b5cff'),
      L(0.16, 0.7, 0.08, 0.84, 0.085, '#7b5cff'),
      P([[0.07, 0.8], [0.0, 0.9], [0.05, 0.99], [0.14, 0.9]], '#ff5a6e'),
      // the body and belly
      E(0.47, 0.62, 0.2, 0.13, '#7b5cff'),
      E(0.5, 0.68, 0.15, 0.06, '#ffd84a', FLAT),
      R(0.4, 0.665, 0.2, 0.012, '#e0a820', FLAT),
      // the near back leg: a strong thigh, shin and claws
      E(0.35, 0.68, 0.1, 0.1, '#7b5cff'),
      L(0.33, 0.72, 0.27, 0.82, 0.08, '#7b5cff'),
      L(0.27, 0.82, 0.32, 0.92, 0.065, '#7b5cff'),
      E(0.35, 0.94, 0.06, 0.03, '#6a4ae6'),
      // the neck and head
      L(0.6, 0.6, 0.72, 0.32, 0.12, '#7b5cff'),
      L(0.62, 0.6, 0.71, 0.4, 0.05, '#ffd84a', FLAT),
      E(0.76, 0.25, 0.11, 0.085, '#7b5cff'),
      P([[0.8, 0.2], [0.99, 0.27], [0.97, 0.31], [0.8, 0.31]], '#8d72ff'),
      P([[0.8, 0.31], [0.95, 0.33], [0.84, 0.36]], '#7b5cff'),
      R(0.81, 0.31, 0.15, 0.015, '#3a2580', FLAT),
      P([[0.9, 0.31], [0.92, 0.34], [0.93, 0.31]], '#fff1c8', FLAT),
      E(0.95, 0.27, 0.012, 0.012, '#3a2580', FLAT),
      P([[0.76, 0.18], [0.86, 0.21], [0.78, 0.22]], '#5a3fb0', FLAT),
      // swept-back horns and a frill
      P([[0.72, 0.2], [0.58, 0.08], [0.7, 0.23]], '#fff1c8'),
      P([[0.77, 0.18], [0.66, 0.03], [0.79, 0.19]], '#fff1c8'),
      P([[0.68, 0.28], [0.62, 0.3], [0.67, 0.33]], '#ff5a6e', FLAT),
      // spines down the neck and back
      P([[0.66, 0.36], [0.62, 0.32], [0.65, 0.4]], '#fff1c8', FLAT),
      P([[0.61, 0.46], [0.56, 0.43], [0.6, 0.5]], '#fff1c8', FLAT),
      P([[0.38, 0.5], [0.34, 0.44], [0.42, 0.5]], '#fff1c8', FLAT),
      P([[0.26, 0.58], [0.22, 0.53], [0.29, 0.58]], '#fff1c8', FLAT),
      // the near front leg
      L(0.63, 0.64, 0.67, 0.78, 0.08, '#7b5cff'),
      L(0.67, 0.78, 0.65, 0.91, 0.065, '#7b5cff'),
      E(0.69, 0.93, 0.06, 0.03, '#6a4ae6'),
      // the near wing: one panel of the rainbow between each pair of fingers
      P([[0.36, 0.12], [0.14, 0.04], [0.14, 0.12], [0.06, 0.2]], '#ff5a6e'),
      P([[0.36, 0.12], [0.06, 0.2], [0.11, 0.27], [0.05, 0.36]], '#ff9a3c'),
      P([[0.36, 0.12], [0.05, 0.36], [0.13, 0.4], [0.12, 0.5]], '#ffd84a'),
      P([[0.36, 0.12], [0.12, 0.5], [0.22, 0.5], [0.26, 0.58]], '#4fd66a'),
      P([[0.36, 0.12], [0.26, 0.58], [0.34, 0.54], [0.42, 0.56], [0.5, 0.48]], '#4aa8ff'),
      // the wing's bones
      L(0.5, 0.48, 0.36, 0.12, 0.035, '#5a3fb0', FLAT),
      L(0.36, 0.12, 0.14, 0.04, 0.02, '#5a3fb0', FLAT),
      L(0.36, 0.12, 0.06, 0.2, 0.02, '#5a3fb0', FLAT),
      L(0.36, 0.12, 0.05, 0.36, 0.02, '#5a3fb0', FLAT),
      L(0.36, 0.12, 0.12, 0.5, 0.02, '#5a3fb0', FLAT),
      L(0.36, 0.12, 0.26, 0.58, 0.02, '#5a3fb0', FLAT),
      P([[0.35, 0.1], [0.38, 0.03], [0.39, 0.12]], '#fff1c8', FLAT),
      EYE(0.78, 0.23),
    ],
  },

  {
    id: 'rainbowpeacock', name: 'Rainbow Peacock', rarity: 'secret', tint: '#2fa8e0', rainbow: true,
    shapes: [
      // the fan: nine long feathers, a color each, with an eye at every tip
      ...['#ff4d5e', '#ff8a3c', '#ffc23a', '#a8dc4a', '#3fcf7a', '#2fc8d0', '#4a90ff', '#8a63ff', '#e05cd8'].flatMap((c, i) => {
        const a = ((i - 4) * 23 * Math.PI) / 180, at = (r) => [0.5 + Math.sin(a) * r, 0.6 - Math.cos(a) * r];
        const [x1, y1] = at(0.1), [x2, y2] = at(0.38), [x3, y3] = at(0.42);
        return [L(x1, y1, x2, y2, 0.11, c), E(x3, y3, 0.085, 0.085, c), E(x3, y3, 0.045, 0.045, '#fff4c8', FLAT), E(x3, y3, 0.022, 0.022, '#23307a', FLAT)];
      }),
      // legs, body and wings
      M(L(0.45, 0.86, 0.44, 0.96, 0.03, '#f0a840')),
      M(R(0.39, 0.95, 0.08, 0.03, '#f0a840', FLAT)),
      E(0.5, 0.74, 0.14, 0.15, '#2f6be0'),
      M(E(0.38, 0.74, 0.05, 0.11, '#1f4fb0')),
      E(0.5, 0.79, 0.07, 0.08, '#5fd0f0', FLAT),
      // neck, head, beak and crest
      L(0.5, 0.66, 0.5, 0.44, 0.11, '#2f6be0'),
      E(0.5, 0.39, 0.14, 0.11, '#2f6be0'),
      M(L(0.48, 0.32, 0.43, 0.24, 0.02, '#1f4fb0', FLAT)),
      L(0.5, 0.32, 0.5, 0.22, 0.02, '#1f4fb0', FLAT),
      M(E(0.43, 0.22, 0.025, 0.025, '#ffe066', FLAT)),
      E(0.5, 0.2, 0.025, 0.025, '#ffe066', FLAT),
      M(EYE(0.42, 0.38)),
      P([[0.45, 0.42], [0.55, 0.42], [0.5, 0.51]], '#ffc23a', FLAT),
    ],
  },

  // ================= unique: 40×40, a dark figure with a question mark for a face: it could be anyone
  {
    id: 'you', name: 'You', rarity: 'unique', tint: '#9aa3b8', rim: '#7d86a3',
    shapes: [
      M(R(0.36, 0.8, 0.11, 0.14, '#1b1e2b')),
      M(E(0.39, 0.95, 0.08, 0.035, '#1b1e2b')),
      M(L(0.34, 0.68, 0.25, 0.84, 0.09, '#1b1e2b')),
      E(0.5, 0.73, 0.19, 0.16, '#1b1e2b'),
      E(0.5, 0.33, 0.3, 0.3, '#232738'),
      // the question mark, in 2-pixel blocks
      ...['.###.', '#...#', '....#', '...#.', '..#..', '.....', '..#..'].flatMap((row, y) =>
        [...row].flatMap((c, x) => (c === '#' ? [{ ...R((15 + x * 2) / 40, (6 + y * 2) / 40, 0.05, 0.05, '#f2f4ff', FLAT), mark: y }] : []))),
    ],
  },
].map((p) => ({ ...p, shapes: p.shapes.flat() }));

const SECRETS = PETS.filter((p) => p.rarity === 'secret');
export const anySecret = () => SECRETS[(Math.random() * SECRETS.length) | 0];

// ---- pixels
const hex = (c) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
const scale = ([r, g, b], f) => [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(f > 1 ? v + (255 - v) * (f - 1) : v * f))));

function inside(s, u, v) {
  switch (s.t) {
    case 'e': return ((u - s.cx) / s.rx) ** 2 + ((v - s.cy) / s.ry) ** 2 <= 1;
    case 'r': return u >= s.x && u < s.x + s.w && v >= s.y && v < s.y + s.h;
    case 'l': {
      const dx = s.x2 - s.x1, dy = s.y2 - s.y1;
      const t = Math.max(0, Math.min(1, ((u - s.x1) * dx + (v - s.y1) * dy) / (dx * dx + dy * dy)));
      return Math.hypot(u - s.x1 - t * dx, v - s.y1 - t * dy) <= s.w / 2;
    }
    case 'p': {
      let inPoly = false;
      for (let i = 0, j = s.pts.length - 1; i < s.pts.length; j = i++) {
        const [xi, yi] = s.pts[i], [xj, yj] = s.pts[j];
        if ((yi > v) !== (yj > v) && u < ((xj - xi) * (v - yi)) / (yj - yi) + xi) inPoly = !inPoly;
      }
      return inPoly;
    }
    default: return false;
  }
}

const cache = new Map();
// The pet as RGBA pixels, (res + 2) square: one spare pixel each side for the outline.
export function petPixels(pet) {
  if (cache.has(pet.id)) return cache.get(pet.id);
  const N = RARITIES.find((r) => r.id === pet.rarity).res, S = N + 2;
  const owner = new Int16Array(S * S).fill(-1);
  const shapes = pet.shapes.filter((s) => s.t !== 'eye');
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const u = (x + 0.5) / N, v = (y + 0.5) / N;
      for (let i = shapes.length - 1; i >= 0; i--) {
        if (inside(shapes[i], u, v)) { owner[(y + 1) * S + x + 1] = i; break; }
      }
    }
  }
  const px = new Uint8ClampedArray(S * S * 4);
  const put = (i, [r, g, b]) => { px[i * 4] = r; px[i * 4 + 1] = g; px[i * 4 + 2] = b; px[i * 4 + 3] = 255; };
  for (let i = 0; i < S * S; i++) {
    const o = owner[i];
    if (o < 0) continue;
    const s = shapes[o], c = hex(s.c);
    if (s.flat) { put(i, c); continue; }
    if (owner[i + S] !== o) put(i, scale(c, 0.76));                    // lower edge: shade
    else if (owner[i - S] !== o || owner[i - 1] !== o) put(i, scale(c, 1.18)); // upper edge: light
    else put(i, c);
  }
  // eyes: a dark square with a glint, bigger on bigger sprites
  const e = Math.max(2, Math.round(N / 11));
  for (const s of pet.shapes.filter((s) => s.t === 'eye')) {
    const x0 = Math.round(s.x * N - e / 2) + 1, y0 = Math.round(s.y * N - e / 2) + 1;
    for (let y = 0; y < e; y++) for (let x = 0; x < e; x++) {
      const i = (y0 + y) * S + x0 + x;
      put(i, hex(x === 0 && y === 0 ? W : K));
      if (owner[i] < 0) owner[i] = 999;
    }
  }
  // outline: every empty pixel touching the pet takes a deep shade of its neighbor
  const filled = (i) => px[i * 4 + 3] > 0;
  const out = px.slice();
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const i = y * S + x;
      if (filled(i)) continue;
      const n = [x > 0 && i - 1, x < S - 1 && i + 1, y > 0 && i - S, y < S - 1 && i + S].find((j) => j !== false && filled(j));
      if (n === undefined) continue;
      // (or its rim color, for one too dark to see against the night sky)
      const c = pet.rim ? hex(pet.rim) : [0, 1, 2].map((k) => px[n * 4 + k] * 0.35);
      out[i * 4] = c[0]; out[i * 4 + 1] = c[1]; out[i * 4 + 2] = c[2]; out[i * 4 + 3] = 255;
    }
  }
  const result = { size: S, data: out };
  cache.set(pet.id, result);
  return result;
}

// Draw a pet into a canvas at 1 canvas pixel per pet pixel (scale it up
// with CSS, pixelated). With `shade`, a silhouette in that one color.
export function paintPet(canvas, pet, shade) {
  const { size, data } = petPixels(pet);
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  img.data.set(data);
  if (shade) {
    const [r, g, b, a] = shade;
    for (let i = 0; i < img.data.length; i += 4) {
      if (!img.data[i + 3]) continue;
      img.data[i] = r; img.data[i + 1] = g; img.data[i + 2] = b; img.data[i + 3] = a;
    }
  }
  ctx.putImageData(img, 0, 0);
}
