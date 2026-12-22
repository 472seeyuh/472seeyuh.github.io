// The sky behind the whole page.
//
//   dark   a night sky: a field of stars (a few tinted blue or warm), a
//          denser band of faint ones across it like the Milky Way, bright
//          stars that twinkle, and now and then a shooting star
//   light  a pale daytime sky: flat white clouds drifting slowly, and now
//          and then a plane drawing a contrail that widens and fades
//
// Finds from expeditions (js/trips.js) add to it: a pixel moon, rainbow
// comet tails, meteor showers and your buddy as a constellation at night; a
// hot-air balloon and a pixel rainbow by day.
//
// Stars and clouds drift a little as you scroll, so the sky feels far away.
// One canvas fixed behind everything. With "reduce motion" it's drawn once
// and stays still.
//
// The theme wipe (js/theme.js) inverts the page where the wave hasn't
// reached yet, so there the old sky is drawn with its colors pre-inverted:
// the veil turns it back into the old sky, and the new sky appears only
// where the wave has spread.

import { cssColor, onColorChange } from './colors.js';
import { wipeMask } from './theme.js';
import { petPixels } from './pets.js';
import { activeCosmetics, onTrips, shownPet } from './trips.js';

const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const NIGHT = [6, 10, 26];        // mixed into the dark theme's background
const DAY = [196, 222, 244];      // mixed into the light theme's background
const SHOOT_EVERY = [5000, 14000];  // ms between shooting stars
const PLANE_EVERY = [9000, 22000];  // ms between planes

const rand = (a, b) => a + Math.random() * (b - a);
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
const hsl = (h, s, l) => {
  const k = (n) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  return [0, 8, 4].map((n) => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1)))));
};
const RAINBOW = [[255, 92, 92], [255, 166, 72], [255, 222, 92], [104, 206, 118], [92, 158, 255], [168, 120, 240]];

// What the wipe's veil does (invert, then hue-rotate 180°), done ahead of
// time; doing it twice gives back the color, so the veil undoes it.
function flipColor([r, g, b]) {
  r = 255 - r; g = 255 - g; b = 255 - b;
  return [
    clamp(-0.574 * r + 1.43 * g + 0.144 * b),
    clamp(0.426 * r + 0.43 * g + 0.144 * b),
    clamp(0.426 * r + 1.43 * g - 0.856 * b),
  ];
}

export function initSky() {
  const canvas = document.createElement('canvas');
  canvas.className = 'sky';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.prepend(canvas);
  const g = canvas.getContext('2d');
  const buf = document.createElement('canvas');   // the old sky during a wipe
  const bg = buf.getContext('2d');
  let W = 0, H = 0, dpr = 1;

  // ---- what's in the sky, in 0..1 coordinates so a resize keeps it
  const stars = [];
  function makeStars() {
    stars.length = 0;
    const n = Math.round((innerWidth * innerHeight) / 2300);
    for (let i = 0; i < n; i++) {
      const tone = Math.random();
      stars.push({
        x: Math.random(), y: Math.random(),
        s: Math.random() < 0.08 ? 2 : 1,
        a: rand(0.25, 0.9),
        c: tone < 0.12 ? [190, 210, 255] : tone < 0.2 ? [255, 222, 184] : [235, 238, 245],
        tw: Math.random() < 0.07 ? rand(0.6, 2.2) : 0,   // twinkle speed, 0 = steady
        ph: rand(0, 6.28),
      });
    }
    // the band: faint stars bunched along a line across the sky
    for (let i = 0; i < n * 1.1; i++) {
      const t = Math.random(), off = (Math.random() + Math.random() + Math.random() - 1.5) * 0.12;
      stars.push({
        x: t, y: 0.15 + t * 0.6 + off, s: 1, a: rand(0.12, 0.45),
        c: [225, 230, 245], tw: 0, ph: 0,
      });
    }
  }
  const clouds = [];
  function makeClouds() {
    clouds.length = 0;
    const n = Math.max(4, Math.round(innerWidth / 260));
    for (let i = 0; i < n; i++) {
      const w = rand(110, 260), puffs = [];
      const k = 3 + Math.floor(Math.random() * 4);
      for (let j = 0; j < k; j++) {
        const px = (j / (k - 1) - 0.5) * w;
        const r = rand(0.22, 0.38) * w * (1 - Math.abs(px / w) * 0.9);
        puffs.push([px, -r * 0.55, r]);
      }
      clouds.push({ x: Math.random(), y: rand(0.05, 0.95), speed: rand(4, 10), w, puffs, depth: rand(0.5, 1) });
    }
  }

  // ---- colors per theme, read from the page (they follow the tint too)
  const palette = {};
  function readPalette() {
    const theme = document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
    const base = cssColor('--bg').rgba.slice(0, 3), fg = cssColor('--fg').rgba.slice(0, 3);
    const accent = cssColor('--accent').rgba.slice(0, 3);
    palette[theme] = theme === 'dark'
      ? { bg: mix(base, NIGHT, 0.55), fg, accent }
      : { bg: mix(base, DAY, 0.62), fg, accent, cloud: [255, 255, 255], shade: mix(mix(base, DAY, 0.62), [150, 170, 190], 0.18) };
    // the page behind the canvas gets the same color: a phone shows it above
    // and below, around its own bars. (Only when it changes: onColorChange
    // watches this style.)
    const sky = `rgb(${palette[theme].bg.map(Math.round).join(', ')})`, style = document.documentElement.style;
    if (style.getPropertyValue('--sky') !== sky) style.setProperty('--sky', sky);
    return theme;
  }

  // ---- things that come and go
  const shooting = [];
  const planes = [];
  let nextShoot = performance.now() + rand(1500, 5000), nextPlane = performance.now() + rand(3000, 8000);

  function spawnShootingStar(now) {
    const dir = Math.random() < 0.5 ? -1 : 1, ang = rand(0.25, 0.6);
    const sp = rand(700, 1100);
    shooting.push({
      x: rand(0.15, 0.85) * W, y: rand(0.02, 0.45) * H,
      vx: Math.cos(ang) * sp * dir, vy: Math.sin(ang) * sp,
      born: now, life: rand(700, 1100), tail: rand(140, 260),
    });
  }
  // the meteor shower find: a burst of shooting stars from one spot
  let nextShower = performance.now() + rand(8000, 16000);
  function spawnShower(now) {
    const dir = Math.random() < 0.5 ? -1 : 1, ang = rand(0.3, 0.55);
    const ox = rand(0.25, 0.75) * W, oy = rand(0.02, 0.2) * H;
    const n = 6 + Math.floor(Math.random() * 5);
    for (let i = 0; i < n; i++) {
      const a = ang + rand(-0.12, 0.12), sp = rand(800, 1200);
      shooting.push({
        x: ox + rand(-120, 120), y: oy + rand(-40, 60),
        vx: Math.cos(a) * sp * dir, vy: Math.sin(a) * sp,
        born: now + i * rand(90, 260), life: rand(600, 950), tail: rand(120, 220),
      });
    }
  }

  // ---- finds from expeditions
  let cos = new Set(activeCosmetics());
  // your buddy as a constellation: the outline of its sprite on a coarse
  // grid, a star on each outline cell and faint lines between neighbours
  let constellation = null;
  function buildConstellation() {
    constellation = null;
    const pet = shownPet();
    if (!pet) return;
    const { size, data } = petPixels(pet);
    const G = 9, cell = size / G, filled = [];
    for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) {
      let on = 0, all = 0;
      for (let y = Math.floor(j * cell); y < Math.floor((j + 1) * cell); y++)
        for (let x = Math.floor(i * cell); x < Math.floor((i + 1) * cell); x++) { all++; if (data[(y * size + x) * 4 + 3]) on++; }
      filled[j * G + i] = on / Math.max(1, all) > 0.4;
    }
    const at = (i, j) => i >= 0 && j >= 0 && i < G && j < G && filled[j * G + i];
    const edge = (i, j) => at(i, j) && (!at(i - 1, j) || !at(i + 1, j) || !at(i, j - 1) || !at(i, j + 1));
    // a steady wobble per star, so it looks placed by hand, not on a grid
    let seed = [...pet.id].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) >>> 0;
    const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
    const pts = new Map();
    for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) {
      if (edge(i, j)) pts.set(j * G + i, [(i + 0.5 + (rnd() - 0.5) * 0.5) / G, (j + 0.5 + (rnd() - 0.5) * 0.5) / G, rnd()]);
    }
    const lines = [];
    for (const [k] of pts) {
      const i = k % G, j = (k / G) | 0;
      for (const [di, dj] of [[1, 0], [0, 1], [1, 1], [-1, 1]]) {
        const n = (j + dj) * G + (i + di);
        if (pts.has(n) && i + di >= 0 && i + di < G) lines.push([k, n]);
      }
    }
    constellation = { pts, lines };
  }
  buildConstellation();
  const refreshFinds = () => { cos = new Set(activeCosmetics()); buildConstellation(); cache.rainbow = cache.rainbowFlip = null; kick(); };
  onTrips(refreshFinds);
  document.addEventListener('buddy:change', refreshFinds);
  addEventListener('storage', (e) => { if (e.key === 'buddy') refreshFinds(); });

  // a pixel crescent moon, P screen pixels to a moon pixel
  function drawMoon(ctx, C, x0, y0) {
    const P = 3, R = 10;
    for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
      if (i * i + j * j > R * R) continue;
      const di = i - 6, dj = j + 4;
      if (di * di + dj * dj <= R * R * 0.9) continue;   // the shadowed part
      const crater = (i === -6 && j === 2) || (i === -4 && j === 6) || (i === -7 && j === -3);
      ctx.fillStyle = C(crater ? [206, 200, 182] : [244, 238, 216]);
      ctx.fillRect(x0 + i * P, y0 + j * P, P, P);
    }
  }
  // a pixel hot-air balloon: striped envelope, ropes, a basket
  function drawBalloon(ctx, C, pal, x0, y0) {
    const P = 4, W2 = 7, H2 = 8;
    for (let j = -H2; j <= H2 + 2; j++) for (let i = -W2; i <= W2; i++) {
      const v = j > 0 ? j / (H2 + 2.6) : j / H2, u = i / (W2 + 0.5);
      if (u * u + v * v > 1) continue;
      const stripe = Math.abs(Math.round(i / 2)) % 2 === 0;
      ctx.fillStyle = C(stripe ? pal.accent : [250, 246, 236]);
      ctx.fillRect(x0 + i * P, y0 + j * P, P, P);
    }
    ctx.fillStyle = C([120, 90, 60]);
    ctx.fillRect(x0 - 2 * P, y0 + (H2 + 3) * P, 1, 3 * P);
    ctx.fillRect(x0 + 2 * P + P - 1, y0 + (H2 + 3) * P, 1, 3 * P);
    ctx.fillStyle = C([150, 104, 60]);
    ctx.fillRect(x0 - 2 * P, y0 + (H2 + 6) * P, 5 * P, 2 * P);
  }
  // a pixel rainbow arc, cached once per size
  function rainbowLayer(flip) {
    const key = flip ? 'rainbowFlip' : 'rainbow';
    if (cache[key]) return cache[key];
    const P = 4, R = Math.min(W * 0.34, H * 0.5), B = 2;   // band width in rainbow pixels
    const cols = Math.ceil((R * 2) / P), rows = Math.ceil(R / P);
    const c = document.createElement('canvas');
    c.width = cols; c.height = rows;
    const x = c.getContext('2d');
    const r0 = R / P;
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const d = Math.hypot(i + 0.5 - cols / 2, rows - (j + 0.5));
      const band = Math.floor((r0 - d) / B);
      if (band < 0 || band >= RAINBOW.length) continue;
      const col = flip ? flipColor(RAINBOW[band]) : RAINBOW[band];
      x.fillStyle = `rgb(${col[0]}, ${col[1]}, ${col[2]})`;
      x.fillRect(i, j, 1, 1);
    }
    cache[key] = { canvas: c, w: cols * P, h: rows * P };
    return cache[key];
  }

  function spawnPlane(now) {
    const dir = Math.random() < 0.5 ? -1 : 1;
    const y = rand(0.08, 0.55) * H, slope = rand(-0.12, 0.12);
    planes.push({
      x0: dir > 0 ? -20 : W + 20, y0: y, vx: dir * rand(55, 85), vy: dir * rand(55, 85) * slope,
      born: now, trail: [],
    });
  }

  // ---- drawing
  // Stars that don't twinkle go on a cached layer, redrawn only on resize or
  // a color change, once plain and once flipped (for under the wipe's veil).
  const cache = { plain: null, flipped: null, rainbow: null, rainbowFlip: null };
  function starLayer(flip) {
    const key = flip ? 'flipped' : 'plain';
    if (cache[key]) return cache[key];
    const c = document.createElement('canvas');
    c.width = canvas.width; c.height = canvas.height;
    const x = c.getContext('2d');
    x.scale(dpr, dpr);
    for (const s of stars) {
      if (s.tw) continue;
      const col = flip ? flipColor(s.c) : s.c;
      x.fillStyle = `rgba(${col[0]}, ${col[1]}, ${col[2]}, ${s.a})`;
      x.fillRect(Math.round(s.x * W), Math.round(s.y * H), s.s, s.s);
    }
    cache[key] = c;
    return c;
  }

  // the sky drawn into ctx for a theme; flip = pre-inverted for the veil
  function drawSky(ctx, theme, flip, now) {
    const pal = palette[theme];
    if (!pal) return;
    const C = (rgb, a = 1) => { const c = flip ? flipColor(rgb) : rgb; return `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${a})`; };
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = C(pal.bg);
    ctx.fillRect(0, 0, W, H);
    const t = reduced.matches ? 0 : now / 1000;

    if (theme === 'dark') {
      // stars, drifting up slowly as you scroll down
      const oy = (scrollY * 0.04) % H;
      const layer = starLayer(flip);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(layer, 0, -oy * dpr);
      ctx.drawImage(layer, 0, (H - oy) * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      for (const s of stars) {
        if (!s.tw) continue;
        const k = 0.55 + 0.45 * Math.sin(t * s.tw + s.ph);
        let y = s.y * H - oy;
        if (y < 0) y += H;
        const x = Math.round(s.x * W);
        ctx.fillStyle = C(s.c, Math.min(1, s.a + 0.25) * k);
        ctx.fillRect(x, Math.round(y), 2, 2);
        // the brightest flash a small cross
        if (k > 0.92) {
          ctx.fillStyle = C(s.c, (k - 0.92) * 8);
          ctx.fillRect(x - 2, Math.round(y), 6, 2);
          ctx.fillRect(x, Math.round(y) - 2, 2, 6);
        }
      }
      // finds: the moon, and your buddy in the stars
      if (cos.has('moon')) drawMoon(ctx, C, Math.round(W * 0.84), Math.round(H * 0.2 - Math.min(scrollY * 0.02, 80)));
      if (cos.has('constellation') && constellation) {
        const S = Math.min(W, H) * 0.3, x0 = W * 0.08, y0 = H * 0.12 - Math.min(scrollY * 0.03, 120);
        ctx.strokeStyle = C([190, 206, 255], 0.22);
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (const [a, b] of constellation.lines) {
          const p = constellation.pts.get(a), q = constellation.pts.get(b);
          ctx.moveTo(x0 + p[0] * S, y0 + p[1] * S); ctx.lineTo(x0 + q[0] * S, y0 + q[1] * S);
        }
        ctx.stroke();
        for (const [, p] of constellation.pts) {
          const k = 0.7 + 0.3 * Math.sin(t * (0.8 + p[2]) + p[2] * 9);
          ctx.fillStyle = C([236, 240, 255], k);
          ctx.fillRect(Math.round(x0 + p[0] * S) - 1, Math.round(y0 + p[1] * S) - 1, 3, 3);
        }
      }
      // shooting stars: a bright head and a tail that fades behind it
      const comets = cos.has('comets');
      for (const s of shooting) {
        const age = (now - s.born) / s.life;
        if (age < 0 || age > 1) continue;
        const fade = age < 0.15 ? age / 0.15 : 1 - (age - 0.15) / 0.85;
        const hx = s.x + s.vx * (now - s.born) / 1000, hy = s.y + s.vy * (now - s.born) / 1000;
        const len = Math.hypot(s.vx, s.vy), ux = s.vx / len, uy = s.vy / len;
        const steps = 14;
        for (let i = 0; i < steps; i++) {
          const a = (1 - i / steps) * fade;
          ctx.strokeStyle = C(comets ? hsl((s.born / 7 + i * 22) % 360, 0.9, 0.68) : [235, 240, 255], a * 0.9);
          ctx.lineWidth = 1.6 * (1 - i / steps) + 0.4;
          ctx.beginPath();
          ctx.moveTo(hx - ux * s.tail * (i / steps), hy - uy * s.tail * (i / steps));
          ctx.lineTo(hx - ux * s.tail * ((i + 1) / steps), hy - uy * s.tail * ((i + 1) / steps));
          ctx.stroke();
        }
        ctx.fillStyle = C([255, 255, 255], fade);
        ctx.fillRect(hx - 1.5, hy - 1.5, 3, 3);
      }
    } else {
      const oy = scrollY * 0.06;
      if (cos.has('rainbow')) {
        const rb = rainbowLayer(flip);
        ctx.globalAlpha = 0.26;
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(rb.canvas, Math.round(W * 0.72 - rb.w / 2), Math.round(H - rb.h + Math.min(oy * 0.4, 120)), rb.w, rb.h);
        ctx.globalAlpha = 1;
      }
      // clouds: flat white puffs with a slightly darker underside, drifting right
      for (const c of clouds) {
        const span = W + c.w * 2;
        const cx = (((c.x * span + t * c.speed * c.depth) % span) + span) % span - c.w;
        let cy = (c.y * H - oy * c.depth) % (H + 120);
        if (cy < -60) cy += H + 120;
        // cut flat along the bottom, like fair-weather clouds
        ctx.save();
        ctx.beginPath(); ctx.rect(cx - c.w, cy - c.w, c.w * 2, c.w + 6); ctx.clip();
        ctx.fillStyle = C(pal.shade, 0.9);
        for (const [px, py, r] of c.puffs) { ctx.beginPath(); ctx.arc(cx + px, cy + py + 5, r, 0, Math.PI * 2); ctx.fill(); }
        ctx.fillStyle = C(pal.cloud, 0.95);
        for (const [px, py, r] of c.puffs) { ctx.beginPath(); ctx.arc(cx + px, cy + py, r, 0, Math.PI * 2); ctx.fill(); }
        ctx.restore();
      }
      if (cos.has('balloon')) {
        const span = W + 160;
        // by the clock, not the page's age, so it's somewhere new each visit (and still with reduce motion)
        const bt = reduced.matches ? 30 : Date.now() / 1000;
        const bx = ((bt * 9) % span) - 80, by = H * 0.32 + Math.sin(t * 0.5) * 10 - oy * 0.8;
        drawBalloon(ctx, C, pal, Math.round(bx), Math.round(by));
      }
      // planes: a tiny dark dot drawing a white trail that spreads and fades
      for (const p of planes) {
        for (let i = 1; i < p.trail.length; i++) {
          const [x0, y0, b0] = p.trail[i - 1], [x1, y1] = p.trail[i];
          const age = (now - b0) / 14000;
          if (age > 1) continue;
          ctx.strokeStyle = C([255, 255, 255], 0.95 * (1 - age));
          ctx.lineWidth = 1.5 + age * 9;
          ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
        }
        const head = p.trail[p.trail.length - 1];
        if (head && head[0] > -20 && head[0] < W + 20) {
          ctx.fillStyle = C(pal.fg, 0.55);
          ctx.fillRect(head[0] - 1.5, head[1] - 1, 3, 2);
        }
      }
    }
  }

  // ---- the loop
  let theme = readPalette(), oldTheme = null, raf = 0;
  function frame(now) {
    raf = 0;
    // shooting stars and planes come and go (only while it's their theme)
    if (!reduced.matches) {
      if (theme === 'dark' && now > nextShoot) { spawnShootingStar(now); nextShoot = now + rand(...SHOOT_EVERY); }
      if (theme === 'dark' && cos.has('shower') && now > nextShower) { spawnShower(now); nextShower = now + rand(40000, 80000); }
      if (theme === 'light' && now > nextPlane) { spawnPlane(now); nextPlane = now + rand(...PLANE_EVERY); }
      for (let i = shooting.length - 1; i >= 0; i--) if (now - shooting[i].born > shooting[i].life) shooting.splice(i, 1);
      for (let i = planes.length - 1; i >= 0; i--) {
        const p = planes[i], s = (now - p.born) / 1000;
        const x = p.x0 + p.vx * s, y = p.y0 + p.vy * s;
        const last = p.trail[p.trail.length - 1];
        if (!last || Math.hypot(x - last[0], y - last[1]) > 6) p.trail.push([x, y, now]);
        const gone = (x < -40 || x > W + 40) && now - p.trail[p.trail.length - 1][2] > 14000;
        if (gone || s > 120) planes.splice(i, 1);
      }
    }

    drawSky(g, theme, false, now);
    // mid-wipe: the old sky, pre-inverted, wherever the wave hasn't reached
    const mask = oldTheme && wipeMask();
    if (mask) {
      bg.setTransform(1, 0, 0, 1, 0, 0);
      bg.globalCompositeOperation = 'source-over';
      bg.clearRect(0, 0, buf.width, buf.height);
      drawSky(bg, oldTheme, true, now);
      if (mask.drawn) {
        bg.setTransform(1, 0, 0, 1, 0, 0);
        bg.globalCompositeOperation = 'destination-in';
        bg.imageSmoothingEnabled = true;
        bg.drawImage(mask.canvas, 0, 0, buf.width, buf.height);
        bg.globalCompositeOperation = 'source-over';
      }
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.drawImage(buf, 0, 0);
    } else if (oldTheme) {
      oldTheme = null;   // the wipe is over
    }
    if (!reduced.matches || oldTheme) raf = requestAnimationFrame(frame);
  }
  const kick = () => { if (!raf) raf = requestAnimationFrame(frame); };

  function size() {
    dpr = Math.min(1.5, devicePixelRatio || 1);
    W = innerWidth; H = innerHeight;
    canvas.width = buf.width = Math.round(W * dpr);
    canvas.height = buf.height = Math.round(H * dpr);
    cache.plain = cache.flipped = cache.rainbow = cache.rainbowFlip = null;
  }
  size(); makeStars(); makeClouds();
  let lastW = innerWidth;
  addEventListener('resize', () => {
    size();
    // phones resize as the address bar hides; only remake the sky on real changes
    if (Math.abs(innerWidth - lastW) > 80) { makeStars(); makeClouds(); lastW = innerWidth; }
    kick();
  });
  addEventListener('scroll', kick, { passive: true });

  // a theme switch: remember the old sky for the wipe, read the new colors
  addEventListener('themechange', () => {
    const was = theme;
    theme = readPalette();
    if (was !== theme) { oldTheme = was; shooting.length = 0; planes.length = 0; }
    cache.plain = cache.flipped = null;
    kick();
  });
  // a tint change (or a theme set some other way): just reread the colors
  onColorChange(() => {
    const now = document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
    if (now !== theme) { oldTheme = null; theme = now; }
    readPalette();
    cache.plain = cache.flipped = null;
    kick();
  });
  reduced.addEventListener?.('change', kick);
  kick();
}
