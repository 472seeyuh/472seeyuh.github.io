// Up to 300,000 particles (150,000 to start) shaped into a geometric model,
// simulated on the GPU. A slider in the hud sets how many are live.
//
// Physics run in a vertex shader with WebGL2 transform feedback: each frame
// reads every particle's position and velocity from one buffer and writes
// the next state into another, so the CPU never touches the particles.
// Each particle is pulled back to its "home" point on the current shape.
// The cursor is a ray into the scene: particles near it are blasted away and
// "heated", which weakens their pull home for a few seconds. It acts along the
// whole path it took since the last frame, so a fast swipe leaves no gaps.
//
// Integrity is the share of particles that are at home right now, measured
// from a sample of their real positions. When it dips below BREAK_BELOW the
// shape shatters and every particle gets a new home on the next shape.

import { cssColor, onColorChange } from './colors.js';
import * as cars from './cars.js';
import { petPixels } from './pets.js';
import { readBuddy, nameOf } from './progress.js';
import { hasCosmetic, onTrips, shownPet } from './trips.js';

export const COUNT = 150000;     // live particles to start with
const PHONE_COUNT = 90000;       // and on a phone, where the shape covers less than half the area
export const MAX_COUNT = 300000; // buffers are sized for this many
export const MIN_COUNT = 5000;
const BREAK_BELOW = 0.35;     // the shape breaks when fewer than this share of particles are in place
const SETTLE = 4;            // seconds a new shape gets to form before it can break (they take about 3.5)
const IN_PLACE = 0.06;       // how close to its home counts as in place (shapes are about 2.5 across)
const SAMPLE_RUNS = 16, SAMPLE_RUN = 256; // particles measured: 16 runs of 256, spread over all of them
const SAMPLE_EVERY = 0.08;   // seconds between measurements
const FRONT = -1.5;          // the angle a car settles to as it forms
const FOV = (38 * Math.PI) / 180;
const CAM_Z = 4.4;
const PATH = 8;              // points of the cursor's path used per frame
const CLEAR = 40;            // how fast the space around the cursor empties (per second)
const KEY = 'shapes';        // where the shapes left out of the cycle are saved

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const rand = Math.random;

// ---------------------------------------------------------------- shaders
const UPDATE_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec4 aVel;   // xyz velocity, w heat
layout(location = 2) in vec3 aHome;
uniform float uDt;
uniform float uTime;
uniform vec3 uFrom;                  // the camera
uniform vec3 uLook;                  // straight ahead
uniform vec3 uPath[${PATH}];         // where the cursor pointed since the last frame, at depth 1
uniform int uPoints;                 // how many of those are set
uniform vec3 uMouseVel;
uniform float uRadius;
uniform float uBurst;
out vec3 vPos;
out vec4 vVel;

uint pcg(uint v) {
  uint s = v * 747796405u + 2891336453u;
  uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u;
  return (w >> 22u) ^ w;
}
float h1(uint v) { return float(pcg(v)) / 4294967295.0; }
vec3 rnd3(uint v) { return vec3(h1(v), h1(v ^ 0x9e3779b9u), h1(v * 3u + 7u)) * 2.0 - 1.0; }

void main() {
  uint id = uint(gl_VertexID);
  vec3 p = aPos;
  vec3 v = aVel.xyz;
  float heat = aVel.w;

  // distance from the nearest part of the cursor's path, at this particle's depth
  vec3 e = p - uFrom;
  float z = dot(e, uLook);
  vec3 d = e - uPath[0] * z;
  for (int i = 1; i < uPoints; i++) {
    vec3 a = uPath[i - 1] * z, ab = uPath[i] * z - a, g = e - a;
    g -= ab * clamp(dot(g, ab) / max(dot(ab, ab), 1e-9), 0.0, 1.0);
    if (dot(g, g) < dot(d, d)) d = g;
  }
  float dist = length(d);
  float hit = uPoints > 0 ? 1.0 - smoothstep(uRadius * 0.25, uRadius, dist) : 0.0;
  if (hit > 0.0) {
    vec3 n = d / max(dist, 1e-4);
    p += n * (uRadius - dist) * hit * (1.0 - exp(-${CLEAR}.0 * uDt));   // out of the way at once
    v += (n * 2.4 + rnd3(id) * 1.6 + uMouseVel * 0.6) * hit * 16.0 * uDt;
    heat = min(1.0, heat + hit * 12.0 * uDt);
  }
  if (uBurst > 0.0) {
    v += rnd3(id + uint(uTime * 60.0) * 7919u) * uBurst;
    heat = max(heat, 0.8);
  }

  // hot particles drift in a slow, swirling field
  vec3 q = p * 2.1 + vec3(uTime * 0.21, uTime * 0.17, uTime * 0.13);
  vec3 drift = vec3(sin(q.y) + cos(q.z * 1.3), sin(q.z) + cos(q.x * 1.1), sin(q.x) + cos(q.y * 1.2));
  v += drift * heat * 0.9 * uDt;

  // spring home, weak while hot
  float k = mix(7.0, 0.15, heat);
  v += (aHome - p) * k * uDt;
  v *= exp(-mix(3.9, 0.9, heat) * uDt);
  p += v * uDt;
  heat = max(0.0, heat - uDt * 0.25);

  vPos = p;
  vVel = vec4(v, heat);
}`;

const UPDATE_FS = `#version 300 es
precision mediump float;
out vec4 o;
void main() { o = vec4(0.0); }`;

const RENDER_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec4 aVel;
layout(location = 2) in vec3 aFace;   // which way its surface faces, or zero for none
uniform vec3 uEye;
uniform mat4 uMVP;
uniform float uSize;
uniform vec3 uColor;
uniform vec3 uHot;
uniform float uAlpha;
out vec4 vColor;
void main() {
  vec4 clip = uMVP * vec4(aPos, 1.0);
  gl_Position = clip;
  float heat = aVel.w;
  // capped, and faded out close to the camera, so stray dust never turns into big squares
  gl_PointSize = min(uSize * 3.0, uSize * (4.4 / clip.w) * (1.0 + heat * 0.7));
  float near = smoothstep(1.0, 2.4, clip.w);
  float h = smoothstep(0.06, 0.6, heat);
  // surfaces turned away are nearly hidden, which is what makes a car look solid
  float seen = 1.0;
  if (dot(aFace, aFace) > 0.1) {
    seen = mix(0.05, 1.0, smoothstep(-0.1, 0.22, dot(normalize(aFace), normalize(uEye - aPos))));
    seen = mix(seen, 1.0, h);
  }
  vColor = vec4(mix(uColor, uHot, h), uAlpha * (1.0 + h * 0.5) * near * seen);
}`;

const RENDER_FS = `#version 300 es
precision mediump float;
in vec4 vColor;
out vec4 o;
void main() { o = vec4(vColor.rgb * vColor.a, vColor.a); }`;

// ---------------------------------------------------------------- shapes
// Each maker fills a Float32Array of N xyz points, roughly within radius 1.2.
const jit = (s) => (rand() + rand() + rand() - 1.5) * s;

function segmentSampler(segs, jitter) {
  const cum = [];
  let total = 0;
  for (const s of segs) {
    total += Math.hypot(s[3] - s[0], s[4] - s[1], s[5] - s[2]);
    cum.push(total);
  }
  return (out, o) => {
    const r = rand() * total;
    let lo = 0, hi = cum.length - 1;
    while (lo < hi) { const m = (lo + hi) >> 1; if (cum[m] < r) lo = m + 1; else hi = m; }
    const s = segs[lo], t = rand();
    out[o] = s[0] + (s[3] - s[0]) * t + jit(jitter);
    out[o + 1] = s[1] + (s[4] - s[1]) * t + jit(jitter);
    out[o + 2] = s[2] + (s[5] - s[2]) * t + jit(jitter);
  };
}

function icosahedron(N) {
  const t = (1 + Math.sqrt(5)) / 2;
  const V = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]]
    .map((v) => { const l = Math.hypot(...v) / 1.2; return v.map((c) => c / l); });
  const F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  const seen = new Set(), segs = [];
  for (const f of F) for (let i = 0; i < 3; i++) {
    const a = f[i], b = f[(i + 1) % 3], key = Math.min(a, b) * 100 + Math.max(a, b);
    if (!seen.has(key)) { seen.add(key); segs.push([...V[a], ...V[b]]); }
  }
  const edge = segmentSampler(segs, 0.008);
  const out = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const o = i * 3;
    if (rand() < 0.45) { edge(out, o); continue; }
    const f = F[(rand() * 20) | 0];
    let u = rand(), v = rand();
    if (u + v > 1) { u = 1 - u; v = 1 - v; }
    for (let k = 0; k < 3; k++) {
      out[o + k] = V[f[0]][k] + (V[f[1]][k] - V[f[0]][k]) * u + (V[f[2]][k] - V[f[0]][k]) * v + jit(0.004);
    }
  }
  return out;
}

function torusKnot(N) {
  const P = 2, Q = 3, S = 0.38, TUBE = 0.11;
  const curve = (t) => {
    const r = 2 + Math.cos(Q * t);
    return [r * Math.cos(P * t) * S, r * Math.sin(P * t) * S, -Math.sin(Q * t) * S * 1.2];
  };
  const out = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const t = rand() * Math.PI * 2;
    const c = curve(t), a = curve(t + 1e-3), b = curve(t - 1e-3);
    let T = [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
    const tl = Math.hypot(...T); T = T.map((x) => x / tl);
    const up = Math.abs(T[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
    let Nn = [T[1] * up[2] - T[2] * up[1], T[2] * up[0] - T[0] * up[2], T[0] * up[1] - T[1] * up[0]];
    const nl = Math.hypot(...Nn); Nn = Nn.map((x) => x / nl);
    const B = [T[1] * Nn[2] - T[2] * Nn[1], T[2] * Nn[0] - T[0] * Nn[2], T[0] * Nn[1] - T[1] * Nn[0]];
    const th = rand() * Math.PI * 2, rr = TUBE * (0.9 + 0.1 * rand());
    const cs = Math.cos(th) * rr, sn = Math.sin(th) * rr;
    for (let k = 0; k < 3; k++) out[i * 3 + k] = c[k] + Nn[k] * cs + B[k] * sn;
  }
  return out;
}

function tesseract(N) {
  const verts = [];
  for (let i = 0; i < 16; i++) verts.push([i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1, i & 8 ? 1 : -1]);
  const edges = [];
  for (let a = 0; a < 16; a++) for (let b = a + 1; b < 16; b++) {
    const x = a ^ b;
    if ((x & (x - 1)) === 0) edges.push([a, b]);
  }
  const ca = Math.cos(0.55), sa = Math.sin(0.55), cb = Math.cos(0.35), sb = Math.sin(0.35);
  const project = (p, out, o) => {
    let [x, y, z, w] = p;
    [x, w] = [x * ca - w * sa, x * sa + w * ca];   // rotate in the xw plane
    [y, w] = [y * cb - w * sb, y * sb + w * cb];   // and the yw plane
    const k = 1.25 / (2.7 - w);
    out[o] = x * k + jit(0.006);
    out[o + 1] = y * k + jit(0.006);
    out[o + 2] = z * k + jit(0.006);
  };
  const out = new Float32Array(N * 3);
  const p = [0, 0, 0, 0];
  for (let i = 0; i < N; i++) {
    if (rand() < 0.06) {                 // dense nodes at the corners
      const v = verts[(rand() * 16) | 0];
      for (let k = 0; k < 4; k++) p[k] = v[k] + jit(0.05);
    } else {
      const [a, b] = edges[(rand() * edges.length) | 0], t = rand();
      for (let k = 0; k < 4; k++) p[k] = verts[a][k] + (verts[b][k] - verts[a][k]) * t;
    }
    project(p, out, i * 3);
  }
  return out;
}

function gyroscope(N) {
  const out = new Float32Array(N * 3);
  const rings = [[0, 0], [Math.PI / 2, 0.5], [Math.PI / 2, -1.1]];
  for (let i = 0; i < N; i++) {
    const o = i * 3, r = rand();
    if (r < 0.42) {                       // globe: latitude and longitude lines
      const R = 1.0;
      let lat, lon;
      if (rand() < 0.5) { lat = (((rand() * 11) | 0) - 5) * (Math.PI / 12); lon = rand() * Math.PI * 2; }
      else { lon = ((rand() * 16) | 0) * (Math.PI / 8); lat = (rand() - 0.5) * Math.PI; }
      out[o] = Math.cos(lat) * Math.cos(lon) * R + jit(0.005);
      out[o + 1] = Math.sin(lat) * R + jit(0.005);
      out[o + 2] = Math.cos(lat) * Math.sin(lon) * R + jit(0.005);
    } else if (r < 0.8) {                 // three outer rings
      const [tilt, yaw] = rings[(rand() * 3) | 0];
      const a = rand() * Math.PI * 2, R = 1.3 + jit(0.01);
      let x = Math.cos(a) * R, y = Math.sin(a) * R, z = jit(0.01);
      [y, z] = [y * Math.cos(tilt) - z * Math.sin(tilt), y * Math.sin(tilt) + z * Math.cos(tilt)];
      [x, z] = [x * Math.cos(yaw) - z * Math.sin(yaw), x * Math.sin(yaw) + z * Math.cos(yaw)];
      out[o] = x; out[o + 1] = y; out[o + 2] = z;
    } else {                              // solid core
      const u = rand() * 2 - 1, ph = rand() * Math.PI * 2, s = Math.sqrt(1 - u * u), R = 0.34;
      out[o] = s * Math.cos(ph) * R; out[o + 1] = u * R; out[o + 2] = s * Math.sin(ph) * R;
    }
  }
  return out;
}

function helix(N) {
  const TURNS = 2.4, H = 2.7, R = 0.52, RUNGS = 28;
  const strand = (s, phase) => {
    const a = s * TURNS * Math.PI * 2 + phase;
    return [Math.cos(a) * R, (s - 0.5) * H, Math.sin(a) * R];
  };
  const out = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const o = i * 3;
    let p;
    if (rand() < 0.7) {
      p = strand(rand(), rand() < 0.5 ? 0 : Math.PI);
      const j = 0.05;
      p = [p[0] + jit(j), p[1] + jit(j), p[2] + jit(j)];
    } else {
      const s = (((rand() * RUNGS) | 0) + 0.5) / RUNGS, t = rand();
      const a = strand(s, 0), b = strand(s, Math.PI);
      p = [a[0] + (b[0] - a[0]) * t + jit(0.012), a[1] + jit(0.012), a[2] + (b[2] - a[2]) * t + jit(0.012)];
    }
    out[o] = p[0]; out[o + 1] = p[1]; out[o + 2] = p[2];
  }
  return out;
}

// The "statue" find from expeditions (js/trips.js): your buddy as a block
// of pixels, each one a little cube, with a gap between them so the pixels
// still read. Most particles go on the front and back faces, the rest on
// the sides around its outline.
let statuePet = null;
function statue(N) {
  const out = new Float32Array(N * 3);
  if (!statuePet) return icosahedron(N);
  const { size, data } = petPixels(statuePet);
  const on = (x, y) => x >= 0 && y >= 0 && x < size && y < size && data[(y * size + x) * 4 + 3] > 0;
  const px = [], rim = [];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    if (!on(x, y)) continue;
    px.push([x, y]);
    if (!on(x - 1, y) || !on(x + 1, y) || !on(x, y - 1) || !on(x, y + 1)) rim.push([x, y]);
  }
  const SPAN = 2.5, D = 0.16, k = SPAN / size;
  for (let i = 0; i < N; i++) {
    const o = i * 3, face = rand() < 0.72;
    const [x, y] = (face ? px : rim)[(rand() * (face ? px.length : rim.length)) | 0];
    const u = 0.1 + rand() * 0.8, v = 0.1 + rand() * 0.8;
    out[o] = (x + u - size / 2) * k;
    out[o + 1] = -(y + v - size / 2) * k;
    out[o + 2] = face ? (rand() < 0.5 ? -D : D) + jit(0.004) : (rand() * 2 - 1) * D;
  }
  return out;
}
const STATUE = { name: 'statue', make: statue };

const SHAPES = [
  { name: 'icosahedron', make: icosahedron },
  // turntable: leans toward you as it spins, so you always see it from above
  { name: '911 gt3 rs 992.2', car: 'gt3rs' },
  { name: 'aventador svr', car: 'aventador' },
  { name: 'corvette c8 zr1', car: 'zr1' },
  { name: 'widebody 370z', car: 'widebody370z' },
  { name: 'bmw m4 competition', car: 'm4' },
  { name: 'torus knot', make: torusKnot },
  { name: 'tesseract', make: tesseract },
  { name: 'gyroscope', make: gyroscope },
  { name: 'double helix', make: helix },
];

// ---------------------------------------------------------------- webgl helpers
function compile(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
  return s;
}
function program(gl, vs, fs, varyings) {
  const p = gl.createProgram();
  gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, vs));
  gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, fs));
  if (varyings) gl.transformFeedbackVaryings(p, varyings, gl.SEPARATE_ATTRIBS);
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const u = {};
  const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) { const name = gl.getActiveUniform(p, i).name; u[name] = gl.getUniformLocation(p, name); }
  return { p, u };
}
function buffer(gl, data, usage) {
  const b = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, b);
  gl.bufferData(gl.ARRAY_BUFFER, data, usage);
  return b;
}
function vao(gl, attrs) {
  const v = gl.createVertexArray();
  gl.bindVertexArray(v);
  for (const [buf, loc, size] of attrs) {
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
  }
  gl.bindVertexArray(null);
  return v;
}

// ---------------------------------------------------------------- math
function perspective(fovy, aspect, near, far) {
  const f = 1 / Math.tan(fovy / 2), nf = 1 / (near - far);
  return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0]);
}
function mul(a, b) {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
    let s = 0;
    for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
    o[c * 4 + r] = s;
  }
  return o;
}
// rotation R = Rx(lean) * Ry(ay) * Rx(ax), as rows
function rotation(ay, ax, lean) {
  const cy = Math.cos(ay), sy = Math.sin(ay), cx = Math.cos(ax), sx = Math.sin(ax);
  const cl = Math.cos(lean), sl = Math.sin(lean);
  const a = [cy, sy * sx, sy * cx], b = [0, cx, -sx], c = [-sy, cy * sx, cy * cx];
  return [a, b.map((v, i) => cl * v - sl * c[i]), b.map((v, i) => sl * v + cl * c[i])];
}
// R transposed times v
const rtv = (R, v) => [
  R[0][0] * v[0] + R[1][0] * v[1] + R[2][0] * v[2],
  R[0][1] * v[0] + R[1][1] * v[1] + R[2][1] * v[2],
  R[0][2] * v[0] + R[1][2] * v[1] + R[2][2] * v[2],
];

// ---------------------------------------------------------------- main
export function initParticles({ canvas, section, hud }) {
  let gl;
  try {
    gl = canvas.getContext('webgl2', { antialias: false, alpha: true, premultipliedAlpha: true, powerPreference: 'high-performance' });
  } catch { gl = null; }
  if (!gl) return false;

  let upd, ren;
  try {
    upd = program(gl, UPDATE_VS, UPDATE_FS, ['vPos', 'vVel']);
    ren = program(gl, RENDER_VS, RENDER_FS);
  } catch (err) {
    console.warn('Particles disabled:', err);
    return false;
  }

  const N = MAX_COUNT;  // buffer size; only the first `live` particles are simulated and drawn
  const gainFor = (n) => Math.min(3, Math.max(0.6, Math.sqrt(COUNT / n)));  // fewer particles draw brighter, more draw dimmer
  let live = Math.min(innerWidth, innerHeight) <= 520 ? PHONE_COUNT : COUNT;
  let countGain = gainFor(live);
  hud.count.textContent = live.toLocaleString('en-US');

  // start as a cloud of dust, already hot, so the shape assembles on load
  const start = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const u = rand() * 2 - 1, ph = rand() * Math.PI * 2, s = Math.sqrt(1 - u * u), r = 1.5 + Math.cbrt(rand()) * 3;
    start[i * 3] = s * Math.cos(ph) * r; start[i * 3 + 1] = u * r; start[i * 3 + 2] = s * Math.sin(ph) * r;
  }
  const vel0 = new Float32Array(N * 4);
  for (let i = 0; i < N; i++) vel0[i * 4 + 3] = 0.7 + rand() * 0.3;

  const pos = [buffer(gl, start, gl.DYNAMIC_COPY), buffer(gl, start, gl.DYNAMIC_COPY)];
  const vel = [buffer(gl, vel0, gl.DYNAMIC_COPY), buffer(gl, vel0, gl.DYNAMIC_COPY)];
  // ---- the cycle: every shape except the ones switched off in the picker
  // (js/picker.js). It's the ones left out that are saved, so new shapes start in.
  let shown = SHAPES[0];
  const idOf = (s) => (s === STATUE ? 'statue' : s.car || s.name);
  let skip = new Set();
  try { skip = new Set(JSON.parse(localStorage.getItem(KEY) || '[]')); } catch {}
  // never empty: with every shape switched off, the first stands in
  const cycle = () => { const on = SHAPES.filter((s) => !skip.has(idOf(s))); return on.length ? on : [SHAPES[0]]; };
  const after = (s) => { const on = cycle(), at = SHAPES.indexOf(s); return on.find((c) => SHAPES.indexOf(c) > at) || on[0]; };

  let homeData = shown.make(N);  // kept to compare the sampled positions with
  const homes = buffer(gl, homeData, gl.STATIC_DRAW);

  const updVao = [0, 1].map((i) => vao(gl, [[pos[i], 0, 3], [vel[i], 1, 4], [homes, 2, 3]]));
  // which way each particle faces: four bytes, all zero for anything but a car
  const plain = new Int8Array(N * 4);
  const faces = buffer(gl, plain, gl.STATIC_DRAW);
  const renVao = [0, 1].map((i) => {
    const v = vao(gl, [[pos[i], 0, 3], [vel[i], 1, 4]]);
    gl.bindVertexArray(v);
    gl.bindBuffer(gl.ARRAY_BUFFER, faces);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 3, gl.BYTE, true, 4, 0);
    gl.bindVertexArray(null);
    return v;
  });
  const tf = [0, 1].map((i) => {
    const t = gl.createTransformFeedback();
    gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, t);
    gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, pos[i]);
    gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 1, vel[i]);
    return t;
  });
  gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null);
  gl.bindBuffer(gl.TRANSFORM_FEEDBACK_BUFFER, null);
  gl.bindBuffer(gl.ARRAY_BUFFER, null);
  let cur = 0;

  // ---- integrity: copy a sample of positions aside, and read it a frame or
  // more later, once the GPU is done with it, so nothing ever waits.
  const RUN_BYTES = SAMPLE_RUN * 3 * 4;
  const sampleData = new Float32Array(SAMPLE_RUNS * SAMPLE_RUN * 3);
  let sample = null, sampledAt = -1;   // sample: { sync, buf, starts } while one is on its way
  function takeSample(from) {
    const starts = [], buf = gl.createBuffer(); // a new one each time: Chrome warns if one is reused
    gl.bindBuffer(gl.COPY_READ_BUFFER, from);
    gl.bindBuffer(gl.COPY_WRITE_BUFFER, buf);
    gl.bufferData(gl.COPY_WRITE_BUFFER, SAMPLE_RUNS * RUN_BYTES, gl.STREAM_READ);
    for (let i = 0; i < SAMPLE_RUNS; i++) {
      const at = Math.floor(((live - SAMPLE_RUN) * i) / (SAMPLE_RUNS - 1));
      starts.push(at);
      gl.copyBufferSubData(gl.COPY_READ_BUFFER, gl.COPY_WRITE_BUFFER, at * 12, i * RUN_BYTES, RUN_BYTES);
    }
    gl.bindBuffer(gl.COPY_READ_BUFFER, null);
    gl.bindBuffer(gl.COPY_WRITE_BUFFER, null);
    sample = { sync: gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0), buf, starts };
  }
  function dropSample() {
    if (sample) { gl.deleteSync(sample.sync); gl.deleteBuffer(sample.buf); }
    sample = null;
  }
  // the share of sampled particles that are in place, or null if not ready
  function readSample() {
    if (!sample) return null;
    const state = gl.clientWaitSync(sample.sync, 0, 0);
    if (state === gl.TIMEOUT_EXPIRED) return null;
    const { starts, buf } = sample;
    if (state !== gl.WAIT_FAILED) {
      gl.bindBuffer(gl.COPY_READ_BUFFER, buf);
      gl.getBufferSubData(gl.COPY_READ_BUFFER, 0, sampleData);
      gl.bindBuffer(gl.COPY_READ_BUFFER, null);
    }
    dropSample();
    if (state === gl.WAIT_FAILED) return null;
    let home = 0;
    for (let i = 0; i < SAMPLE_RUNS; i++) for (let k = 0; k < SAMPLE_RUN; k++) {
      const a = (i * SAMPLE_RUN + k) * 3, b = (starts[i] + k) * 3;
      const x = sampleData[a] - homeData[b], y = sampleData[a + 1] - homeData[b + 1], z = sampleData[a + 2] - homeData[b + 2];
      if (x * x + y * y + z * z < IN_PLACE * IN_PLACE) home++;
    }
    return home / (SAMPLE_RUNS * SAMPLE_RUN);
  }

  // ---- the next shape is prepared while idle, so breaking one doesn't stutter
  let next = null, nextHomes = null;
  let hurry = false;     // the shape on screen was switched off: leave as soon as the next is ready
  const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 200));
  const build = (s) => (s.car ? cars[s.car] : s.make)(N);
  // cars take a moment, so a worker builds them; without one, they're built here
  let worker = null, job = 0;
  try {
    worker = new Worker(new URL(`./cars.worker.js${new URL(import.meta.url).search}`, import.meta.url), { type: 'module' });
    worker.onmessage = ({ data: { id, homes: made, faces: facing } }) => {
      made.faces = facing;
      ready(id, made);
    };
    worker.onerror = () => { worker = null; if (!nextHomes) prepare(next, true); };
  } catch { worker = null; }
  function prepare(s, again = false) {
    if (s === next && !again) return;  // made already, or on its way
    next = s; nextHomes = null;
    const id = ++job;
    idle(() => {
      if (id !== job) return;
      if (s.car && worker) worker.postMessage({ id, car: s.car, N });
      else ready(id, build(s));
    });
  }
  function ready(id, made) {
    if (id !== job) return;            // another shape was asked for since
    nextHomes = made;
    if (hurry) morph();
  }

  // ---- HUD
  const pad2 = (n) => String(n).padStart(2, '0');
  // the shape on screen, or the one about to replace it
  const current = () => (cycle().includes(shown) ? shown : after(shown));
  let onList = () => {};   // the picker's redraw
  const setShapeLabel = () => {
    const on = cycle(), s = current();
    hud.shape.textContent = `${pad2(on.indexOf(s) + 1)}/${pad2(on.length)} ${s.name}`;
    onList();
  };
  // the cycle changed: line up the right next shape, and leave this one if it's out
  function refresh() {
    hurry = !cycle().includes(shown);
    setShapeLabel();
    prepare(after(shown), next === STATUE);
    if (hurry && nextHomes) morph();
  }
  hud.count.textContent = live.toLocaleString('en-US');
  // add or drop the statue shape as the find is switched on and off
  function syncStatue() {
    const pet = hasCosmetic('statue') ? shownPet() : null;
    statuePet = pet;
    const at = SHAPES.indexOf(STATUE);
    if (pet) {
      STATUE.name = `${nameOf(readBuddy(), pet.id).toLowerCase()} statue`;
      if (at < 0) SHAPES.push(STATUE);
    } else if (at >= 0) {
      SHAPES.splice(at, 1);
    }
    refresh();
  }
  syncStatue();
  onTrips(syncStatue);
  document.addEventListener('buddy:change', syncStatue);
  addEventListener('storage', (e) => { if (e.key === 'buddy') syncStatue(); });
  let shownIntegrity = -1;

  // ---- theme colors
  let theme = {};
  const readTheme = () => {
    const dark = document.documentElement.dataset.theme !== 'light';
    // the particles are the text color, so they pick up a buddy tint too
    let color = cssColor('--fg').rgba.slice(0, 3).map((v) => (v / 255) * (dark ? 1 : 0.55));
    // the level 5 "crown" tint perk: the shape takes the tint color itself
    if (document.documentElement.dataset.tintPerks?.includes('crown')) {
      const tint = cssColor('--tint').rgba.slice(0, 3).map((v) => v / 255);
      color = dark ? tint.map((v, i) => v * 0.8 + color[i] * 0.2) : tint.map((v) => v * 0.62);
    }
    theme = dark
      ? { color, alpha: 0.3, additive: true }
      : { color, alpha: 0.42, additive: false };
  };
  readTheme();
  onColorChange(readTheme);

  // ---- layout
  let W = 1, H = 1, dpr = 1, proj, scale = 1, density = 1, offset = [0, 0, 0];
  const resize = () => {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = canvas.clientWidth; H = canvas.clientHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    const aspect = W / H;
    proj = perspective(FOV, aspect, 0.1, 50);
    const halfH = Math.tan(FOV / 2) * CAM_Z, halfW = halfH * aspect;
    if (aspect >= 1) { scale = Math.min(0.85, 0.62 * aspect); offset = [halfW * 0.42, 0.1, 0]; }
    else { scale = Math.min(1, Math.max(0.5, aspect * 1.2)); offset = [0, halfH * 0.18, 0]; }
    density = Math.min(1, scale * scale * 1.5); // smaller shape = same particles in less space, so dim them
  };
  resize();
  new ResizeObserver(resize).observe(canvas);

  // ---- pointer
  // path: every point since the last frame, starting where that one left off
  const pointer = { x: 0, y: 0, inside: false, path: [], world: null, wvel: [0, 0, 0] };
  section.addEventListener('pointermove', (e) => {
    // the slider and the picker in the hud aren't part of the scene
    if (e.target.closest?.('.knob, .shape-toggle, .shape-menu')) { pointer.inside = false; pointer.world = null; return; }
    const r = canvas.getBoundingClientRect();
    if (!pointer.inside) pointer.path = [];
    // the browser bundles moves between frames into one event: unpack them
    const moves = e.getCoalescedEvents?.() || [];
    for (const m of moves.length ? moves : [e]) pointer.path.push([m.clientX - r.left, m.clientY - r.top]);
    if (pointer.path.length > 400) pointer.path.splice(1, 200);
    pointer.x = e.clientX - r.left; pointer.y = e.clientY - r.top; pointer.inside = true;
  });
  section.addEventListener('pointerleave', () => { pointer.inside = false; pointer.world = null; });
  // Fingers: a swipe that starts on the shape pushes particles, whichever way it
  // goes; one that starts beside it scrolls the page. It's the move that's
  // cancelled, not the touch, so taps still count as clicks (they close menus).
  const onShape = ({ clientX, clientY }) => {
    const r = canvas.getBoundingClientRect(), unit = H / 2 / (Math.tan(FOV / 2) * CAM_Z);  // px per world unit
    const dx = clientX - r.left - (W / 2 + offset[0] * unit), dy = clientY - r.top - (H / 2 - offset[1] * unit);
    return Math.hypot(dx, dy) < 1.25 * scale * unit;
  };
  let pushing = false;
  canvas.addEventListener('touchstart', (e) => { pushing = e.touches.length === 1 && onShape(e.touches[0]); }, { passive: true });
  canvas.addEventListener('touchmove', (e) => {
    if (pushing && e.touches.length === 1 && e.cancelable) e.preventDefault();
  }, { passive: false });

  // ---- state
  // formedAt: when the shape on screen started to form
  let formedAt = 0, burst = 0, time = 0, ay = 0.4, swing = 0, turntable = 0, last = performance.now(), running = false, raf = 0;

  function morph() {
    if (!nextHomes) nextHomes = build(next);
    gl.bindBuffer(gl.ARRAY_BUFFER, homes);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, nextHomes);
    gl.bindBuffer(gl.ARRAY_BUFFER, faces);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, nextHomes.faces || plain);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
    homeData = nextHomes;
    dropSample();
    shown = next;
    next = nextHomes = null;
    hurry = false;
    setShapeLabel();
    // a car swings round as it forms, to show its front corner first
    if (shown.car) swing = Math.atan2(Math.sin(FRONT - ay), Math.cos(FRONT - ay));
    formedAt = time;
    burst = 2.2;
    prepare(after(shown));
  }

  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, 1 / 30);
    last = now;
    time += dt;
    if (!reduced) ay += dt * 0.12;
    const turn = reduced ? swing : swing * (1 - Math.exp(-1.6 * dt));
    ay += turn; swing -= turn;
    const ax = 0.38 + Math.sin(time * 0.13) * 0.12;
    turntable += ((shown.car ? 1 : 0) - turntable) * (1 - Math.exp(-2.5 * dt));
    const R = rotation(ay, ax * (1 - turntable), ax * turntable);

    // model matrix (column-major) = translate(offset) * rotate * scale
    const M = new Float32Array(16);
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) M[c * 4 + r] = R[r][c] * scale;
    M[12] = offset[0]; M[13] = offset[1]; M[14] = offset[2]; M[15] = 1;
    const V = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, -CAM_Z, 1]);
    const mvp = mul(proj, mul(V, M));

    // the cursor's path, moved into the model's own space
    const th = Math.tan(FOV / 2);
    const aim = ([x, y]) => [((x / W) * 2 - 1) * th * (W / H), (1 - (y / H) * 2) * th, -1];
    const from = rtv(R, [-offset[0], -offset[1], CAM_Z - offset[2]]).map((c) => c / scale);
    const { path } = pointer, points = Math.min(PATH, path.length);
    const rays = new Float32Array(PATH * 3);
    for (let i = 0; i < points; i++) {
      rays.set(rtv(R, aim(path[points < 2 ? 0 : Math.round((i * (path.length - 1)) / (points - 1))])), i * 3);
    }
    pointer.path = pointer.inside ? path.slice(-1) : [];
    let mvel = [0, 0, 0];
    if (pointer.inside) {
      const dw = aim([pointer.x, pointer.y]);
      const ow = [0, 0, CAM_Z];
      // where the ray crosses the shape's plane, for cursor velocity
      const tPlane = (offset[2] - ow[2]) / dw[2];
      const hitW = [ow[0] + dw[0] * tPlane, ow[1] + dw[1] * tPlane, ow[2] + dw[2] * tPlane];
      if (pointer.world) {
        const v = [(hitW[0] - pointer.world[0]) / dt, (hitW[1] - pointer.world[1]) / dt, 0];
        const vl = Math.hypot(...v), cap = 6;
        if (vl > cap) for (let k = 0; k < 3; k++) v[k] *= cap / vl;
        pointer.wvel = v;
      }
      pointer.world = hitW;
      mvel = rtv(R, pointer.wvel).map((c) => c / scale);
    }

    const inPlace = readSample();
    if (inPlace !== null) {
      const integrity = Math.round(inPlace * 100);
      if (integrity !== shownIntegrity) {
        shownIntegrity = integrity;
        hud.int.textContent = `${integrity}%`;
        hud.bar.style.transform = `scaleX(${integrity / 100})`;
      }
      // by now it has had time to form, so it's the cursor holding it apart
      if (inPlace < BREAK_BELOW && time - formedAt > SETTLE) morph();
    }

    // ---- physics step on the GPU
    const nxt = 1 - cur;
    gl.useProgram(upd.p);
    gl.uniform1f(upd.u.uDt, dt);
    gl.uniform1f(upd.u.uTime, time);
    gl.uniform3fv(upd.u.uFrom, from);
    gl.uniform3fv(upd.u.uLook, rtv(R, [0, 0, -1]));
    gl.uniform3fv(upd.u['uPath[0]'], rays);
    gl.uniform1i(upd.u.uPoints, points);
    gl.uniform3fv(upd.u.uMouseVel, mvel);
    gl.uniform1f(upd.u.uRadius, 0.24 / scale);
    gl.uniform1f(upd.u.uBurst, burst);
    burst = 0;
    gl.bindVertexArray(updVao[cur]);
    gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, tf[nxt]);
    gl.enable(gl.RASTERIZER_DISCARD);
    gl.beginTransformFeedback(gl.POINTS);
    gl.drawArrays(gl.POINTS, 0, live);
    gl.endTransformFeedback();
    gl.disable(gl.RASTERIZER_DISCARD);
    gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null);

    // ---- draw
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    if (theme.additive) gl.blendFunc(gl.ONE, gl.ONE);
    else gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(ren.p);
    gl.uniformMatrix4fv(ren.u.uMVP, false, mvp);
    gl.uniform1f(ren.u.uSize, 1.3 * dpr);
    gl.uniform3fv(ren.u.uEye, from);
    gl.uniform3fv(ren.u.uColor, theme.color);
    gl.uniform3fv(ren.u.uHot, [1, 0.3, 0.1]);
    gl.uniform1f(ren.u.uAlpha, Math.min(1, theme.alpha * density * countGain));
    gl.bindVertexArray(renVao[nxt]);
    gl.drawArrays(gl.POINTS, 0, live);
    gl.bindVertexArray(null);
    cur = nxt;
    if (!sample && time - sampledAt > SAMPLE_EVERY) { sampledAt = time; takeSample(pos[cur]); }
  }

  // only run while the hero is on screen
  new IntersectionObserver(([e]) => {
    if (e.isIntersecting && !running) { running = true; last = performance.now(); raf = requestAnimationFrame(frame); }
    else if (!e.isIntersecting && running) { running = false; cancelAnimationFrame(raf); }
  }).observe(section);

  // Particles past `live` keep whatever state they had, so new ones fly in
  // from where they were last (at first, the dust cloud) and assemble.
  return {
    // for the picker: every shape, whether it's in the cycle, and which is on screen
    shapes: () => { const on = cycle(), up = current(); return SHAPES.map((s) => ({ id: idOf(s), name: s.name, on: on.includes(s), up: s === up })); },
    onShapes(fn) { onList = fn; },
    pickShapes(ids) {
      if (!ids.length) return;
      const have = SHAPES.map(idOf);
      // a statue that isn't around right now keeps its setting
      skip = new Set([...[...skip].filter((id) => !have.includes(id)), ...have.filter((id) => !ids.includes(id))]);
      try { if (skip.size) localStorage.setItem(KEY, JSON.stringify([...skip])); else localStorage.removeItem(KEY); } catch {}
      refresh();
    },
    get count() { return live; },
    setCount(n) {
      const was = live;
      live = Math.round(Math.min(MAX_COUNT, Math.max(MIN_COUNT, n)));
      if (live > was) formedAt = time;   // new arrivals aren't damage: wait for them
      dropSample();
      countGain = gainFor(live);
      hud.count.textContent = live.toLocaleString('en-US');
    },
  };
}
