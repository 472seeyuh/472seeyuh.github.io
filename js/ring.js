import { cssColor, onColorChange } from './colors.js';

// The turning cylinder of photos at the top of the PC page.
//
// Every <img> in the list becomes one curved panel, shown once, at nearly its
// full height (KEEP). The cylinder is always SPREAD times as wide as the screen,
// so its sides are out of sight, and the photos are spaced evenly round it: a
// few have wide gaps, many sit close together. Fewer photos also make it taller
// (--photos, in the CSS). You look from slightly above, so the far side shows,
// dimmed, over the top. Its two rims are drawn as thin lines, so it's still
// there when a gap goes by, and gaps go by faster than photos do.
//
// Drag it and the surface follows your finger; let go and it coasts, then
// settles back to its slow turn in whichever direction you sent it.

const SPREAD = 1.35;    // how wide it looks, in screen widths
const GAP = 0.045;      // the least space between photos; all lengths are in photo heights
const KEEP = 0.9;       // how much of a photo's height to show; data-focus picks which part
const RISE = 0.56;      // how high up the far rim shows, from the middle
const DISTANCE = 6;     // from your eye to the nearest photo
const CRUISE = 0.16;    // the slow turn: how far the surface moves in a second
const HURRY = 5;        // how much faster it goes through a wide gap
const COAST = 1.1;      // seconds for a flick to die down
const RIM = 360;        // pieces in each rim
const STEPS = 48;       // slices per photo, for the curve

const VERT = `#version 300 es
in vec2 p;                       // 0..1 across, 0..1 down
uniform float uFrom, uSpan, uR, uTilt;
uniform vec2 uScale; uniform vec4 uCrop;  // uCrop: left, top, width, height
out vec2 uv; out float facing;
void main() {
  float a = uFrom + p.x * uSpan, c = cos(uTilt), s = sin(uTilt);
  vec3 q = vec3(sin(a) * uR, 0.5 - p.y, cos(a) * uR);
  float y = q.y * c - q.z * s + uR * s - 0.05, z = q.y * s + q.z * c;
  float depth = uR + ${DISTANCE.toFixed(2)} - z;
  gl_Position = vec4(vec2(q.x, y) * uScale * ${DISTANCE.toFixed(2)}, 0.0, depth);
  uv = uCrop.xy + p * uCrop.zw; facing = cos(a);
}`;
const FRAG = `#version 300 es
precision highp float;
uniform sampler2D uTex; uniform float uShow;
in vec2 uv; in float facing; out vec4 o;
void main() {
  vec3 c = texture(uTex, uv).rgb;
  // outside: lit from the front. inside: faint, so the sky comes through
  float a = gl_FrontFacing ? 1.0 : 0.4;
  c *= gl_FrontFacing ? 0.5 + 0.5 * smoothstep(0.0, 0.8, facing) : 0.8;
  a *= uShow;
  o = vec4(c * a, a);
}`;

export function initRing(el) {
  const canvas = el.querySelector('canvas');
  const imgs = [...el.querySelectorAll('img')];
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true });
  if (!gl || !imgs.length) return false;

  const prog = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    gl.attachShader(prog, s);
  }
  gl.linkProgram(prog); gl.useProgram(prog);
  const U = Object.fromEntries(['uFrom', 'uSpan', 'uR', 'uTilt', 'uScale', 'uCrop', 'uShow'].map((n) => [n, gl.getUniformLocation(prog, n)]));

  const strip = [];
  for (let i = 0; i <= STEPS; i++) strip.push(i / STEPS, 0, i / STEPS, 1);
  for (const y of [0, 1]) for (let i = 0; i <= RIM; i++) strip.push(i / RIM, y);  // the rims
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(strip), gl.STATIC_DRAW);
  const at = gl.getAttribLocation(prog, 'p');
  gl.enableVertexAttribArray(at);
  gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
  gl.enable(gl.CULL_FACE);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic');

  // the width and height in the HTML are each photo's own shape, so the ring is
  // laid out before any of them has loaded
  const photos = imgs.map((img) => ({
    img, tex: null, since: 0,
    focus: Number(img.dataset.focus ?? 50) / 100,  // 0 keeps the top, 1 the bottom
    w: (Number(img.getAttribute('width')) || 9) / (Number(img.getAttribute('height')) || 16) / KEEP,
  }));
  // turn: how far the surface has moved, so a wider cylinder doesn't spin faster
  let turn = 0, target = null;
  let panels = [], around = 0, R = 1, tilt = 0;
  // half: how far it has to reach either side of the middle
  const build = (half) => {
    // A cylinder of radius R, seen from DISTANCE away, looks this wide either side:
    // half = D R / sqrt(D^2 + 2 D R). This is that, solved for R.
    const D = DISTANCE, h2 = half * half, need = 2 * Math.PI * (h2 + Math.sqrt(h2 * h2 + h2 * D * D)) / D;
    const whole = photos.reduce((sum, p) => sum + p.w, 0), was = around;
    around = Math.max(need, whole + GAP * photos.length); R = around / (2 * Math.PI);
    const gap = (around - whole) / photos.length;
    // the bigger it is, the less you look down on it, to keep the far rim in view
    tilt = Math.asin(Math.min(0.4, (RISE * (2 * R + D) / D - 0.45) / (2 * R)));
    let at = -photos[0].w / 2;  // the first photo starts out facing you
    panels = photos.map((photo) => {
      const p = { photo, at, w: photo.w, crop: [0, (1 - KEEP) * photo.focus, 1, KEEP] };
      at += photo.w + gap;
      return p;
    });
    if (was) { turn *= around / was; if (target !== null) target *= around / was; }
  };

  // the rims are the text color: one pixel of it, stretched along them
  const ink = gl.createTexture();
  const readInk = () => {
    gl.bindTexture(gl.TEXTURE_2D, ink);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([...cssColor('--fg').rgba.slice(0, 3).map(Math.round), 255]));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  };
  readInk();
  onColorChange(readInk);

  for (const photo of photos) {
    // Not img.decode(): these images are out of sight, and a browser may put
    // off decoding those for as long as it likes. Loaded is enough to draw from.
    const loaded = () => {
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, photo.img);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8);
      photo.tex = tex; photo.since = performance.now();
      el.classList.add('is-live');
    };
    if (photo.img.complete && photo.img.naturalWidth) loaded();
    else photo.img.addEventListener('load', loaded, { once: true });
  }

  let W = 1, H = 1, tall = 1;  // tall: a photo's height on screen, px
  const resize = () => {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    W = el.clientWidth; H = el.clientHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
    tall = H * 0.85;
    build((SPREAD * W) / 2 / tall);
  };
  el.style.setProperty('--photos', photos.length);
  new ResizeObserver(resize).observe(el);
  resize();

  const still = matchMedia('(prefers-reduced-motion: reduce)');
  let speed = still.matches ? 0 : -CRUISE, way = -1;
  let paused = false, drag = null;

  canvas.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    canvas.setPointerCapture(e.pointerId);
    drag = { id: e.pointerId, x: e.clientX, t: e.timeStamp };
    target = null; speed = 0;
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const by = (e.clientX - drag.x) / tall, dt = Math.max(1, e.timeStamp - drag.t) / 1000;
    turn += by;
    speed += (by / dt - speed) * Math.min(1, dt * 25);
    drag.x = e.clientX; drag.t = e.timeStamp;
  });
  const drop = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    if (e.timeStamp - drag.t > 90) speed = 0;  // held still before letting go
    speed = Math.max(-9, Math.min(9, speed));
    if (Math.abs(speed) > 0.05) way = Math.sign(speed);
    drag = null;
  };
  canvas.addEventListener('pointerup', drop);
  canvas.addEventListener('pointercancel', drop);

  // arrows bring the next photo round to the front; space holds it there
  el.addEventListener('keydown', (e) => {
    if (e.key === ' ') { paused = !paused; if (!paused) target = null; e.preventDefault(); return; }
    const dir = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!dir) return;
    e.preventDefault();
    const full = around, now = target ?? turn;
    let best = null;
    for (const p of panels) {
      // how far the ring has to turn, in this direction, to face this photo
      let d = (-(p.at + p.w / 2) - now) * -dir;
      d = ((d % full) + full) % full;
      if (d > 0.02 && d < full - 0.02 && (best === null || d < best)) best = d;
    }
    target = now - dir * (best ?? 0); way = -dir; speed = 0; paused = true;
  });

  // 0 while a photo is in front of you, up to 1 in the middle of a wide gap
  const inGap = () => {
    let near = Infinity;
    for (const p of panels) {
      const d = Math.abs((((p.at + p.w / 2 + turn) % around) + around * 1.5) % around - around / 2);
      near = Math.min(near, d - p.w / 2);
    }
    const k = Math.min(1, Math.max(0, (near - 0.3) / 1.2));
    return k * k * (3 - 2 * k);
  };

  let last = 0, raf = 0;
  const frame = (now) => {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (target !== null) turn += (target - turn) * (still.matches ? 1 : 1 - Math.exp(-dt * 7));
    else if (!drag) {
      const cruise = paused || still.matches ? 0 : way * CRUISE * (1 + HURRY * inGap());
      speed += (cruise - speed) * (1 - Math.exp(-dt * 3 / COAST));
      turn += speed * dt;
    }
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform1f(U.uR, R); gl.uniform1f(U.uTilt, tilt);
    gl.uniform2f(U.uScale, 2 * tall / W, 2 * tall / H);
    gl.bindTexture(gl.TEXTURE_2D, ink);
    gl.uniform1f(U.uFrom, 0); gl.uniform1f(U.uSpan, 2 * Math.PI);
    gl.uniform4f(U.uCrop, 0, 0, 1, 1); gl.uniform1f(U.uShow, 0.45);
    for (const n of [0, 1]) gl.drawArrays(gl.LINE_STRIP, (STEPS + 1) * 2 + n * (RIM + 1), RIM + 1);
    for (const side of [gl.FRONT, gl.BACK]) {  // the far side first, then the near one
      gl.cullFace(side);
      for (const p of panels) {
        if (!p.photo.tex) continue;
        gl.bindTexture(gl.TEXTURE_2D, p.photo.tex);
        gl.uniform1f(U.uFrom, (p.at + (turn % around)) / R); gl.uniform1f(U.uSpan, p.w / R);
        gl.uniform4f(U.uCrop, ...p.crop);
        gl.uniform1f(U.uShow, Math.min(1, (now - p.photo.since) / 500));
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, (STEPS + 1) * 2);
      }
    }
  };
  // only while it's on screen
  new IntersectionObserver(([e]) => {
    cancelAnimationFrame(raf);
    if (e.isIntersecting) { last = performance.now(); raf = requestAnimationFrame(frame); }
  }).observe(el);
  canvas.addEventListener('webglcontextlost', () => { cancelAnimationFrame(raf); canvas.hidden = true; el.classList.remove('is-live'); });
  return true;
}
