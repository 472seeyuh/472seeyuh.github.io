// A swarm of agent cursors that types the page out as you scroll.
//
// Every element marked data-build starts hidden, with a dashed scaffold in
// its place. When it scrolls into view, the next free agent flies over and
// types it out, character by character, highlighted in the agent's color
// with a blinking caret. The box of cats (data-build="cats")
// is filled instead: the agent sweeps across its top, dropping cats in. And
// the double pendulum (data-build="pendulum") is set going: the agent takes
// the lower weights, lifts them up over the top, and lets go.
//
// The page is fully readable without this. Hiding only happens while the
// html element has the .build-on class, and every piece of split text keeps
// an unsplit copy for screen readers. Elements marked data-live (values that
// scripts keep updating) are left alone.

import { PETS } from './pets.js';
import { readBuddy, nameOf } from './progress.js';
import { hasCosmetic } from './trips.js';

const AGENTS = [
  ['agent-01', '#ff4d1a'],
  ['agent-02', '#4d8dff'],
  ['agent-03', '#19c37d'],
  ['agent-04', '#ffb800'],
  ['agent-05', '#b779ff'],
  ['agent-06', '#ff5ca8'],
];
// With the "crew badges" find from expeditions (js/trips.js), the agents are
// your buddies instead: your buddy first, then the rest of your collection.
function crewOf() {
  if (!hasCosmetic('crew')) return AGENTS;
  const buddy = readBuddy(), owned = buddy.owned || {};
  const mine = PETS.filter((p) => owned[p.id] > 0).sort((a, b) => (b.id === buddy.active) - (a.id === buddy.active));
  return AGENTS.map((a, i) => (mine[i] ? [nameOf(buddy, mine[i].id).toLowerCase(), mine[i].tint] : a));
}
const IDLE_LINGER = 2200;   // ms an idle agent hangs around before leaving the screen
const TYPE_TIME = 1500;     // ms to type one element, roughly, however long it is
const CAT_DROP_EVERY = 28;  // ms between cats
const CARET_HOLD = 1100;    // ms the highlight and caret stay after typing ends
const LIFT_TIME = 1300;     // ms to lift the pendulum's lower weight
const LIFT_TO = 2.5;        // radians from hanging, where the agent lets go

const CURSOR_SVG =
  '<svg width="16" height="20" viewBox="0 0 16 20" aria-hidden="true">' +
  '<path d="M1.5 1.5v14.6l3.9-3.8 2.7 6.2 2.5-1.1-2.7-6.1h5.6z" fill="var(--c)" stroke="var(--bg)" stroke-width="1.2" stroke-linejoin="round"/></svg>';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const isGlyph = (ch) => !ch.classList.contains('sp');
const el = (tag, cls) => { const e = document.createElement(tag); if (cls) e.className = cls; return e; };

// Split every text node inside root into per-character spans (for the eye),
// next to an untouched copy (for screen readers). Returns the character spans
// in order, plus the [copy, spans] pairs so they can be swapped back to plain
// text once typed (so copy and paste doesn't pick up both).
function splitText(root) {
  const chars = [];
  const pairs = [];
  const walk = (node) => {
    for (const child of [...node.childNodes]) {
      if (child.nodeType === Node.TEXT_NODE) {
        const text = child.textContent;
        if (!text.trim()) continue;
        const sr = el('span', 'sr-only');
        sr.textContent = text;
        const vis = el('span');
        vis.setAttribute('aria-hidden', 'true');
        for (const part of text.split(/(\s+)/)) {
          if (!part) continue;
          if (/^\s+$/.test(part)) {         // spaces are typed (and highlighted) too
            const s = el('span', 'ch sp');
            s.textContent = part;
            vis.append(s);
            chars.push(s);
            continue;
          }
          const word = el('span', 'w');
          for (const ch of part) {
            const s = el('span', 'ch');
            s.textContent = ch;
            word.append(s);
            chars.push(s);
          }
          vis.append(word);
        }
        child.replaceWith(sr, vis);
        pairs.push([sr, vis]);
      } else if (child.nodeType === Node.ELEMENT_NODE && child.getAttribute('aria-hidden') !== 'true' && !child.hasAttribute('data-live')) {
        walk(child);
      }
    }
  };
  walk(root);
  return { chars, pairs };
}

export function initSwarm({ meter }) {
  const root = document.documentElement;
  if (!root.classList.contains('build-on')) return; // reduced motion: everything is already shown

  const meterPct = meter.querySelector('.build-pct');
  const targets = [...document.querySelectorAll('[data-build]')].map((node) => {
    const kind = ['cats', 'pendulum'].includes(node.dataset.build) ? node.dataset.build : 'type';
    const { chars = null, pairs = [] } = kind === 'type' ? splitText(node) : {};
    return { el: node, kind, chars, pairs, built: false, assigned: false, scaffold: null };
  });

  // ---- scaffolds (dashed placeholders)
  const scaffoldLayer = el('div', 'scaffolds');
  scaffoldLayer.setAttribute('aria-hidden', 'true');
  document.body.append(scaffoldLayer);
  for (const t of targets) {
    t.scaffold = el('div', 'scaffold');
    const cls = t.el.classList[0];
    t.scaffold.dataset.tag = `<${t.el.tagName.toLowerCase()}${cls ? '.' + cls : ''}>`;
    scaffoldLayer.append(t.scaffold);
  }
  const layout = () => {
    for (const t of targets) {
      if (t.built) continue;
      const r = t.el.getBoundingClientRect();
      const s = t.scaffold.style;
      s.transform = `translate(${r.left + scrollX}px, ${r.top + scrollY}px)`;
      s.width = `${r.width}px`;
      s.height = `${r.height}px`;
    }
  };
  layout();
  new ResizeObserver(layout).observe(document.body);
  document.fonts?.ready.then(layout);

  // ---- which targets are on screen
  const visible = new Set();
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) e.isIntersecting ? visible.add(e.target) : visible.delete(e.target);
  }, { rootMargin: '0px 0px -6% 0px' });
  targets.forEach((t) => io.observe(t.el));

  // ---- progress meter
  let builtCount = 0;
  meter.hidden = false;
  const updateMeter = () => {
    meterPct.textContent = `${Math.round((builtCount / targets.length) * 100)}%`;
    if (builtCount === targets.length) setTimeout(() => { meter.hidden = true; }, 1600);
  };
  updateMeter();

  // Back to plain text (so copy and paste doesn't pick up the text twice).
  const restore = (t) => {
    t.el.classList.remove('hl-on');
    for (const [sr, vis] of t.pairs) { sr.replaceWith(document.createTextNode(sr.textContent)); vis.remove(); }
    t.pairs = [];
  };

  // linger: keep the highlight and blinking caret for a moment, then fade them
  function finish(t, linger = false) {
    if (t.built) return;
    t.built = true;
    if (linger) {
      setTimeout(() => {
        t.el.classList.remove('hl-on');           // the highlight fades out
        t.el.querySelector('.cur')?.classList.remove('cur');
        setTimeout(() => restore(t), 550);
      }, CARET_HOLD);
    } else {
      restore(t);
    }
    if (t.kind === 'cats') t.el.dispatchEvent(new CustomEvent('build:dropall'));
    if (t.kind === 'pendulum') t.el.dispatchEvent(new CustomEvent('build:release'));
    t.el.classList.remove('is-typing');
    t.el.classList.add('is-built');
    t.scaffold.classList.add('gone');
    setTimeout(() => t.scaffold.remove(), 400);
    io.unobserve(t.el);
    visible.delete(t.el);
    builtCount++;
    updateMeter();
  }

  // ---- agents
  const layer = el('div', 'swarm');
  layer.setAttribute('aria-hidden', 'true');
  document.body.append(layer);
  const agents = crewOf().map(([name, color], i) => {
    const node = el('div', 'agent');
    node.style.setProperty('--c', color);
    node.innerHTML = `${CURSOR_SVG}<span class="tag"></span>`;
    node.querySelector('.tag').textContent = name;   // a buddy's name is typed in by the visitor
    layer.append(node);
    return {
      i, node,
      x: innerWidth + 40 + i * 16, y: innerHeight * (0.55 + i * 0.06),
      vx: 0, vy: 0, tx: 0, ty: 0,
      job: null, idleAt: -Infinity, anchor: null,
    };
  });

  const nextTarget = () => targets.find((t) => !t.built && !t.assigned && visible.has(t.el));

  function assign(a, t, now) {
    t.assigned = true;
    const r = t.el.getBoundingClientRect();
    if (r.bottom < 0 || r.top > innerHeight || (t.kind === 'type' && !t.chars.some(isGlyph))) { finish(t); return; }
    a.job = { t, phase: 'approach', start: now };
    a.anchor = null;
  }

  function work(a, now) {
    const job = a.job, t = job.t;
    if (t.built && job.phase !== 'leave') { a.job = null; a.idleAt = now; return; }
    const r = t.el.getBoundingClientRect();
    switch (job.phase) {
      case 'approach': {
        let sx = r.left + 24, sy = r.top + 14;
        if (t.kind === 'type') { const c = t.chars.find(isGlyph).getBoundingClientRect(); sx = c.left; sy = c.top + c.height * 0.75; }
        if (t.kind === 'pendulum' && t.el.pendulumGeometry) { const g = t.el.pendulumGeometry(); sx = g.bob.x; sy = g.bob.y; }
        a.tx = sx; a.ty = sy;
        if (Math.hypot(a.x - sx, a.y - sy) < 10 || now - job.start > 1800) {
          t.el.classList.add('is-typing');
          t.scaffold.classList.add('gone');
          job.i = 0;
          job.next = now;
          if (t.kind === 'type') {
            job.phase = 'type';
            t.el.style.setProperty('--hl', AGENTS[a.i][1]);
            t.el.classList.add('hl-on');
            job.delay = clamp(TYPE_TIME / t.chars.length, 8, 55);
          } else if (t.kind === 'pendulum') {
            if (!t.el.pendulumGeometry) { finish(t); job.phase = 'leave'; job.until = now; break; }
            job.phase = 'lift';
            job.start = now;
          } else {
            job.phase = 'drop';
            job.total = +t.el.dataset.held || 0;
          }
        }
        break;
      }
      case 'type': {
        const chars = t.chars;
        while (job.i < chars.length && now >= job.next) {
          const ch = chars[job.i++];
          ch.classList.add('on');
          if (isGlyph(ch)) {                        // move the caret (not onto spaces, which may collapse)
            job.cur?.classList.remove('cur');
            ch.classList.add('cur');
            job.cur = ch;
          }
          job.next += job.delay * (0.4 + Math.random() * 1.2);
        }
        if (job.cur) {
          const c = job.cur.getBoundingClientRect();
          a.tx = c.right + 4;
          a.ty = c.top + c.height * 0.75;
        }
        if (job.i >= chars.length) { finish(t, true); job.phase = 'leave'; job.until = now + 260; }
        break;
      }
      case 'drop': {
        // sweep back and forth along the top of the box, dropping a cat each step
        const p = job.i / Math.max(1, job.total);
        a.tx = r.left + r.width * (0.5 - 0.44 * Math.cos(p * Math.PI * 3));
        a.ty = r.top + 14;
        while (job.i < job.total && now >= job.next) {
          t.el.dispatchEvent(new CustomEvent('build:drop', { detail: { x: a.x } }));
          job.i++;
          job.next += CAT_DROP_EVERY;
        }
        if (job.i >= job.total) { finish(t); job.phase = 'leave'; job.until = now + 300; }
        break;
      }
      case 'lift': {
        // carry the lower weight round in an arc, up over the top, then let go
        const g = t.el.pendulumGeometry();
        const p = Math.min(1, (now - job.start) / LIFT_TIME);
        const ease = p * p * (3 - 2 * p);
        const ang = LIFT_TO * ease;                 // 0 = hanging straight down
        a.tx = g.x + Math.sin(ang) * g.reach * 0.98;
        a.ty = g.y + Math.cos(ang) * g.reach * 0.98;
        t.el.dispatchEvent(new CustomEvent('build:grab', { detail: { x: a.x, y: a.y } }));
        if (now - job.start > LIFT_TIME + 250) {
          t.el.dispatchEvent(new CustomEvent('build:release'));
          finish(t);
          job.phase = 'leave';
          job.until = now + 300;
        }
        break;
      }
      case 'leave':
        if (now >= job.until) { a.job = null; a.idleAt = now; }
        break;
    }
  }

  function idle(a, now) {
    if (!a.anchor) a.anchor = { x: a.x, y: a.y };
    if (now - a.idleAt < IDLE_LINGER) {
      a.tx = a.anchor.x + Math.sin(now / 650 + a.i) * 22;
      a.ty = a.anchor.y + Math.cos(now / 820 + a.i * 2) * 16;
    } else {
      a.tx = innerWidth + 60 + a.i * 12;
      a.ty = clamp(a.anchor.y, 40, innerHeight - 40);
    }
  }

  function move(a, dt) {
    const k = !a.job ? 26 : a.job.phase === 'approach' ? 110 : 240;
    const c = 2 * Math.sqrt(k) * 0.85;
    a.vx += ((a.tx - a.x) * k - a.vx * c) * dt;
    a.vy += ((a.ty - a.y) * k - a.vy * c) * dt;
    a.x += a.vx * dt;
    a.y += a.vy * dt;
    a.node.style.transform = `translate3d(${a.x.toFixed(1)}px, ${a.y.toFixed(1)}px, 0)`;
  }

  let last = performance.now(), raf = 0;
  function tick(now) {
    raf = requestAnimationFrame(tick);
    const dt = Math.min(0.033, (now - last) / 1000);
    last = now;
    for (const a of agents) {
      if (!a.job) { const t = nextTarget(); if (t) assign(a, t, now); }
      if (a.job) work(a, now); else idle(a, now);
      move(a, dt);
    }
    // all done and everyone has left: stop for good
    if (builtCount === targets.length && agents.every((a) => !a.job && a.x > innerWidth + 20)) {
      cancelAnimationFrame(raf);
      layer.remove();
      scaffoldLayer.remove();
    }
  }
  raf = requestAnimationFrame(tick);

  // ---- skip: click the meter to finish everything now
  meter.addEventListener('click', () => {
    targets.forEach(finish);
    agents.forEach((a) => { a.job = null; a.idleAt = -Infinity; a.anchor = { x: a.x, y: a.y }; });
  });

  window.__swarmReady = true;
}
