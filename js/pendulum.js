// Three hundred double pendulums, launched a hair apart.
//
// Every pendulum hangs from the same pivot and starts from almost the same
// pose: each one is turned a tiny bit more than the last (SPREAD degrees).
// Sliders under the box change gravity, how many there are, and how far
// apart they launch.
// At first they move as one (a single pendulum that slowly cycles through
// the rainbow), and
// then, within seconds, chaos pulls them apart into a rainbow: a difference
// far too small to see decides where each one ends up.
//
// Click (or press and drag) anywhere inside the dotted circle to choose a new
// launch point for the lower weights; a faint ghost shows the pose first.
// Launching high gives chaos, launching low gives gentle swings that stay
// together much longer.
//
// The physics is the exact equations of motion for two equal arms and weights,
// stepped with Runge–Kutta (RK4) in small steps, so it keeps its energy and
// swings on and on.
//
// While the agent swarm is building the page, the pendulums hang still until
// an agent lifts the lower weights and lets go ("build:grab" and
// "build:release" events, in viewport coordinates).

import { cssColor, onColorChange } from './colors.js';
import { whenWaveReaches } from './theme.js';

export const COUNT = 10;            // pendulums to start with...
export const MAX_COUNT = 1000;      // ...and the most the slider allows
export const SPREAD = 0.001;        // degrees between neighbouring pendulums at launch
const SUBSTEPS = 8;         // per 1/60 s frame
const STEP = 1 / 60;
const MAX_STEPS = 2;        // per frame, so a slow frame can't snowball
export const GRAVITY = 12;  // g ÷ arm length, 1/s², at 1× on the slider: lower is slower and dreamier
export const START_GRAVITY = 0.4;  // the gravity slider's starting point, × GRAVITY
const REACH = 0.44;         // arms together, × the box's smaller side
const TRAIL = 40;           // frames of trail behind each lower weight
const HUE_CYCLE = 6000;     // ms for stacked pendulums to show every color once
const START = [2.2, 2.9];   // arm angles (radians, 0 = hanging) when it starts on its own

export function initPendulum({ box, spreadEl }) {
  const canvas = document.createElement('canvas');
  canvas.className = 'pend-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  box.append(canvas);
  const ctx = canvas.getContext('2d');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // angles (0 = hanging straight down) and angular speeds of each arm
  let count = COUNT, spread = SPREAD, gravity = GRAVITY * START_GRAVITY;
  const t1 = new Float64Array(MAX_COUNT), t2 = new Float64Array(MAX_COUNT);
  const w1 = new Float64Array(MAX_COUNT), w2 = new Float64Array(MAX_COUNT);
  const trail = new Float32Array(MAX_COUNT * TRAIL * 2);
  let trailN = 0, trailHead = 0;

  let W = 0, H = 0, dpr = 1, px = 0, py = 0, L = 1;
  function measure() {
    W = box.clientWidth; H = box.clientHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    px = W / 2; py = H / 2;
    L = (REACH * Math.min(W, H)) / 2;
  }
  measure();

  let aiming = false;             // a hand (or agent) is holding the launch pose
  let started = false;
  let hover = null;               // where a ghost of the launch pose is shown

  // Pose every pendulum at (a1, a2), each turned a tiny bit more than the last.
  let pose = [0, 0];                // the last launch pose
  function launch(a1, a2) {
    pose = [a1, a2];
    const d = (spread * Math.PI) / 180;
    for (let i = 0; i < count; i++) {
      const k = (i - (count - 1) / 2) * d;
      t1[i] = a1 + k; t2[i] = a2 + k;
      w1[i] = w2[i] = 0;
    }
    trailN = 0;
  }
  function hold(a1, a2) {           // all exactly together, not moving
    t1.fill(a1); t2.fill(a2); w1.fill(0); w2.fill(0);
    trailN = 0;
  }

  // The arm angles that put the lower weight at (x, y): two equal arms, so
  // the elbow sits on one side or the other; pick the higher one.
  function reachFor(x, y) {
    const dx = x - px, dy = y - py;
    const d = Math.min(Math.max(Math.hypot(dx, dy), 1e-3), 2 * L * 0.9999);
    const phi = Math.atan2(dx, dy), bend = Math.acos(d / (2 * L));
    const a = [phi + bend, phi - bend], b = [phi - bend, phi + bend];
    return Math.cos(a[0]) < Math.cos(b[0]) ? a : b;   // smaller cos = elbow higher up
  }
  const inCircle = (x, y) => Math.hypot(x - px, y - py) <= 2 * L;

  // ---- physics: exact equations for two equal arms and weights
  // (angular accelerations, with gravity = g ÷ arm length)
  let A1 = 0, A2 = 0;
  function accel(a, b, u, v) {
    const s = Math.sin(a - b), c = Math.cos(a - b);
    const den = 3 - Math.cos(2 * a - 2 * b);
    A1 = (-3 * gravity * Math.sin(a) - gravity * Math.sin(a - 2 * b) - 2 * s * (v * v + u * u * c)) / den;
    A2 = (2 * s * (2 * u * u + 2 * gravity * Math.cos(a) + v * v * c)) / den;
  }
  function step() {
    if (aiming || !started) return;
    const h = STEP / SUBSTEPS, h2 = h / 2;
    for (let i = 0; i < count; i++) {
      let a = t1[i], b = t2[i], u = w1[i], v = w2[i];
      for (let s = 0; s < SUBSTEPS; s++) {           // RK4
        accel(a, b, u, v);
        const k1u = A1, k1v = A2;
        accel(a + u * h2, b + v * h2, u + k1u * h2, v + k1v * h2);
        const k2a = u + k1u * h2, k2b = v + k1v * h2, k2u = A1, k2v = A2;
        accel(a + k2a * h2, b + k2b * h2, u + k2u * h2, v + k2v * h2);
        const k3a = u + k2u * h2, k3b = v + k2v * h2, k3u = A1, k3v = A2;
        accel(a + k3a * h, b + k3b * h, u + k3u * h, v + k3v * h);
        const k4a = u + k3u * h, k4b = v + k3v * h, k4u = A1, k4v = A2;
        a += (h / 6) * (u + 2 * k2a + 2 * k3a + k4a);
        b += (h / 6) * (v + 2 * k2b + 2 * k3b + k4b);
        u += (h / 6) * (k1u + 2 * k2u + 2 * k3u + k4u);
        v += (h / 6) * (k1v + 2 * k2v + 2 * k3v + k4v);
      }
      t1[i] = a; t2[i] = b; w1[i] = u; w2[i] = v;
    }
    // remember where each lower weight was, for the trails (in arm lengths)
    for (let i = 0; i < count; i++) {
      const o = (i * TRAIL + trailHead) * 2;
      trail[o] = Math.sin(t1[i]) + Math.sin(t2[i]);
      trail[o + 1] = Math.cos(t1[i]) + Math.cos(t2[i]);
    }
    trailHead = (trailHead + 1) % TRAIL;
    trailN = Math.min(TRAIL, trailN + 1);
  }

  // ---- start
  const waitForAgents = document.documentElement.classList.contains('build-on');
  if (!waitForAgents && !reduced) { started = true; launch(START[0], START[1]); }
  else hold(0, 0);

  // ---- aiming: press inside the circle, drag to adjust, let go to launch
  const local = (e) => { const r = box.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  function aim(x, y) {
    aiming = true;
    started = true;
    const [a1, a2] = reachFor(x, y);
    hold(a1, a2);
  }
  function letGo() {
    if (!aiming) return;
    aiming = false;
    launch(t1[0], t2[0]);
  }
  // (On touch screens a tap launches, so a finger can still scroll the page.)
  box.addEventListener('pointerdown', (e) => {
    const [x, y] = local(e);
    if (!inCircle(x, y) || e.pointerType === 'touch') return;
    try { box.setPointerCapture(e.pointerId); } catch {}
    box.classList.add('is-aiming');
    aim(x, y);
  });
  box.addEventListener('pointermove', (e) => {
    const [x, y] = local(e);
    const inside = inCircle(x, y);
    box.classList.toggle('can-aim', inside);
    hover = inside && e.pointerType === 'mouse' ? [x, y] : null;
    if (aiming) aim(x, y);
  });
  box.addEventListener('pointerleave', () => { hover = null; });
  box.addEventListener('pointerup', (e) => {
    const [x, y] = local(e);
    if (e.pointerType === 'touch' && inCircle(x, y)) aim(x, y);
    box.classList.remove('is-aiming');
    letGo();
  });
  box.addEventListener('pointercancel', () => { box.classList.remove('is-aiming'); letGo(); });

  // ---- an agent lifts the lower weights and lets go
  box.addEventListener('build:grab', (e) => {
    const [x, y] = local({ clientX: e.detail.x, clientY: e.detail.y });
    aim(x, y);
  });
  box.addEventListener('build:release', () => {
    if (aiming) letGo();
    else if (!started && !reduced) { started = true; launch(START[0], START[1]); }
  });
  // where the agent should reach for, in viewport coordinates
  box.pendulumGeometry = () => {
    const r = box.getBoundingClientRect(), m = count >> 1;
    return {
      x: r.left + px, y: r.top + py, reach: 2 * L,
      bob: { x: r.left + px + L * (Math.sin(t1[m]) + Math.sin(t2[m])), y: r.top + py + L * (Math.cos(t1[m]) + Math.cos(t2[m])) },
    };
  };

  // ---- colors: a rainbow, one hue per pendulum. On the dark theme the colors
  // are painted over each other as they are, so they stay fully colored
  // even while stacked together.
  let dark = true, fg = '', line = '', colors = [];
  const readColors = () => {
    dark = document.documentElement.dataset.theme !== 'light';
    fg = cssColor('--fg').css;
    line = cssColor('--line-strong').css;
    colors = Array.from({ length: count }, (_, i) =>
      `hsl(${Math.round((i / count) * 330)} ${dark ? '95% 60%' : '90% 55%'})`);
  };
  readColors();
  // the canvas sits above the theme wipe, so keep the old colors until the wave gets here
  onColorChange(() => whenWaveReaches(box, () => { readColors(); if (!running) draw(); }));

  const BX = new Float32Array(MAX_COUNT), BY = new Float32Array(MAX_COUNT);
  let lastText = 0;
  function draw() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, W, H);

    // the reach of the arms: click anywhere inside to launch from there
    ctx.strokeStyle = line;
    ctx.lineWidth = 1;
    ctx.setLineDash([2, 5]);
    ctx.beginPath(); ctx.arc(px, py, 2 * L, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);

    // a ghost of the launch pose under the mouse
    if (hover && !aiming) {
      const [a1, a2] = reachFor(hover[0], hover[1]);
      const ex = px + Math.sin(a1) * L, ey = py + Math.cos(a1) * L;
      const bx = ex + Math.sin(a2) * L, by = ey + Math.cos(a2) * L;
      ctx.strokeStyle = fg;
      ctx.globalAlpha = 0.4;
      ctx.setLineDash([3, 4]);
      ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(ex, ey); ctx.lineTo(bx, by); ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath(); ctx.arc(bx, by, 5, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = 1;
    }

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Pendulums moving together sit exactly on top of each other, so only the
    // last one drawn shows. Which one goes last turns slowly round the rainbow,
    // so even stacked they keep changing color.
    const shift = Math.floor(((performance.now() / HUE_CYCLE) % 1) * count);

    // trails, fading out behind each lower weight
    if (trailN > 1) {
      ctx.lineWidth = 1;
      const BATCHES = 4, per = Math.ceil(trailN / BATCHES);
      const start = (trailHead - trailN + TRAIL) % TRAIL;
      for (let q = 0; q < count; q++) {
        const i = (q + shift) % count;
        ctx.strokeStyle = colors[i];
        for (let k = 0; k < trailN - 1; k += per) {
          ctx.globalAlpha = ((k + per) / trailN) ** 2 * 0.5;
          ctx.beginPath();
          for (let m = k; m <= Math.min(trailN - 1, k + per); m++) {
            const o = (i * TRAIL + ((start + m) % TRAIL)) * 2;
            const x = px + trail[o] * L, y = py + trail[o + 1] * L;
            m === k ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
          }
          ctx.stroke();
        }
      }
    }

    // arms
    ctx.lineWidth = 1.4;
    ctx.globalAlpha = 0.75;
    for (let k = 0; k < count; k++) {
      const i = (k + shift) % count;
      const ex = px + Math.sin(t1[i]) * L, ey = py + Math.cos(t1[i]) * L;
      const bx = ex + Math.sin(t2[i]) * L, by = ey + Math.cos(t2[i]) * L;
      BX[i] = bx; BY[i] = by;
      ctx.strokeStyle = colors[i];
      ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(ex, ey); ctx.lineTo(bx, by); ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.fillStyle = fg;
    ctx.beginPath(); ctx.arc(px, py, 3, 0, Math.PI * 2); ctx.fill();

    // how far apart the lower weights have drifted, a few times a second
    const t = performance.now();
    if (t - lastText > 150) {
      lastText = t;
      let mx = 0, my = 0, far = 0;
      for (let i = 0; i < count; i++) { mx += BX[i]; my += BY[i]; }
      mx /= count; my /= count;
      for (let i = 0; i < count; i++) far = Math.max(far, Math.hypot(BX[i] - mx, BY[i] - my));
      spreadEl.textContent = `${Math.round(far)}px`;
    }
  }

  // ---- loop: only while the box is on screen
  let running = false, raf = 0, last = 0, acc = 0;
  function frame(now) {
    raf = requestAnimationFrame(frame);
    acc += Math.min(MAX_STEPS * STEP, (now - last) / 1000);
    last = now;
    while (acc >= STEP) { step(); acc -= STEP; }
    draw();
  }
  new IntersectionObserver(([e]) => {
    if (e.isIntersecting && !running) { running = true; last = performance.now(); raf = requestAnimationFrame(frame); }
    else if (!e.isIntersecting && running) { running = false; cancelAnimationFrame(raf); }
  }).observe(box);
  new ResizeObserver(() => { measure(); if (!running) draw(); }).observe(box);
  draw();

  // ---- the sliders
  // A new count or spread starts the pendulums again from the last launch
  // pose (or keeps them hanging, if they haven't been launched yet).
  const restart = () => {
    if (aiming || !started) hold(t1[0], t2[0]);
    else launch(pose[0], pose[1]);
    if (!running) draw();
  };
  return {
    setGravity(g) { gravity = g; },
    setCount(n) {
      count = Math.max(1, Math.min(MAX_COUNT, Math.round(n)));
      readColors();
      restart();
    },
    setSpread(deg) { spread = deg; restart(); },
  };
}
