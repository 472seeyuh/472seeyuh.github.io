// The turning cylinder of photos at the top of the PC page.
//
// Every <img> in the list becomes a curved panel on one cylinder, all the same
// height and as wide as the photo's own shape makes it. A few photos are
// repeated until they go all the way round. You look at it from slightly above,
// so the far side shows, dimmed, over the top and through the gaps.
//
// Drag it and the surface follows your finger; let go and it coasts, then
// settles back to its slow turn in whichever direction you sent it.

const MIN_PANELS = 10;  // repeat the photos until there are at least this many
const GAP = 0.045;      // between photos; all lengths are in photo heights
const TILT = 0.25;      // how far above it you are, radians
const DISTANCE = 3.2;   // from your eye to the nearest photo
const CRUISE = 0.13;    // the slow turn, radians a second
const COAST = 1.1;      // seconds for a flick to die down
const STEPS = 24;       // slices per photo, for the curve

const VERT = `#version 300 es
in vec2 p;                       // 0..1 across, 0..1 down
uniform float uFrom, uSpan, uR;
uniform vec2 uScale;
out vec2 uv; out float facing;
void main() {
  float a = uFrom + p.x * uSpan, c = ${Math.cos(TILT).toFixed(5)}, s = ${Math.sin(TILT).toFixed(5)};
  vec3 q = vec3(sin(a) * uR, 0.5 - p.y, cos(a) * uR);
  float y = q.y * c - q.z * s + uR * s - 0.05, z = q.y * s + q.z * c;
  float depth = uR + ${DISTANCE.toFixed(2)} - z;
  gl_Position = vec4(vec2(q.x, y) * uScale * ${DISTANCE.toFixed(2)}, 0.0, depth);
  uv = p; facing = cos(a);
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
  const U = Object.fromEntries(['uFrom', 'uSpan', 'uR', 'uScale', 'uShow'].map((n) => [n, gl.getUniformLocation(prog, n)]));

  const strip = [];
  for (let i = 0; i <= STEPS; i++) strip.push(i / STEPS, 0, i / STEPS, 1);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(strip), gl.STATIC_DRAW);
  const at = gl.getAttribLocation(prog, 'p');
  gl.enableVertexAttribArray(at);
  gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
  gl.enable(gl.CULL_FACE);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic');

  // the width and height in the HTML set each panel's shape, so the ring is
  // the right size before any photo has loaded
  const photos = imgs.map((img) => ({
    img, tex: null, since: 0,
    w: (Number(img.getAttribute('width')) || 9) / (Number(img.getAttribute('height')) || 16),
  }));
  const rounds = Math.ceil(MIN_PANELS / photos.length);
  const panels = Array.from({ length: rounds }, () => photos).flat().map((photo) => ({ photo, from: 0, span: 0 }));
  const around = panels.reduce((sum, p) => sum + p.photo.w + GAP, 0);
  const R = around / (2 * Math.PI);
  let a = -panels[0].photo.w / (2 * R);  // start with the first photo facing you
  for (const p of panels) {
    p.from = a; p.span = p.photo.w / R;
    a += (p.photo.w + GAP) / R;
  }

  for (const photo of photos) {
    photo.img.decode().then(() => {
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, photo.img);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8);
      photo.tex = tex; photo.since = performance.now();
    }).catch((err) => console.error('[ring]', photo.img.src, err));
  }

  let W = 1, H = 1, tall = 1;  // tall: a photo's height on screen, px
  const resize = () => {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    W = el.clientWidth; H = el.clientHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
    tall = Math.min(H * 0.85, W * 0.62);  // the second fits the whole ring on a phone
  };
  new ResizeObserver(resize).observe(el);
  resize();

  const still = matchMedia('(prefers-reduced-motion: reduce)');
  let turn = 0, speed = still.matches ? 0 : -CRUISE, way = -1;
  let paused = false, target = null, drag = null;

  canvas.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    canvas.setPointerCapture(e.pointerId);
    drag = { id: e.pointerId, x: e.clientX, t: e.timeStamp };
    target = null; speed = 0;
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const by = (e.clientX - drag.x) / (tall * R), dt = Math.max(1, e.timeStamp - drag.t) / 1000;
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
    const full = 2 * Math.PI, now = target ?? turn;
    let best = null;
    for (const p of panels) {
      // how far the ring has to turn, in this direction, to face this photo
      let d = (-(p.from + p.span / 2) - now) * -dir;
      d = ((d % full) + full) % full;
      if (d > 0.02 && d < full - 0.02 && (best === null || d < best)) best = d;
    }
    target = now - dir * (best ?? 0); way = -dir; speed = 0; paused = true;
  });

  let last = 0, raf = 0;
  const frame = (now) => {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (target !== null) turn += (target - turn) * (still.matches ? 1 : 1 - Math.exp(-dt * 7));
    else if (!drag) {
      const cruise = paused || still.matches ? 0 : way * CRUISE;
      speed += (cruise - speed) * (1 - Math.exp(-dt * 3 / COAST));
      turn += speed * dt;
    }
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform1f(U.uR, R);
    gl.uniform2f(U.uScale, 2 * tall / W, 2 * tall / H);
    for (const side of [gl.FRONT, gl.BACK]) {  // the far side first, then the near one
      gl.cullFace(side);
      for (const p of panels) {
        if (!p.photo.tex) continue;
        gl.bindTexture(gl.TEXTURE_2D, p.photo.tex);
        gl.uniform1f(U.uFrom, p.from + turn); gl.uniform1f(U.uSpan, p.span);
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
  canvas.addEventListener('webglcontextlost', () => { cancelAnimationFrame(raf); el.classList.add('is-flat'); });
  return true;
}
