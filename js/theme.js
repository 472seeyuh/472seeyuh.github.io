// Light/dark toggle with a liquid wipe.
//
// How it works: the new theme is applied at once, so the page keeps running
// (no frozen snapshot). On top sits a "veil" that inverts whatever is behind
// it. The two themes are exact color opposites, so inside the veil the page
// looks like the old theme. Every frame we draw a low-resolution "metaball"
// field (a main puddle, fingers that shoot ahead of it, and stray droplets)
// into a small canvas and cut it out of the veil's mask, so the new theme
// spreads out like liquid. Scaled up, the low resolution gives soft edges.
//
// Inverting only fakes the old theme for greys: emojis, the rainbow
// pendulums and the pixel pets would come out in the wrong colors before
// the wave reached them. So while the wipe runs, those colored layers are
// lifted above the veil (html.theme-wiping in style.css), and anything that
// draws with theme colors can wait for the wave with whenWaveReaches().
// Small panels with colors of their own (the buddy dock) are lifted too,
// holding on to the old theme's colors until the wave reaches them.

const root = document.documentElement;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const DURATION = 1775; // ms
const SCALE = 5;       // screen pixels per mask pixel (bigger = softer edges, cheaper)

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const easeOut = (t) => 1 - Math.pow(1 - t, 3);
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

class Liquid {
  constructor(x, y) {
    this.w = Math.ceil(innerWidth / SCALE);
    this.h = Math.ceil(innerHeight / SCALE);
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.w;
    this.canvas.height = this.h;
    this.ctx = this.canvas.getContext('2d');
    this.img = this.ctx.createImageData(this.w, this.h);
    this.ox = x / SCALE;
    this.oy = y / SCALE;
    const far = Math.max(
      Math.hypot(this.ox, this.oy), Math.hypot(this.w - this.ox, this.oy),
      Math.hypot(this.ox, this.h - this.oy), Math.hypot(this.w - this.ox, this.h - this.oy)
    );
    this.far = far;
    const rand = Math.random;
    this.blobs = [
      // the main puddle
      { ang: 0, d0: 0, d1: 0, r: far * 1.05, delay: 0, speed: 1, grow: easeInOut },
    ];
    // fingers that race ahead of the puddle
    for (let i = 0; i < 22; i++) {
      this.blobs.push({
        ang: rand() * Math.PI * 2,
        d0: far * 0.05,
        d1: far * (0.3 + rand() * 0.7),
        r: far * (0.05 + rand() * 0.13),
        delay: rand() * 0.3,
        speed: 0.8 + rand() * 0.9,
        grow: easeOut,
      });
    }
    // stray droplets that land first
    for (let i = 0; i < 26; i++) {
      const d = far * (0.15 + rand() * 0.75);
      this.blobs.push({
        ang: rand() * Math.PI * 2, d0: d, d1: d * (1 + rand() * 0.15),
        r: far * (0.015 + rand() * 0.035),
        delay: 0.05 + rand() * 0.35,
        speed: 1.5 + rand(),
        grow: easeOut,
      });
    }
  }

  // Has the new theme spread over this point of the viewport yet?
  covers(x, y) {
    if (!this.drawn) return false;
    const px = clamp(Math.floor(x / SCALE), 0, this.w - 1), py = clamp(Math.floor(y / SCALE), 0, this.h - 1);
    return this.img.data[(py * this.w + px) * 4 + 3] < 128;
  }

  // Returns a data URL of the veil's mask at progress t (0..1): opaque where
  // the old theme still shows, clear where the new theme has spread.
  frame(t) {
    const { w, h, img } = this;
    const data = img.data;
    const live = [];
    for (const b of this.blobs) {
      const lt = clamp(((t - b.delay) / (1 - b.delay)) * b.speed, 0, 1);
      if (lt <= 0) continue;
      const g = b.grow(lt);
      const d = b.d0 + (b.d1 - b.d0) * easeOut(lt);
      const r = b.r * g;
      live.push(this.ox + Math.cos(b.ang) * d, this.oy + Math.sin(b.ang) * d, r * r);
    }
    // near the end, flood everything so the new theme is fully shown
    const flood = t > 0.82 ? Math.pow((t - 0.82) / 0.18, 2) * 1.5 : 0;
    for (let py = 0; py < h; py++) {
      for (let px = 0; px < w; px++) {
        let f = flood;
        for (let i = 0; i < live.length; i += 3) {
          const dx = px - live[i];
          const dy = py - live[i + 1];
          f += live[i + 2] / (dx * dx + dy * dy + 0.5);
        }
        const a = t >= 1 ? 255 : clamp((f - 0.95) * 2600, 0, 255);
        data[(py * w + px) * 4 + 3] = 255 - a;
      }
    }
    this.ctx.putImageData(img, 0, 0);
    this.drawn = true;
    return this.canvas.toDataURL();
  }
}

function apply(theme) {
  root.dataset.theme = theme;
  try { localStorage.setItem('theme', theme); } catch { /* private mode */ }
  window.dispatchEvent(new CustomEvent('themechange', { detail: theme }));
}

const canWipe = ['backdrop-filter', '-webkit-backdrop-filter'].some((p) => CSS.supports?.(p, 'invert(1)'));
const nextFrame = () => new Promise(requestAnimationFrame);

// Run cb once the wave has reached the middle of el (right away if no wipe
// is running, or once it ends).
let liquid = null;

// The wipe's mask while one runs (null otherwise), for js/sky.js, which
// draws the old theme's sky where the wave hasn't reached yet. Its alpha is
// high where the old theme still shows; drawn is false until the first frame.
export function wipeMask() {
  return liquid ? { canvas: liquid.canvas, drawn: !!liquid.drawn } : null;
}
export function whenWaveReaches(el, cb) {
  if (!liquid) { cb(); return; }
  const check = () => {
    const r = el.getBoundingClientRect();
    const x = clamp(r.left + r.width / 2, 0, innerWidth - 1), y = clamp(r.top + r.height / 2, 0, innerHeight - 1);
    if (!liquid || liquid.covers(x, y)) cb();
    else requestAnimationFrame(check);
  };
  check();
}

const PIN_VARS = ['--bg', '--fg', '--dim', '--line', '--line-strong', '--accent'];
function pinOldColors() {
  const cs = getComputedStyle(root);
  return [...document.querySelectorAll('.buddy-dock:not([hidden]), [data-wipe-pin]')].map((el) => {
    for (const v of PIN_VARS) el.style.setProperty(v, cs.getPropertyValue(v));
    el.classList.add('wipe-pinned');
    return el;
  });
}
function unpin(el) {
  for (const v of PIN_VARS) el.style.removeProperty(v);
  el.classList.remove('wipe-pinned');
}

let busy = false;
async function toggle(x, y) {
  if (busy) return;
  const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
  if (!canWipe || reduced.matches) { apply(next); return; }

  busy = true;
  liquid = new Liquid(x, y);
  const veil = document.createElement('div');
  veil.className = 'theme-veil';
  veil.setAttribute('aria-hidden', 'true');
  document.body.append(veil);   // no mask yet: it covers everything, so nothing changes
  root.classList.add('theme-wiping');
  const pinned = pinOldColors();
  apply(next);
  for (const el of pinned) whenWaveReaches(el, () => unpin(el));

  // Decode each mask before showing it, so the veil never flashes unmasked.
  const img = new Image();
  const start = performance.now();
  try {
    for (;;) {
      const t = Math.min(1, (performance.now() - start) / DURATION);
      if (t >= 1) break;
      const url = liquid.frame(t);
      img.src = url;
      await img.decode();
      veil.style.webkitMaskImage = veil.style.maskImage = `url(${url})`;
      await nextFrame();
    }
  } catch { /* a mask failed to decode: just finish */ }
  veil.remove();
  pinned.forEach(unpin);
  root.classList.remove('theme-wiping');
  liquid = null;
  busy = false;
}

export function initTheme() {
  const btn = document.querySelector('.theme-toggle');
  const label = btn.querySelector('.theme-label');
  const sync = () => {
    const t = root.dataset.theme;
    label.textContent = t;
    btn.setAttribute('aria-label', `Theme: ${t}. Switch to ${t === 'dark' ? 'light' : 'dark'}`);
  };
  sync();
  window.addEventListener('themechange', sync);
  btn.addEventListener('click', (e) => {
    const r = btn.getBoundingClientRect();
    const x = e.clientX || r.left + r.width / 2;
    const y = e.clientY || r.top + r.height / 2;
    toggle(x, y);
  });
}
