// A frame around the whole page in your buddy's color, more intricate with
// each tier (level) it reaches. Every tier keeps what's below it and adds:
//
//   2 spark    a hairline around the edge, a pixel at each corner
//   3 flare    corner brackets, a mark in the middle of each side
//   4 blaze    ruler ticks along every side, a second bracket inside each
//              corner, diamonds in place of the middle marks
//   5 crowned  a double line, dotted tails on the brackets, a crown at the top,
//              and two bright runners chasing each other around the frame
//
// One canvas fixed over the page (clicks go straight through). When a new
// tier arrives its pieces blink in. Still with "reduce motion".

const reduced = matchMedia('(prefers-reduced-motion: reduce)');

const U = 3;  // one "pixel" of the frame, in screen px

let canvas = null, g = null, W = 0, H = 0, dpr = 1;
let tier = 0, color = [255, 77, 26], blink = null, raf = 0;

const hex = (h) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(h || '');
  const n = m ? parseInt(m[1], 16) : 0xff4d1a;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

// tier: 0 or 1 hides it; color: the buddy's #rrggbb
export function setFrame(next, hexColor) {
  next = next >= 2 ? Math.min(5, next) : 0;
  const c = hex(hexColor);
  const same = next === tier && c.every((v, i) => v === color[i]);
  if (same && (next === 0 || canvas)) return;
  // a new, higher tier blinks its pieces in (not on page load)
  if (canvas && next > tier && tier >= 0 && !reduced.matches) blink = { tier: next, from: Math.max(tier, 1), start: performance.now() };
  tier = next;
  color = c;
  if (!tier) { remove(); return; }
  if (!canvas) create();
  kick();
}

function create() {
  canvas = document.createElement('canvas');
  canvas.className = 'tier-frame';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.append(canvas);
  g = canvas.getContext('2d');
  size();
  addEventListener('resize', onResize);
  new MutationObserver(kick).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
}
function remove() {
  cancelAnimationFrame(raf); raf = 0;
  removeEventListener('resize', onResize);
  canvas?.remove();
  canvas = null; blink = null;
}
function size() {
  dpr = Math.min(2, devicePixelRatio || 1);
  W = innerWidth; H = innerHeight;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  canvas.style.width = `${W}px`;
  canvas.style.height = `${H}px`;
}
function onResize() { if (canvas) { size(); kick(); } }
function kick() { if (canvas && !raf) raf = requestAnimationFrame(draw); }

function draw(now) {
  raf = 0;
  if (!canvas) return;
  const light = document.documentElement.dataset.theme === 'light';
  // on the light theme the color is darkened a little so pale ones still show
  const c = light ? color.map((v) => Math.round(v * 0.72 + 23 * 0.28)) : color;
  const bright = light ? c : color.map((v) => Math.round(v + (255 - v) * 0.55));
  const col = (a = 1) => `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${a})`;

  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, W, H);
  const m = W < 600 ? 6 : 10;          // inset from the window's edges
  const x0 = m, y0 = m, x1 = W - m, y1 = H - m;
  const cx = Math.round(W / 2 / U) * U, cy = Math.round(H / 2 / U) * U;
  const rect = (x, y, w, h) => g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));

  // while a new tier blinks in, its own pieces flash on and off
  let shown = tier;
  if (blink) {
    const t = now - blink.start;
    if (t > 1050) blink = null;
    else if (Math.floor(t / 150) % 2) shown = blink.from;
  }

  // 2 spark: hairline and corner pixels
  if (shown >= 2) {
    g.fillStyle = col(0.55);
    rect(x0, y0, x1 - x0, 1); rect(x0, y1 - 1, x1 - x0, 1);
    rect(x0, y0, 1, y1 - y0); rect(x1 - 1, y0, 1, y1 - y0);
    g.fillStyle = col();
    for (const [x, y] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]) rect(x - U, y - U, U * 2, U * 2);
  }

  // 3 flare: corner brackets and middle marks
  if (shown >= 3) {
    g.fillStyle = col();
    const arm = W < 600 ? 24 : 42;
    for (const [x, y, sx, sy] of [[x0, y0, 1, 1], [x1, y0, -1, 1], [x0, y1, 1, -1], [x1, y1, -1, -1]]) {
      rect(sx > 0 ? x : x - arm, sy > 0 ? y : y - U, arm, U);
      rect(sx > 0 ? x : x - U, sy > 0 ? y : y - arm, U, arm);
    }
    if (shown < 4) {
      rect(cx - U * 3, y0, U * 6, U); rect(cx - U * 3, y1 - U, U * 6, U);
      rect(x0, cy - U * 3, U, U * 6); rect(x1 - U, cy - U * 3, U, U * 6);
    }
  }

  // 4 blaze: ruler ticks, inner brackets, diamonds
  if (shown >= 4) {
    const step = 12;
    g.fillStyle = col(0.6);
    for (let x = x0 + step * 2; x < x1 - step * 1.5; x += step) {
      const len = Math.round((x - x0) / step) % 5 ? 4 : 9;
      rect(x, y0 + 1, 1, len); rect(x, y1 - 1 - len, 1, len);
    }
    for (let y = y0 + step * 2; y < y1 - step * 1.5; y += step) {
      const len = Math.round((y - y0) / step) % 5 ? 4 : 9;
      rect(x0 + 1, y, len, 1); rect(x1 - 1 - len, y, len, 1);
    }
    g.fillStyle = col();
    const arm = W < 600 ? 12 : 21, gap = U * 3;
    for (const [x, y, sx, sy] of [[x0, y0, 1, 1], [x1, y0, -1, 1], [x0, y1, 1, -1], [x1, y1, -1, -1]]) {
      const ix = x + sx * gap, iy = y + sy * gap;
      rect(sx > 0 ? ix : ix - arm, sy > 0 ? iy : iy - U, arm, U);
      rect(sx > 0 ? ix : ix - U, sy > 0 ? iy : iy - arm, U, arm);
    }
    // a pixel diamond in the middle of each side
    const diamond = (x, y) => {
      rect(x - U / 2, y - U * 2.5, U, U * 5);
      rect(x - U * 1.5, y - U * 1.5, U * 3, U * 3);
      rect(x - U * 2.5, y - U / 2, U * 5, U);
    };
    if (shown < 5) diamond(cx, y0);
    diamond(cx, y1); diamond(x0, cy); diamond(x1, cy);
  }

  // 5 crowned: double line, stepped corners, a crown, runners
  if (shown >= 5) {
    const o = W < 600 ? 3 : 5;  // the outer line sits this far outside the first
    g.fillStyle = col(0.8);
    rect(x0 - o, y0 - o, x1 - x0 + o * 2, 1); rect(x0 - o, y1 + o - 1, x1 - x0 + o * 2, 1);
    rect(x0 - o, y0 - o, 1, y1 - y0 + o * 2); rect(x1 + o - 1, y0 - o, 1, y1 - y0 + o * 2);
    // a dotted tail running on from the end of every corner bracket
    g.fillStyle = col();
    const arm = W < 600 ? 24 : 42;
    for (const [x, y, sx, sy] of [[x0, y0, 1, 1], [x1, y0, -1, 1], [x0, y1, 1, -1], [x1, y1, -1, -1]]) {
      for (let k = 0; k < 3; k++) {
        const d = arm + U * 2 + k * U * 3, s = U * 2 - (k ? U : 0);
        rect(sx > 0 ? x + d : x - d - s, sy > 0 ? y : y - s, s, s);   // along the top or bottom
        rect(sx > 0 ? x : x - s, sy > 0 ? y + d : y - d - s, s, s);   // along the side
      }
    }
    // a crown sitting on the top edge, centred
    const CROWN = ['x...x...x', 'xx.xxx.xx', 'xxxxxxxxx', 'xxxxxxxxx'];
    const cw = CROWN[0].length * U, ch = CROWN.length * U;
    g.clearRect(cx - cw / 2 - U, y0 - o - 1, cw + U * 2, ch + o + 2);
    for (let r = 0; r < CROWN.length; r++) {
      for (let k = 0; k < CROWN[r].length; k++) {
        if (CROWN[r][k] === 'x') rect(cx - cw / 2 + k * U, y0 - U + r * U, U, U);
      }
    }
    // two bright runners going round the frame, half a lap apart
    if (!reduced.matches) {
      const perim = 2 * (x1 - x0) + 2 * (y1 - y0);
      const at = (d) => {
        d = ((d % perim) + perim) % perim;
        if (d < x1 - x0) return [x0 + d, y0];
        d -= x1 - x0;
        if (d < y1 - y0) return [x1 - U, y0 + d];
        d -= y1 - y0;
        if (d < x1 - x0) return [x1 - d, y1 - U];
        d -= x1 - x0;
        return [x0, y1 - d];
      };
      const head = (now / 1000) * 160;
      g.fillStyle = `rgb(${bright[0]}, ${bright[1]}, ${bright[2]})`;
      for (const base of [head, head + perim / 2]) {
        for (let k = 0; k < 60; k += U) {
          const [px, py] = at(base - k);
          rect(Math.round(px / U) * U, Math.round(py / U) * U, U, U);
        }
      }
    }
  }

  if (blink || (tier >= 5 && !reduced.matches)) raf = requestAnimationFrame(draw);
}
