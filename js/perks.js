// The "dust" tint perk (a level 20 tint): specks of pixel dust in the tint
// color drift slowly up the page, swaying a little. One canvas fixed over the
// page that you click straight through. Off with "reduce motion".

import { cssColor, onColorChange } from './colors.js';

const COUNT = 36;          // specks on a 1440px-wide screen; fewer on smaller ones
const RISE = [7, 18];      // px per second

export function initPerks() {
  const root = document.documentElement;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const canvas = document.createElement('canvas');
  canvas.className = 'perk-dust';
  canvas.setAttribute('aria-hidden', 'true');
  canvas.hidden = true;
  document.body.append(canvas);
  const ctx = canvas.getContext('2d');

  let specks = [], color = '', running = false, last = 0, W = 0, H = 0;
  const rand = (a, b) => a + Math.random() * (b - a);
  const speck = (anywhere) => ({
    x: rand(0, W), y: anywhere ? rand(0, H) : H + 4,
    size: Math.random() < 0.25 ? 3 : 2,
    rise: rand(...RISE), sway: rand(4, 14), phase: rand(0, Math.PI * 2),
    alpha: rand(0.35, 0.8),
  });
  function resize() {
    const dpr = Math.min(2, devicePixelRatio || 1);
    W = innerWidth; H = innerHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    canvas.style.width = `${W}px`; canvas.style.height = `${H}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = Math.round(COUNT * Math.min(1, W / 1440) + 8);
    specks = Array.from({ length: n }, () => speck(true));
  }
  function frame(now) {
    if (!running) return;
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = color;
    for (let i = 0; i < specks.length; i++) {
      const s = specks[i];
      s.y -= s.rise * dt;
      if (s.y < -4) specks[i] = speck(false);
      // snapped to whole pixels so they stay crisp, like the pets
      const x = Math.round(s.x + Math.sin(now / 1000 * 0.6 + s.phase) * s.sway);
      ctx.globalAlpha = s.alpha * Math.min(1, s.y / 80);   // fade out near the top
      ctx.fillRect(x, Math.round(s.y), s.size, s.size);
    }
    ctx.globalAlpha = 1;
  }
  function update() {
    const on = (root.dataset.tintPerks || '').split(' ').includes('dust') && !reduced.matches;
    canvas.hidden = !on;
    if (on) {
      color = cssColor('--tint').css;
      if (!running) {
        resize();
        running = true;
        last = performance.now();
        requestAnimationFrame(frame);
      }
    } else running = false;
  }
  onColorChange(update);
  reduced.addEventListener?.('change', update);
  addEventListener('resize', () => { if (running) resize(); });
  update();
}
