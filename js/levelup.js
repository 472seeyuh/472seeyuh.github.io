// Levelling up: a burst of pixel sparks from the buddy, a few more each
// level. Drawn on a canvas laid over the page (clicks go straight through)
// and removed when the last spark fades. Nothing with "reduce motion".

import { MAX_LEVEL } from './progress.js';

const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const SPARKS = [0, 0, 14, 20, 28, 40];   // sparks thrown at each new level

const hex = (h) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(h || '');
  const n = m ? parseInt(m[1], 16) : 0xff4d1a;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const rgb = (c) => `rgb(${c[0]}, ${c[1]}, ${c[2]})`;

let canvas = null, g = null, sparks = [], raf = 0, last = 0;

// level: the new level; x, y: where the buddy is on screen; color: #rrggbb
export function sparkle({ level, x, y, color }) {
  if (reduced.matches) return;
  level = Math.max(2, Math.min(MAX_LEVEL, level));
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.className = 'lvup-fx';
    canvas.setAttribute('aria-hidden', 'true');
    canvas.width = innerWidth;
    canvas.height = innerHeight;
    g = canvas.getContext('2d');
    document.body.append(canvas);
  }
  const c = hex(color);
  const light = c.map((v) => Math.round(v + (255 - v) * 0.5));
  const n = SPARKS[level];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + Math.random() * 0.4;
    const sp = 140 + Math.random() * 220;
    sparks.push({
      x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 80,
      life: 0.5 + Math.random() * 0.5, age: 0,
      col: rgb(Math.random() < 0.35 ? light : c),
      // some are little plus-shaped twinkles that drift out slowly
      star: Math.random() < 0.3,
    });
  }
  if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); }
}

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  g.clearRect(0, 0, canvas.width, canvas.height);
  for (let i = sparks.length - 1; i >= 0; i--) {
    const s = sparks[i];
    s.age += dt;
    if (s.age >= s.life) { sparks.splice(i, 1); continue; }
    const k = s.age / s.life;
    g.fillStyle = s.col;
    if (s.star) {
      // blinks: dot, plus, bigger plus, plus, dot
      s.x += s.vx * dt * 0.35; s.y += s.vy * dt * 0.35;
      const arm = [0, 3, 6, 3, 0][Math.min(4, Math.floor(k * 5))];
      const px = Math.round(s.x / 3) * 3, py = Math.round(s.y / 3) * 3;
      g.fillRect(px - 1.5, py - 1.5 - arm, 3, 3 + arm * 2);
      g.fillRect(px - 1.5 - arm, py - 1.5, 3 + arm * 2, 3);
    } else {
      // flies out, slows and drops a little, shrinking halfway through
      s.vx *= Math.exp(-dt * 3);
      s.vy = s.vy * Math.exp(-dt * 3) + 260 * dt;
      s.x += s.vx * dt; s.y += s.vy * dt;
      const size = k < 0.5 ? 6 : 3;
      g.fillRect(Math.round(s.x / 3) * 3 - size / 2, Math.round(s.y / 3) * 3 - size / 2, size, size);
    }
  }
  if (sparks.length) raf = requestAnimationFrame(frame);
  else { raf = 0; canvas.remove(); canvas = null; }
}
