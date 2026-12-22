// A box of cat emojis that behaves like a calm liquid.
//
// The cats are the particles of a FLIP fluid simulation (the method used for
// film and game water, after Matthias Müller's "Ten Minute Physics" version):
//   1. each cat falls under gravity;
//   2. overlapping cats are nudged apart (this moves them, but adds no speed,
//      so it can never make them explode). Cats and walls never grip or
//      bounce, and your cursor only pushes, never drags, so it all feels slippery;
//   3. the cats' velocities are spread onto a coarse grid, the grid is made
//      "incompressible" (what flows into a cell flows out), with an extra
//      push wherever cats are packed too tightly;
//   4. the smoothed grid velocities flow back to the cats.
// Mixing in more grid velocity (lower FLIP) makes it thicker and calmer.
//
// One number drives the box: how many cats. Their size follows from it, so
// together they always cover about the same share of the box (MAX_FILL).
// When the number changes, cats ease to their new size, and new ones appear
// spread through the liquid at zero size and grow in place. A single cat
// grows to fill the box from top to bottom.
//
// Cats are drawn on one canvas: each emoji (and each recoloured version of
// it) is rendered once into a small image, then stamped per cat. Cats only a
// few pixels across are copied straight into a pixel buffer instead.
//
// While the agent swarm is building the page, the cats wait outside the box
// until an agent drops them in ("build:drop" events).

import { PETS, paintPet } from './pets.js';
import { readBuddy } from './progress.js';
import { hasCosmetic, onTrips } from './trips.js';

const CATS = ['🐱', '😺', '😸', '😹', '😻', '😼', '😽', '🙀', '😿', '😾', '🐈', '🐈‍⬛'];
export const MAX_CATS = 25000;
const GRAVITY = 1540;      // px/s²
const STEP = 1 / 60;       // fixed physics step
const MAX_STEPS = 2;       // per frame, so a slow frame can't snowball
const PUSH_ITERS = 2;      // passes that nudge overlapping cats apart
const PRESSURE_ITERS = 30; // passes that make the grid incompressible
const OVER_RELAX = 1.9;
const FLIP = 0.5;          // 0 = thick and syrupy, 1 = lively and splashy
const DRAG = 0.4;          // per second: the liquid slowly calms down
const MAX_SPEED = 1000;    // px/s
const GROW = 3.5;          // per second: how fast cats ease to a new size
const CURSOR_R = 30;
const PATH = 8;            // straight pieces the cursor's path is taken in, at most
const SHOVE_RADIUS = 190;
const AREA_PER_CAT = 4800; // px² of box per cat, for the starting number
const MAX_FILL = 0.38;     // the cats together cover this share of the box
const TINY = 6;            // cats this small (CSS px) are copied straight into pixels
const HUES = 12;           // recoloured versions of each emoji

const rand = Math.random;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// ---------------------------------------------------------------- sprites
// Colour matrices from the CSS filter spec: hue-rotate, then saturate.
function colorMatrix(deg, sat) {
  const t = (deg * Math.PI) / 180, c = Math.cos(t), s = Math.sin(t);
  const h = [
    0.213 + c * 0.787 - s * 0.213, 0.715 - c * 0.715 - s * 0.715, 0.072 - c * 0.072 + s * 0.928,
    0.213 - c * 0.213 + s * 0.143, 0.715 + c * 0.285 + s * 0.140, 0.072 - c * 0.072 - s * 0.283,
    0.213 - c * 0.213 - s * 0.787, 0.715 - c * 0.715 + s * 0.715, 0.072 + c * 0.928 + s * 0.072,
  ];
  const m = [
    0.213 + 0.787 * sat, 0.715 - 0.715 * sat, 0.072 - 0.072 * sat,
    0.213 - 0.213 * sat, 0.715 + 0.285 * sat, 0.072 - 0.072 * sat,
    0.213 - 0.213 * sat, 0.715 - 0.715 * sat, 0.072 + 0.928 * sat,
  ];
  const o = new Array(9);
  for (let r = 0; r < 3; r++) for (let k = 0; k < 3; k++) {
    o[r * 3 + k] = m[r * 3] * h[k] + m[r * 3 + 1] * h[3 + k] + m[r * 3 + 2] * h[6 + k];
  }
  return o;
}

const sprites = new Map();
// The "buddy box" find from expeditions (js/trips.js): the box holds your
// buddies' pixel sprites instead of cats. skin is the list of them, or null.
let skin = null;
const petArt = new Map();
// The emoji e in colour variant hue (0 = original), at least px pixels across.
function sprite(e, hue, px) {
  let size = 16;
  while (size < px && size < 1024) size *= 2;
  const key = `${e}|${hue}|${size}`;
  let c = sprites.get(key);
  if (c) return c;
  c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d', { willReadFrequently: hue !== 0 });
  if (skin) {
    const pet = skin[e % skin.length];
    if (!petArt.has(pet.id)) { const a = document.createElement('canvas'); paintPet(a, pet); petArt.set(pet.id, a); }
    const art = petArt.get(pet.id), m = Math.round(size * 0.07);
    g.imageSmoothingEnabled = false;
    g.drawImage(art, m, m, size - 2 * m, size - 2 * m);
  } else {
    g.font = `${Math.round(size * 0.86)}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'alphabetic';
    const m = g.measureText(CATS[e]);
    const up = m.actualBoundingBoxAscent || size * 0.7, down = m.actualBoundingBoxDescent || size * 0.1;
    g.fillText(CATS[e], size / 2, size / 2 + (up - down) / 2);
  }
  if (hue !== 0) {
    const M = colorMatrix((hue / HUES) * 360, 1.5);
    const img = g.getImageData(0, 0, size, size), d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      if (!d[i + 3]) continue;
      const r = d[i], gg = d[i + 1], b = d[i + 2];
      d[i] = M[0] * r + M[1] * gg + M[2] * b;
      d[i + 1] = M[3] * r + M[4] * gg + M[5] * b;
      d[i + 2] = M[6] * r + M[7] * gg + M[8] * b;
    }
    g.putImageData(img, 0, 0);
  }
  sprites.set(key, c);
  return c;
}

// The same, as raw pixels exactly S×S, for cats only a few pixels across.
const tinies = [];   // indexed by number, not a string key: this runs for every tiny cat, every frame
function tinySprite(e, hue, S) {
  const key = (e * HUES + hue) * 16 + S;
  let d = tinies[key];
  if (d) return d;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingQuality = 'high';
  g.drawImage(sprite(e, hue, S * 4), 0, 0, S, S);
  d = g.getImageData(0, 0, S, S).data;
  tinies[key] = d;
  return d;
}


// ---------------------------------------------------------------- the box
export function initCats({ box, countEl, hitsEl }) {
  const canvas = document.createElement('canvas');
  canvas.className = 'cat-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  box.append(canvas);
  const ctx = canvas.getContext('2d');

  let W = box.clientWidth, H = box.clientHeight, dpr = 1;
  const resizeCanvas = () => {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
  };
  resizeCanvas();

  // ---- cats (structure of arrays, for speed)
  const N = MAX_CATS;
  const x = new Float32Array(N), y = new Float32Array(N);
  const vx = new Float32Array(N), vy = new Float32Array(N);
  const base = new Float32Array(N);   // each cat's own relative size
  const r = new Float32Array(N);      // radius now
  const tr = new Float32Array(N);     // radius it's easing toward
  const ang = new Float32Array(N), va = new Float32Array(N);
  const emoji = new Uint8Array(N), hue = new Uint8Array(N);
  const held = new Uint8Array(N), inside = new Uint8Array(N);
  const lastHit = new Float64Array(N);
  let n = 0;
  let hits = 0;
  let maxTr = 1, meanTr = 1;

  // Target sizes: together the cats cover MAX_FILL of the box; one cat fills it.
  function fit() {
    const most = Math.min(W, H) / 2 - 0.5;
    if (n === 1) { tr[0] = maxTr = meanTr = most; setupGrid(); return; }
    let area = 0;
    for (let i = 0; i < n; i++) area += Math.PI * base[i] * base[i];
    const s = Math.sqrt((MAX_FILL * W * H) / (area || 1));
    maxTr = 0.5; meanTr = 0;
    for (let i = 0; i < n; i++) {
      tr[i] = Math.min(most, base[i] * s);
      if (tr[i] > maxTr) maxTr = tr[i];
      meanTr += tr[i];
    }
    meanTr /= Math.max(1, n);
    setupGrid();
  }

  // A cat held back for an agent to drop in.
  function addHeld() {
    const i = n++;
    base[i] = 0.85 + rand() * 0.3;
    emoji[i] = (rand() * CATS.length) | 0;
    hue[i] = 0;
    ang[i] = (rand() - 0.5) * 0.6;
    va[i] = 0;
    held[i] = 1;
    inside[i] = 0;
    lastHit[i] = 0;
    return i;
  }
  // A new cat that appears somewhere in the liquid at zero size and grows in place.
  const DEPTH = Math.min(0.95, MAX_FILL / 0.72);   // how much of the box the liquid fills, roughly
  function addLive() {
    const i = addHeld();
    held[i] = 0;
    r[i] = 0;
    x[i] = rand() * W;
    y[i] = H * (1 - DEPTH * rand());
    vx[i] = vy[i] = 0;
    inside[i] = 1;
  }

  // ---- the fluid grid (staggered: horizontal speeds on cell sides, vertical on tops)
  // Cell (i, j) covers x from (i - 1)·h to i·h, and y likewise, so column 0 and
  // the last column are the walls, and the last row is the floor.
  let h = 10, nx = 0, ny = 0;
  let U, V, DU, DV, PU, PV, S, DEN, CT;
  let restDen = 1;
  const SOLID = 0, AIR = 1, FLUID = 2;
  function setupGrid() {
    // about three cat radii per cell (never finer than 6px), sized so the floor
    // falls exactly on a cell edge; otherwise the bottom row would be half empty,
    // read as "not crowded", and the cats there would squash together
    const rows = Math.max(1, Math.round(H / Math.max(6, meanTr * 3)));
    h = H / rows;
    const nnx = Math.ceil(W / h) + 2, nny = rows + 2;
    if (nnx !== nx || nny !== ny) {
      nx = nnx; ny = nny;
      const len = nx * ny;
      U = new Float32Array(len); V = new Float32Array(len);
      DU = new Float32Array(len); DV = new Float32Array(len);
      PU = new Float32Array(len); PV = new Float32Array(len);
      S = new Float32Array(len); DEN = new Float32Array(len); CT = new Int32Array(len);
    }
    // cats per cell when packed edge to edge (hexagonal packing)
    restDen = (h * h) / (2 * Math.sqrt(3) * meanTr * meanTr);
  }

  // ---- start
  const waitForAgents = document.documentElement.classList.contains('build-on');
  const startCount = Math.round(clamp((W * H) / AREA_PER_CAT, 21, 60));
  for (let k = 0; k < startCount; k++) {
    const i = addHeld();
    if (!waitForAgents) { held[i] = 0; x[i] = rand() * W; y[i] = -rand() * H * 0.5; vy[i] = 0; }
  }
  if (waitForAgents) box.dataset.held = startCount;
  fit();
  for (let i = 0; i < n; i++) r[i] = tr[i];
  countEl.textContent = n;

  // ---- agents drop cats in, one at a time
  const release = (i, cx) => {
    held[i] = 0;
    r[i] = tr[i];
    x[i] = clamp(cx + (rand() - 0.5) * 30, r[i], W - r[i]);
    y[i] = -r[i];
    vx[i] = (rand() - 0.5) * 60;
    vy[i] = 60;
  };
  const nextHeld = () => { for (let i = 0; i < n; i++) if (held[i]) return i; return -1; };
  box.addEventListener('build:drop', (e) => {
    const i = nextHeld();
    if (i >= 0) release(i, e.detail.x - box.getBoundingClientRect().left);
  });
  box.addEventListener('build:dropall', () => {
    for (let i = 0; i < n; i++) if (held[i]) { release(i, rand() * W); y[i] = -r[i] - rand() * H * 0.5; }
  });

  const recolor = (i, now) => {
    if (now - lastHit[i] < 180) return;
    lastHit[i] = now;
    hue[i] = 1 + ((hue[i] + ((rand() * (HUES - 2)) | 0)) % (HUES - 1));
    hits++;
    hitsEl.textContent = hits;
  };

  // ---- cursor: a ball moving at the speed of your hand
  // path: every point it passed since the cats last felt it, starting where they did
  const ptr = { x: 0, y: 0, vx: 0, vy: 0, t: 0, inside: false, path: [] };
  const local = (e) => { const b = box.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  box.addEventListener('pointermove', (e) => {
    const [lx, ly] = local(e), now = performance.now();
    if (ptr.inside && ptr.t) {
      const dt = Math.max(6, now - ptr.t) / 1000;
      ptr.vx = ptr.vx * 0.4 + ((lx - ptr.x) / dt) * 0.6;
      ptr.vy = ptr.vy * 0.4 + ((ly - ptr.y) / dt) * 0.6;
      const sp = Math.hypot(ptr.vx, ptr.vy);
      if (sp > MAX_SPEED) { ptr.vx *= MAX_SPEED / sp; ptr.vy *= MAX_SPEED / sp; }
    }
    if (!ptr.inside) ptr.path = [];
    // the browser bundles moves between frames into one event: unpack them
    const moves = e.getCoalescedEvents?.() || [];
    for (const m of moves.length ? moves : [e]) ptr.path.push(local(m));
    if (ptr.path.length > 400) ptr.path.splice(1, 200);
    ptr.x = lx; ptr.y = ly; ptr.t = now; ptr.inside = true;
  });
  box.addEventListener('pointerleave', () => { ptr.inside = false; ptr.vx = ptr.vy = 0; });
  box.addEventListener('pointerdown', (e) => {
    const [lx, ly] = local(e), now = performance.now();
    const reach = n === 1 ? Math.max(SHOVE_RADIUS, r[0] * 1.2) : SHOVE_RADIUS;
    for (let i = 0; i < n; i++) {
      if (held[i]) continue;
      const dx = x[i] - lx, dy = y[i] - ly, d = Math.hypot(dx, dy) || 1;
      if (d > reach) continue;
      const f = 1 - d / reach;
      vx[i] += (dx / d) * 650 * f;
      vy[i] += (dy / d) * 650 * f - 150 * f;
      recolor(i, now);
    }
  });

  // ---- nudging overlapping cats apart
  // Cats are sorted by cell into "sorted" arrays, so neighbours sit together in
  // memory; each pair is checked once (its own cell, then 4 of the 8 around it).
  let pc = 1, pcols = 1, prows = 1, ptop = 0;
  let cellStart = new Int32Array(1), cellCount = new Int32Array(1);
  const order = new Int32Array(N), cellOf = new Int32Array(N), act = new Int32Array(N);
  const SX = new Float32Array(N), SY = new Float32Array(N), SR = new Float32Array(N), SC = new Int32Array(N);
  let nAct = 0;

  function sortCats() {
    nAct = 0;
    for (let i = 0; i < n; i++) if (!held[i]) act[nAct++] = i;
    pc = Math.max(2, 2 * maxTr);
    ptop = -H * 0.6;
    pcols = Math.max(1, Math.ceil(W / pc));
    prows = Math.max(1, Math.ceil((H - ptop) / pc));
    const cells = pcols * prows;
    if (cellStart.length < cells + 1) { cellStart = new Int32Array(cells + 1); cellCount = new Int32Array(cells + 1); }
    cellCount.fill(0, 0, cells + 1);
    for (let k = 0; k < nAct; k++) {
      const i = act[k];
      const c = clamp(((y[i] - ptop) / pc) | 0, 0, prows - 1) * pcols + clamp((x[i] / pc) | 0, 0, pcols - 1);
      cellOf[i] = c;
      cellCount[c]++;
    }
    let sum = 0;
    for (let c = 0; c < cells; c++) { cellStart[c] = sum; sum += cellCount[c]; cellCount[c] = 0; }
    cellStart[cells] = sum;
    for (let k = 0; k < nAct; k++) { const i = act[k], c = cellOf[i]; order[cellStart[c] + cellCount[c]++] = i; }
    for (let k = 0; k < nAct; k++) { const i = order[k]; SX[k] = x[i]; SY[k] = y[i]; SR[k] = r[i]; SC[k] = cellOf[i]; }
  }

  function pushApart() {
    for (let it = 0; it < PUSH_ITERS; it++) {
      for (let k = 0; k < nAct; k++) {
        const c = SC[k], cx = c % pcols, cy = (c / pcols) | 0, rk = SR[k];
        for (let t = 0; t < 5; t++) {
          let gx = cx, gy = cy, m0;
          if (t === 0) m0 = k + 1;
          else {
            if (t === 1) gx = cx + 1; else { gy = cy + 1; gx = cx + t - 3; }
            if (gx < 0 || gx >= pcols || gy >= prows) continue;
            m0 = cellStart[gy * pcols + gx];
          }
          const end = cellStart[gy * pcols + gx + 1];
          for (let m = m0; m < end; m++) {
            let dx = SX[m] - SX[k], dy = SY[m] - SY[k];
            let min = rk + SR[m];
            if (min > pc) min = pc;
            const d2 = dx * dx + dy * dy;
            if (d2 >= min * min) continue;
            let d = Math.sqrt(d2);
            if (d < 1e-4) { dx = rand() - 0.5; dy = rand() - 0.5; d = Math.hypot(dx, dy); }
            let move = 0.5 * (min - d);
            const lim = 0.5 * Math.max(0.5, rk < SR[m] ? rk : SR[m]);   // ease apart, don't jump
            if (move > lim) move = lim;
            const ux = (dx / d) * move, uy = (dy / d) * move;
            SX[k] -= ux; SY[k] -= uy; SX[m] += ux; SY[m] += uy;
          }
        }
      }
    }
    // Write back. Where a cat was pushed against its own motion (it was resting
    // on others), that part of its speed is spent: contacts absorb, never bounce.
    for (let k = 0; k < nAct; k++) {
      const i = order[k], cx = SX[k] - x[i], cy = SY[k] - y[i];
      x[i] = SX[k]; y[i] = SY[k];
      const d2 = cx * cx + cy * cy;
      if (d2 < 1e-8) continue;
      const dot = vx[i] * cx + vy[i] * cy;
      if (dot < 0) { vx[i] -= (dot * cx) / d2; vy[i] -= (dot * cy) / d2; }
    }
  }

  // ---- the cursor
  // It clears the whole path it took, not just where it is now, so a fast swipe
  // leaves no gaps. The path is taken in up to PATH straight pieces.
  function sweep(now) {
    const { path } = ptr;
    if (!path.length) return;
    ptr.path = ptr.inside ? path.slice(-1) : [];
    const fast = Math.hypot(ptr.vx, ptr.vy) > 160;
    const pieces = Math.max(1, Math.min(PATH, path.length - 1));
    for (let s = 0; s < pieces; s++) {
      const [ax, ay] = path[Math.round((s * (path.length - 1)) / pieces)];
      const [bx, by] = path[Math.round(((s + 1) * (path.length - 1)) / pieces)];
      const ex = bx - ax, ey = by - ay, e2 = ex * ex + ey * ey;
      const x0 = Math.min(ax, bx), x1 = Math.max(ax, bx), y0 = Math.min(ay, by), y1 = Math.max(ay, by);
      for (let k = 0; k < nAct; k++) {
        const i = act[k], min = r[i] + CURSOR_R;
        if (x[i] < x0 - min || x[i] > x1 + min || y[i] < y0 - min || y[i] > y1 + min) continue;
        // the nearest point of this piece
        const t = e2 > 0 ? clamp(((x[i] - ax) * ex + (y[i] - ay) * ey) / e2, 0, 1) : 0;
        const px = ax + ex * t, py = ay + ey * t;
        const dx = x[i] - px, dy = y[i] - py, d2 = dx * dx + dy * dy;
        if (d2 < min * min && d2 > 1e-6) {
          const d = Math.sqrt(d2);
          x[i] = px + (dx / d) * min;
          y[i] = py + (dy / d) * min;
          // Slippery: your hand only pushes. The cat takes on the part of the
          // hand's motion that points at it, and keeps its own sideways motion,
          // so cats slide off the cursor instead of riding along with it.
          const ux = dx / d, uy = dy / d;
          const into = (vx[i] - ptr.vx) * ux + (vy[i] - ptr.vy) * uy;
          if (into < 0) { vx[i] -= into * ux; vy[i] -= into * uy; }
          if (fast) recolor(i, now);
        }
      }
    }
  }

  // ---- walls
  function walls() {
    for (let k = 0; k < nAct; k++) {
      const i = act[k], ri = r[i];
      if (x[i] < ri) { x[i] = ri; vx[i] = 0; }
      else if (x[i] > W - ri) { x[i] = W - ri; vx[i] = 0; }
      if (y[i] > H - ri) { y[i] = H - ri; vy[i] = 0; }
      if (y[i] > ri) inside[i] = 1;            // the lid closes once a cat is in
      if (inside[i] && y[i] < ri) { y[i] = ri; vy[i] = 0; }
    }
  }

  // ---- cats <-> grid
  function toGrid() {
    U.fill(0); V.fill(0); DU.fill(0); DV.fill(0);
    // the walls and floor are solid. (The cursor isn't: it pushes cats aside
    // one by one, and a solid cursor would drag the liquid along behind it.)
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      const solid = i === 0 || i === nx - 1 || j === ny - 1;
      S[i * ny + j] = solid ? 0 : 1;
      CT[i * ny + j] = solid ? SOLID : AIR;
    }
    for (let k = 0; k < nAct; k++) {
      const i = act[k];
      if (y[i] < 0) continue;
      const c = clamp(Math.floor(x[i] / h) + 1, 0, nx - 1) * ny + clamp(Math.floor(y[i] / h) + 1, 0, ny - 1);
      if (CT[c] === AIR) CT[c] = FLUID;
    }
    splat(U, DU, vx, 0, h * 0.5);
    splat(V, DV, vy, h * 0.5, 0);
    for (let c = 0; c < U.length; c++) { if (DU[c] > 0) U[c] /= DU[c]; if (DV[c] > 0) V[c] /= DV[c]; }
    // nothing flows through a wall
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      const c = i * ny + j, solid = CT[c] === SOLID;
      if (solid || (i > 0 && CT[c - ny] === SOLID)) U[c] = 0;
      if (solid || (j > 0 && CT[c - 1] === SOLID)) V[c] = 0;
    }
  }

  // Spread one velocity component onto the grid with bilinear weights.
  // (ox, oy) is where that component lives inside a cell.
  function splat(F, D, vel, ox, oy) {
    const inv = 1 / h;
    for (let k = 0; k < nAct; k++) {
      const i = act[k];
      if (y[i] < 0) continue;
      const gx = clamp(x[i] + h, h, (nx - 1) * h) - ox, gy = clamp(y[i] + h, h, (ny - 1) * h) - oy;
      const x0 = Math.min((gx * inv) | 0, nx - 2), y0 = Math.min((gy * inv) | 0, ny - 2);
      const tx = gx * inv - x0, ty = gy * inv - y0, sx = 1 - tx, sy = 1 - ty;
      const x1 = Math.min(x0 + 1, nx - 2), y1 = Math.min(y0 + 1, ny - 2);
      const v = vel[i];
      let c = x0 * ny + y0, w = sx * sy; F[c] += v * w; D[c] += w;
      c = x1 * ny + y0; w = tx * sy; F[c] += v * w; D[c] += w;
      c = x1 * ny + y1; w = tx * ty; F[c] += v * w; D[c] += w;
      c = x0 * ny + y1; w = sx * ty; F[c] += v * w; D[c] += w;
    }
  }

  // How tightly packed each cell is, to push apart where cats have bunched up.
  function density() {
    DEN.fill(0);
    const inv = 1 / h, hh = h * 0.5;
    for (let k = 0; k < nAct; k++) {
      const i = act[k];
      if (y[i] < 0) continue;
      const gx = clamp(x[i] + h, h, (nx - 1) * h) - hh, gy = clamp(y[i] + h, h, (ny - 1) * h) - hh;
      const x0 = (gx * inv) | 0, y0 = (gy * inv) | 0;
      const tx = gx * inv - x0, ty = gy * inv - y0, sx = 1 - tx, sy = 1 - ty;
      const x1 = Math.min(x0 + 1, nx - 2), y1 = Math.min(y0 + 1, ny - 2);
      DEN[x0 * ny + y0] += sx * sy; DEN[x1 * ny + y0] += tx * sy;
      DEN[x1 * ny + y1] += tx * ty; DEN[x0 * ny + y1] += sx * ty;
    }
  }

  // Make the flow incompressible: whatever flows into a cell must flow out.
  function solve() {
    for (let it = 0; it < PRESSURE_ITERS; it++) {
      for (let i = 1; i < nx - 1; i++) {
        for (let j = 1; j < ny - 1; j++) {
          const c = i * ny + j;
          if (CT[c] !== FLUID) continue;
          const sx0 = S[c - ny], sx1 = S[c + ny], sy0 = S[c - 1], sy1 = S[c + 1];
          const s = sx0 + sx1 + sy0 + sy1;
          if (s === 0) continue;
          let div = U[c + ny] - U[c] + V[c + 1] - V[c];
          const squeeze = DEN[c] - restDen;
          if (squeeze > 0) div -= squeeze * h * 3;    // bunched up: push outward
          const p = (-div / s) * OVER_RELAX;
          U[c] -= sx0 * p; U[c + ny] += sx1 * p;
          V[c] -= sy0 * p; V[c + 1] += sy1 * p;
        }
      }
    }
  }

  // Read velocities back from the grid: a mix of the grid's velocity (smooth,
  // calm) and the cat's own plus the grid's change (lively).
  function fromGrid(F, P, vel, ox, oy, off) {
    const inv = 1 / h;
    for (let k = 0; k < nAct; k++) {
      const i = act[k];
      if (y[i] < 0) continue;
      const gx = clamp(x[i] + h, h, (nx - 1) * h) - ox, gy = clamp(y[i] + h, h, (ny - 1) * h) - oy;
      const x0 = Math.min((gx * inv) | 0, nx - 2), y0 = Math.min((gy * inv) | 0, ny - 2);
      const tx = gx * inv - x0, ty = gy * inv - y0, sx = 1 - tx, sy = 1 - ty;
      const x1 = Math.min(x0 + 1, nx - 2), y1 = Math.min(y0 + 1, ny - 2);
      const c0 = x0 * ny + y0, c1 = x1 * ny + y0, c2 = x1 * ny + y1, c3 = x0 * ny + y1;
      const v0 = CT[c0] === FLUID || CT[c0 - off] === FLUID ? 1 : 0;
      const v1 = CT[c1] === FLUID || CT[c1 - off] === FLUID ? 1 : 0;
      const v2 = CT[c2] === FLUID || CT[c2 - off] === FLUID ? 1 : 0;
      const v3 = CT[c3] === FLUID || CT[c3 - off] === FLUID ? 1 : 0;
      // (only faces that touch liquid count: the still air inside a wall would
      // act like friction and make cats cling to it)
      const w0 = v0 * sx * sy, w1 = v1 * tx * sy, w2 = v2 * tx * ty, w3 = v3 * sx * ty;
      const w = w0 + w1 + w2 + w3;
      if (w <= 0) continue;
      const pic = (w0 * F[c0] + w1 * F[c1] + w2 * F[c2] + w3 * F[c3]) / w;
      const change = (w0 * (F[c0] - P[c0]) + w1 * (F[c1] - P[c1]) + w2 * (F[c2] - P[c2]) + w3 * (F[c3] - P[c3])) / w;
      vel[i] = (1 - FLIP) * pic + FLIP * (vel[i] + change);
    }
  }

  function step(now) {
    const dt = STEP, grow = 1 - Math.exp(-GROW * dt), drag = Math.exp(-DRAG * dt);

    // 1. ease sizes, fall, move
    for (let i = 0; i < n; i++) {
      if (held[i]) continue;
      r[i] += (tr[i] - r[i]) * grow;
      vy[i] += GRAVITY * dt;
      x[i] += vx[i] * dt;
      y[i] += vy[i] * dt;
    }

    // 2. keep cats from overlapping, and inside the box
    sortCats();
    if (nAct > 1) pushApart();
    if (now - ptr.t > 40) { ptr.vx *= 0.8; ptr.vy *= 0.8; }   // the hand has stopped
    sweep(now);
    walls();

    // 3. the fluid: velocities to the grid, made incompressible, and back
    if (nAct > 1) {
      toGrid();
      density();
      PU.set(U); PV.set(V);
      solve();
      fromGrid(U, PU, vx, 0, h * 0.5, ny);
      fromGrid(V, PV, vy, h * 0.5, 0, 1);
    }

    // 4. calm down, cap speed; cats tumble lazily with the flow
    for (let k = 0; k < nAct; k++) {
      const i = act[k];
      let a = vx[i] * drag, b = vy[i] * drag;
      const sp = Math.hypot(a, b);
      if (sp > MAX_SPEED) { a *= MAX_SPEED / sp; b *= MAX_SPEED / sp; }
      vx[i] = a; vy[i] = b;
      const want = clamp(a / (Math.max(r[i], 1) * 3), -3, 3);
      va[i] += (want - va[i]) * Math.min(1, 3 * dt);
      ang[i] += va[i] * dt;
    }
  }

  // Tiny cats are copied pixel by pixel into one image at CSS-pixel size
  // (thousands of drawImage calls would be too slow); bigger ones are stamped.
  const tinyCanvas = document.createElement('canvas');
  const tctx = tinyCanvas.getContext('2d');
  let pixels = null, lastTop = 0;
  function draw() {
    const cw = canvas.width, ch = canvas.height;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, cw, ch);

    let anyTiny = false, minY = H;
    for (let i = 0; i < n; i++) {
      if (held[i] || r[i] * 2 > TINY) continue;
      anyTiny = true;
      if (y[i] - r[i] < minY) minY = y[i] - r[i];
    }
    if (anyTiny) {
      const tw = Math.ceil(W), th = Math.ceil(H);
      if (!pixels || pixels.width !== tw || pixels.height !== th) {
        tinyCanvas.width = tw; tinyCanvas.height = th;
        pixels = tctx.createImageData(tw, th);
        lastTop = 0;
      }
      // only the rows the cats are in (and were in last frame) need work
      const rowTop = clamp(Math.floor(minY) - 2, 0, th);
      const from = Math.min(rowTop, lastTop);
      lastTop = rowTop;
      const out = pixels.data;
      out.fill(0, from * tw * 4);
      for (let i = 0; i < n; i++) {
        if (held[i]) continue;
        const d = r[i] * 2;
        if (d > TINY || d < 0.6) continue;
        const Sz = Math.max(2, Math.round(d)), src = tinySprite(emoji[i], hue[i], Sz);
        const sx = Math.round(x[i] - Sz / 2), sy = Math.round(y[i] - Sz / 2);
        for (let v = 0; v < Sz; v++) {
          const yy = sy + v;
          if (yy < 0 || yy >= th) continue;
          for (let u = 0; u < Sz; u++) {
            const xx = sx + u;
            if (xx < 0 || xx >= tw) continue;
            const s = (v * Sz + u) * 4, a = src[s + 3];
            if (a < 40) continue;
            const o = (yy * tw + xx) * 4;
            if (a > 150 || out[o + 3] === 0) { out[o] = src[s]; out[o + 1] = src[s + 1]; out[o + 2] = src[s + 2]; out[o + 3] = a; }
          }
        }
      }
      tctx.putImageData(pixels, 0, 0, 0, from, tw, th - from);
      ctx.drawImage(tinyCanvas, 0, 0, cw, ch);
    }

    let rotated = false;
    for (let i = 0; i < n; i++) {
      if (held[i]) continue;
      const ri = r[i];
      if (ri * 2 <= TINY || y[i] < -ri) continue;
      const d = ri * 2 * dpr;
      const img = sprite(emoji[i], hue[i], d);
      if (d < 12) {                                    // too small to see turning: skip the rotation
        if (rotated) { ctx.setTransform(1, 0, 0, 1, 0, 0); rotated = false; }
        ctx.drawImage(img, x[i] * dpr - d / 2, y[i] * dpr - d / 2, d, d);
      } else {
        const k = d / img.width, c = Math.cos(ang[i]) * k, s = Math.sin(ang[i]) * k;
        ctx.setTransform(c, s, -s, c, x[i] * dpr, y[i] * dpr);
        ctx.drawImage(img, -img.width / 2, -img.height / 2);
        rotated = true;
      }
    }
  }

  // ---- loop: only while the box is on screen
  let running = false, raf = 0, last = 0, acc = 0;
  function frame(now) {
    raf = requestAnimationFrame(frame);
    acc += Math.min(MAX_STEPS * STEP, (now - last) / 1000);
    last = now;
    let stepped = false;
    while (acc >= STEP) { step(now); acc -= STEP; stepped = true; }
    // on a fast screen some frames fall between steps: the cursor still clears its way
    if (!stepped && ptr.path.length > 1) { sweep(now); walls(); }
    draw();
  }
  new IntersectionObserver(([e]) => {
    if (e.isIntersecting && !running) { running = true; last = performance.now(); raf = requestAnimationFrame(frame); }
    else if (!e.isIntersecting && running) { running = false; cancelAnimationFrame(raf); }
  }).observe(box);

  new ResizeObserver(() => {
    W = box.clientWidth; H = box.clientHeight;
    resizeCanvas();
    fit();
    if (!running) draw();
  }).observe(box);

  // ---- the buddy box find: swap the cats for your buddies (or back)
  function reskin() {
    const owned = readBuddy().owned || {};
    const mine = hasCosmetic('buddybox') ? PETS.filter((p) => owned[p.id] > 0) : [];
    const next = mine.length ? mine : null;
    if ((next ? next.map((p) => p.id).join() : '') === (skin ? skin.map((p) => p.id).join() : '')) return;
    skin = next;
    sprites.clear();
    tinies.length = 0;
    if (!running) draw();
  }
  reskin();
  onTrips(reskin);
  document.addEventListener('buddy:change', reskin);
  addEventListener('storage', (e) => { if (e.key === 'buddy') reskin(); });

  // ---- the slider sets how many cats; their size follows
  return {
    get count() { return n; },
    setCount(want) {
      want = clamp(Math.round(want), 1, MAX_CATS);
      while (n < want) addLive();
      n = want;                      // the newest cats leave first
      fit();
      countEl.textContent = n.toLocaleString('en-US');
      if (!running) { for (let i = 0; i < n; i++) r[i] = tr[i]; draw(); }
    },
  };
}
