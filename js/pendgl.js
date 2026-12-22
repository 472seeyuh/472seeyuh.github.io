// Draws the pendulums and their trails on the graphics card (WebGL2), for
// js/pendulum.js.
//
// Each pendulum's recent past is kept in a texture: one row per moment, one
// texel per pendulum, holding its two angles and how fast each was turning.
// Between two moments the vertex shader follows the smooth curve that has
// those angles and speeds at its ends, then works out where the weight was.
// So a trail is a true curve however fast the pendulum swings, not a line
// from point to point. Only the newest rows are sent each frame.

const VERT = `#version 300 es
precision highp float;
precision highp sampler2D;
uniform sampler2D uHist;     // x: pendulum, y: moment -> angle 1, angle 2, speed 1, speed 2
uniform vec2 uView, uPivot;  // the canvas and the pivot, in device pixels
uniform float uL, uWidth, uAlpha, uH, uLight, uSat;
uniform int uCount, uShift, uRows, uHead, uLen, uSub, uMode;
out vec4 vColor;
out float vSide;
const float TAU = 6.283185307179586;

vec4 at(int i, int j) {      // j: 0 is the oldest moment, uLen - 1 the newest
  return texelFetch(uHist, ivec2(i, (uHead - uLen + 1 + j + uRows) % uRows), 0);
}
vec3 hsl(float h) {
  vec3 k = mod(vec3(0., 8., 4.) + h * 12., 12.);
  return uLight - uSat * min(uLight, 1. - uLight) * clamp(min(k - 3., 9. - k), -1., 1.);
}
void main() {
  // which pendulum: the order they're painted in turns round the rainbow
  int i = (gl_InstanceID + uShift) % uCount;
  float side = (gl_VertexID & 1) == 0 ? -1. : 1.;
  vec2 p, dir;
  float alpha = uAlpha;
  if (uMode == 0) {                                   // the trail
    int s = gl_VertexID >> 1;
    int j = min(s / uSub, uLen - 2);
    float t = float(s - j * uSub) / float(uSub), t2 = t * t, t3 = t2 * t;
    vec4 a = at(i, j), b = at(i, j + 1);
    vec2 d = b.xy - a.xy;
    d -= TAU * round(d / TAU);                        // angles are stored within one turn
    vec2 m0 = a.zw * uH, m1 = b.zw * uH;
    vec2 q = a.xy + (3. * t2 - 2. * t3) * d + (t3 - 2. * t2 + t) * m0 + (t3 - t2) * m1;
    vec2 v = (6. * t - 6. * t2) * d + (3. * t2 - 4. * t + 1.) * m0 + (3. * t2 - 2. * t) * m1;
    p = uL * (vec2(sin(q.x), cos(q.x)) + vec2(sin(q.y), cos(q.y)));
    dir = v.x * vec2(cos(q.x), -sin(q.x)) + v.y * vec2(cos(q.y), -sin(q.y));
    alpha *= pow(float(s) / float((uLen - 1) * uSub), 1.6);
  } else {                                            // an arm: 1 pivot to elbow, 2 elbow to weight
    vec4 a = at(i, uLen - 1);
    vec2 e = uL * vec2(sin(a.x), cos(a.x)), w = uL * vec2(sin(a.y), cos(a.y));
    dir = uMode == 1 ? e : w;
    p = (uMode == 1 ? vec2(0) : e) + (gl_VertexID > 1 ? dir : vec2(0));
  }
  float len = length(dir);
  dir = len > 1e-6 ? dir / len : vec2(1, 0);
  // half the line's width, and half a pixel more to fade its edge out
  float r = uWidth * .5 + .5;
  vSide = side * r;
  p = uPivot + p + vec2(-dir.y, dir.x) * vSide;
  gl_Position = vec4(p / uView * vec2(2, -2) + vec2(-1, 1), 0, 1);
  vColor = vec4(hsl(floor(float(i) / float(uCount) * 330. + .5) / 360.), alpha);
}`;

const FRAG = `#version 300 es
precision highp float;
uniform float uWidth;
in vec4 vColor;
in float vSide;
out vec4 color;
void main() {
  float a = vColor.a * clamp(uWidth * .5 + .5 - abs(vSide), 0., 1.);
  color = vec4(vColor.rgb * a, a);
}`;

// hist: the history (rows × max × 4 floats); h: seconds between two rows.
// Returns null if this browser can't, or an object with draw(...).
export function initPendGL({ canvas, hist, rows, max, h, onRestore }) {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: false, premultipliedAlpha: true });
  if (!gl || gl.getParameter(gl.MAX_TEXTURE_SIZE) < max) return null;
  let prog, u, lost = false, stale = true;

  function build() {
    prog = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      gl.attachShader(prog, s);
    }
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      if (gl.isContextLost()) return;
      throw new Error(gl.getProgramInfoLog(prog) + [...gl.getAttachedShaders(prog)].map((s) => gl.getShaderInfoLog(s)).join('\n'));
    }
    u = new Proxy({}, { get: (c, k) => (c[k] ??= gl.getUniformLocation(prog, k)) });
    gl.useProgram(prog);
    gl.bindVertexArray(gl.createVertexArray());
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, max, rows);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    stale = true;
  }
  build();
  // a phone may take the graphics card away while the page is in the background
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; });
  canvas.addEventListener('webglcontextrestored', () => { lost = false; build(); onRestore(); });

  // fresh: how many rows are new since the last draw; len: rows in the trail
  function draw({ count, shift, head, len, fresh, sub, dpr, px, py, L, dark }) {
    if (lost) return;
    const n = stale ? rows : Math.min(fresh, rows), w = stale ? max : count;
    for (let k = 0; k < n; k++) {
      const r = (head - k + rows) % rows;
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, r, w, 1, gl.RGBA, gl.FLOAT, hist, r * max * 4);
    }
    stale = false;

    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(u.uView, canvas.width, canvas.height);
    gl.uniform2f(u.uPivot, px * dpr, py * dpr);
    gl.uniform1f(u.uL, L * dpr);
    gl.uniform1f(u.uH, h);
    gl.uniform1f(u.uSat, dark ? 0.95 : 0.9);
    gl.uniform1f(u.uLight, dark ? 0.6 : 0.55);
    gl.uniform1i(u.uCount, count);
    gl.uniform1i(u.uShift, shift);
    gl.uniform1i(u.uRows, rows);
    gl.uniform1i(u.uHead, head);
    gl.uniform1i(u.uLen, len);
    gl.uniform1i(u.uSub, sub);

    // the trails first, all the arms over them
    if (len > 1) {
      gl.uniform1i(u.uMode, 0);
      gl.uniform1f(u.uWidth, dpr);
      gl.uniform1f(u.uAlpha, 0.5);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, ((len - 1) * sub + 1) * 2, count);
    }
    gl.uniform1f(u.uWidth, 1.4 * dpr);
    gl.uniform1f(u.uAlpha, 0.75);
    for (const mode of [1, 2]) {
      gl.uniform1i(u.uMode, mode);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
    }
  }
  return { draw };
}
