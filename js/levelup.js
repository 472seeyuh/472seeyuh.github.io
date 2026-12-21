// The level-up celebration. Deliberately too much, and more of it each tier:
//
//   lv 2  a ripple of pixel blocks around the buddy, a burst of confetti,
//         a banner across the screen
//   lv 3  + the ripple reaches further, sparkles, the particle shape jolts
//   lv 4  + a second ripple, the page shakes, the cats get thrown up
//   lv 5  + ripples cover the whole screen, confetti rains from the top,
//         a "max" stamp lands on the banner
//
// It all sits on one canvas laid over the page (clicks go straight through)
// plus one banner element, both removed when it's done. Escape skips it.
// With "reduce motion" only the banner shows, still.

import { TIERS, MAX_LEVEL } from './progress.js';

const reduced = matchMedia('(prefers-reduced-motion: reduce)');

// how far the block ripple reaches, as a share of the screen's diagonal
const REACH = [0, 0, 0.45, 0.8, 1.2, 1.6];
const CONFETTI = [0, 0, 140, 260, 420, 700];
const SHAKE = [0, 0, 0, 4, 8, 14];          // px
const HOLD = [0, 0, 2400, 2700, 3000, 3800]; // ms the banner stays up

let current = null;

const hex = (h) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(h || '');
  const n = m ? parseInt(m[1], 16) : 0xff4d1a;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const rgb = (c, a = 1) => `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${a})`;
const esc = (s) => String(s).replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);

// level: the new level; x, y: where the buddy is on screen; color: its tint
// (#rrggbb); name: what you call it; gained: [{ name, about }] perks it got
export function celebrate({ level, x, y, color, name, gained = [] }) {
  if (current) current.stop();
  level = Math.max(2, Math.min(MAX_LEVEL, level));
  const still = reduced.matches;
  const c = hex(color);
  const root = document.documentElement;
  const dark = root.dataset.theme !== 'light';
  const fg = dark ? [232, 232, 227] : [23, 23, 28];
  const bright = mix(c, [255, 255, 255], 0.45);
  const deep = mix(c, [0, 0, 0], 0.35);
  const palette = [c, c, c, bright, deep, fg];

  // ---- the banner
  const tier = TIERS[level - 1];
  const banner = document.createElement('div');
  banner.className = `lvup lvup-${level}`;
  banner.setAttribute('role', 'status');
  banner.style.setProperty('--c', color);
  // text on a block of the color: dark on light colors, light on dark ones
  banner.style.setProperty('--on', (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255 > 0.5 ? '#0b0b0c' : '#f6f6f5');
  banner.innerHTML = `
    <div class="lvup-band">
      <p class="lvup-kicker mono">${esc(name)} levelled up</p>
      <p class="lvup-big"><span class="lvup-lv">lv</span><span class="lvup-roll" aria-hidden="true"><span>${level - 1}</span><span>${level}</span></span><span class="lvup-sr">${level}</span></p>
      <p class="lvup-tier mono">tier ${level} of ${MAX_LEVEL} · <b>${esc(tier.name)}</b></p>
      <ol class="lvup-pips" aria-hidden="true">${TIERS.map((t, i) => `<li class="${i < level - 1 ? 'on' : i === level - 1 ? 'new' : ''}"><span>${esc(t.name)}</span></li>`).join('')}</ol>
      <ul class="lvup-perks mono">${gained.map((k) => `<li><b>+ ${esc(k.name)}</b> ${esc(k.about)}</li>`).join('')}</ul>
      ${level === MAX_LEVEL ? '<p class="lvup-stamp mono" aria-hidden="true">max</p>' : ''}
    </div>`;
  document.body.append(banner);

  // ---- the canvas
  let canvas = null, g = null, W = 0, H = 0;
  if (!still) {
    canvas = document.createElement('canvas');
    canvas.className = 'lvup-fx';
    canvas.setAttribute('aria-hidden', 'true');
    W = canvas.width = innerWidth;
    H = canvas.height = innerHeight;
    g = canvas.getContext('2d');
    document.body.append(canvas);
  }

  // ripples: squares of pixels that pop up as a ring passes them, then shrink
  const BLOCK = 18;
  const diag = Math.hypot(Math.max(x, W - x), Math.max(y, H - y));
  const waves = [{ at: 0, reach: REACH[level] * diag, color: c, speed: 1.5 }];
  if (level >= 4) waves.push({ at: 220, reach: REACH[level] * diag, color: fg, speed: 1.2 });
  if (level >= 5) waves.push({ at: 520, reach: REACH[level] * diag, color: bright, speed: 1.9 });
  const TRAIL = 170;

  // confetti: flat squares that flutter as they turn
  const bits = [];
  const throwBits = (n, fromTop) => {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = (fromTop ? 0 : 260 + Math.random() * 520) * (0.7 + level * 0.12);
      bits.push({
        x: fromTop ? Math.random() * W : x, y: fromTop ? -10 - Math.random() * 40 : y,
        vx: fromTop ? (Math.random() - 0.5) * 60 : Math.cos(a) * sp,
        vy: fromTop ? 120 + Math.random() * 180 : Math.sin(a) * sp - 260,
        s: 3 + Math.floor(Math.random() * (level + 3)),
        ph: Math.random() * 6, spin: 4 + Math.random() * 10,
        col: palette[(Math.random() * palette.length) | 0],
      });
    }
  };
  // sparkles: little pixel plus-signs that blink on and off
  const sparks = [];

  let shook = null;
  if (!still && SHAKE[level]) {
    const a = SHAKE[level], frames = [];
    for (let i = 0; i < 10; i++) {
      const k = 1 - i / 10;
      frames.push({ transform: `translate(${((Math.random() - 0.5) * 2 * a * k).toFixed(1)}px, ${((Math.random() - 0.5) * 2 * a * k).toFixed(1)}px)` });
    }
    frames.push({ transform: 'none' });
    shook = [...document.querySelectorAll('main, .bar')].map((el) => el.animate(frames, { duration: 260 + level * 90, easing: 'linear' }));
  }

  // the rest of the page joins in (particles.js and cats.js listen)
  document.dispatchEvent(new CustomEvent('buddy:levelup', { detail: { level, x, y, color } }));

  const start = performance.now();
  let last = start, raf = 0, rained = 0, burst = false, gone = false;
  const hold = HOLD[level];
  const end = hold + 2600;

  function frame(now) {
    const t = now - start, dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!burst && t > 60) { burst = true; throwBits(CONFETTI[level], false); }
    if (level >= 5 && t > 300 && t < 2800 && rained < 520) { throwBits(6, true); rained += 6; }
    if (level >= 3 && t < hold && Math.random() < 0.12 * level) {
      const r = 40 + Math.random() * REACH[level] * diag * 0.7, a = Math.random() * Math.PI * 2;
      sparks.push({ x: x + Math.cos(a) * r, y: y + Math.sin(a) * r, born: t, life: 380 + Math.random() * 300, col: Math.random() < 0.5 ? bright : fg });
    }
    g.clearRect(0, 0, W, H);

    // ripples
    for (const w of waves) {
      const R = (t - w.at) * w.speed;
      if (R <= 0 || R - TRAIL > w.reach) continue;
      const lo = Math.max(0, R - TRAIL), hi = Math.min(R, w.reach);
      const c0 = Math.max(0, Math.floor((x - hi) / BLOCK)), c1 = Math.min(Math.ceil(W / BLOCK), Math.ceil((x + hi) / BLOCK));
      const r0 = Math.max(0, Math.floor((y - hi) / BLOCK)), r1 = Math.min(Math.ceil(H / BLOCK), Math.ceil((y + hi) / BLOCK));
      g.fillStyle = rgb(w.color, 0.9);
      for (let cy = r0; cy < r1; cy++) {
        for (let cx = c0; cx < c1; cx++) {
          const bx = cx * BLOCK + BLOCK / 2, by = cy * BLOCK + BLOCK / 2;
          const d = Math.hypot(bx - x, by - y);
          if (d < lo || d > hi) continue;
          // full size right at the ring, shrinking in 3px steps behind it
          const s = Math.round(((1 - (R - d) / TRAIL) * (BLOCK - 2)) / 3) * 3;
          if (s > 0) g.fillRect(bx - s / 2, by - s / 2, s, s);
        }
      }
      // a thin pixel ring just ahead of the blocks
      g.fillStyle = rgb(fg, 0.85);
      const ring = R + 14, steps = Math.max(24, (ring * Math.PI * 2) / 9);
      if (ring < w.reach + TRAIL) {
        for (let i = 0; i < steps; i++) {
          const a = (i / steps) * Math.PI * 2;
          g.fillRect(Math.round((x + Math.cos(a) * ring) / 3) * 3, Math.round((y + Math.sin(a) * ring) / 3) * 3, 3, 3);
        }
      }
    }

    // confetti
    for (let i = bits.length - 1; i >= 0; i--) {
      const b = bits[i];
      b.vy += 900 * dt * (b.vy > 0 ? 0.5 : 1);
      b.vx *= Math.exp(-dt * 1.6);
      b.vy = Math.min(b.vy, 420);
      b.x += b.vx * dt; b.y += b.vy * dt; b.ph += b.spin * dt;
      if (b.y > H + 20) { bits.splice(i, 1); continue; }
      const w = Math.max(1, Math.round(Math.abs(Math.cos(b.ph)) * b.s));
      g.fillStyle = rgb(b.col);
      g.fillRect(Math.round(b.x - w / 2), Math.round(b.y), w, b.s);
    }

    // sparkles
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i], k = (t - s.born) / s.life;
      if (k >= 1) { sparks.splice(i, 1); continue; }
      const arm = [0, 1, 2, 2, 1][Math.floor(k * 5)] * 3;
      g.fillStyle = rgb(s.col);
      g.fillRect(Math.round(s.x) - 1.5, Math.round(s.y) - 1.5 - arm, 3, 3 + arm * 2);
      g.fillRect(Math.round(s.x) - 1.5 - arm, Math.round(s.y) - 1.5, 3 + arm * 2, 3);
    }

    if (t > hold) leave();
    if (t < end || bits.length) raf = requestAnimationFrame(frame);
    else stop();
  }

  function leave() {
    if (gone) return;
    gone = true;
    banner.classList.add('is-leaving');
    setTimeout(() => banner.remove(), still ? 0 : 420);
  }
  function stop() {
    cancelAnimationFrame(raf);
    clearTimeout(timer);
    removeEventListener('keydown', onKey);
    shook?.forEach((a) => a.cancel());
    canvas?.remove();
    banner.remove();
    if (current === api) current = null;
  }
  const onKey = (e) => { if (e.key === 'Escape') stop(); };
  addEventListener('keydown', onKey);

  let timer = 0;
  if (still) timer = setTimeout(stop, hold + 800);
  else raf = requestAnimationFrame(frame);
  const api = { stop };
  current = api;
  return api;
}
