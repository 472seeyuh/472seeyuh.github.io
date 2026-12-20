// Buddies: collect little pixel-art pets.
//
// Every FREE_EVERY you get a free roll; every SPECIAL_EVERY a special roll
// with better odds of something rare (odds are in js/pets.js). The pet you
// rolled last (or picked from your collection) is your buddy: it sits at the
// bottom of the screen and now and then wanders off somewhere, then rests.
// Click it and it hops; drag it to pick it up and put it somewhere else
// (it swings as you move it, and glides a little if you let go mid-throw). Rarer pets are drawn at higher resolution, so they
// show up bigger (PX screen pixels per pet pixel), and each one you own
// unlocks its color as a tint for the site (js/tint.js).
//
// The "buddy" button in the top bar turns the whole thing on and off.
// Everything (collection, timers, on/off) is saved in this browser's
// localStorage, so the timers keep running across visits.

import { PETS, RARITIES, paintPet, petPixels } from './pets.js';
import { cssColor, onColorChange } from './colors.js';
import { whenWaveReaches } from './theme.js';

const FREE_EVERY = 5 * 60 * 1000;
const SPECIAL_EVERY = 15 * 60 * 1000;
const KEY = 'buddy';
const SPIN_TIME = 1600;      // ms the roll spins before landing
const PX = 3;                // screen px per pet pixel: 54px for a house pet, 102px for a legend
const SPEED = 70;            // px per second when wandering
const REST = [5000, 14000];  // ms the buddy rests between wanders

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const byId = Object.fromEntries(PETS.map((p) => [p.id, p]));
const rand = (a, b) => a + Math.random() * (b - a);

function load() {
  try { return { ...defaults(), ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return defaults(); }
}
function defaults() {
  return { on: true, folded: innerWidth < 600, owned: {}, active: null, lastFree: 0, lastSpecial: 0 };
}

export function initBuddy({ toggle }) {
  const state = load();
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {} };

  // ---- the dock: rolls, result, collection
  const dock = document.createElement('section');
  dock.className = 'buddy-dock mono';
  dock.setAttribute('aria-label', 'Buddies');
  dock.innerHTML = `
    <div class="bd-head">
      <button class="bd-fold" type="button" aria-expanded="true">buddies</button>
      <span class="bd-ready"></span>
      <span class="bd-owned"></span>
    </div>
    <div class="bd-body">
      <div class="bd-stage">
        <canvas class="bd-reel" aria-hidden="true"></canvas>
        <p class="bd-result" aria-live="polite"><b>no buddy yet</b><span>roll to get one</span></p>
      </div>
      <div class="bd-rolls">
        <button class="bd-roll" type="button" data-kind="free"><span>roll</span><span class="bd-time"></span></button>
        <button class="bd-roll" type="button" data-kind="special"><span>special</span><span class="bd-time"></span></button>
      </div>
      <p class="bd-odds">odds of rare+: roll ${oddsRare("free")}%, special ${oddsRare("special")}%</p>
      <ul class="bd-grid"></ul>
    </div>`;
  document.body.append(dock);
  const $ = (s) => dock.querySelector(s);
  const reel = $('.bd-reel'), result = $('.bd-result'), stage = $('.bd-stage');
  const fold = $('.bd-fold'), ready = $('.bd-ready'), owned = $('.bd-owned');
  const rollBtn = { free: $('[data-kind="free"]'), special: $('[data-kind="special"]') };
  const grid = $('.bd-grid');

  // one cell per pet: owned ones in color, the rest as silhouettes
  const cells = PETS.map((pet) => {
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `bd-cell r-${pet.rarity}`;
    const c = document.createElement('canvas');
    b.append(c);
    li.append(b);
    grid.append(li);
    b.addEventListener('click', () => {
      if (!state.owned[pet.id] || spinning) return;
      state.active = pet.id;
      save();
      delete result.dataset.fresh;   // show the chosen buddy, not the last roll
      stage.className = 'bd-stage';
      render();
      hop();
    });
    return { pet, b, c };
  });

  // ---- the buddy itself
  const pet = document.createElement('canvas');
  pet.className = 'buddy-pet';
  pet.setAttribute('aria-hidden', 'true');
  document.body.append(pet);
  const say = document.createElement('span');
  say.className = 'buddy-say mono';
  say.setAttribute('aria-hidden', 'true');
  document.body.append(say);

  let shade = null, SIZE = 54;
  const readShade = () => { shade = cssColor('--line-strong').rgba; };
  readShade();
  // the dock keeps the old theme during a theme wipe until the wave reaches it
  onColorChange(() => whenWaveReaches(dock, () => { readShade(); render(); }));

  function render() {
    const on = state.on;
    toggle.setAttribute('aria-pressed', String(on));
    toggle.querySelector('.buddy-state').textContent = on ? 'on' : 'off';
    dock.hidden = !on;
    pet.hidden = !on || !state.active;
    dock.classList.toggle('is-folded', state.folded);
    fold.setAttribute('aria-expanded', String(!state.folded));
    const n = PETS.filter((p) => state.owned[p.id]).length;
    owned.textContent = `${n}/${PETS.length}`;
    for (const { pet: p, b, c } of cells) {
      const have = state.owned[p.id] || 0;
      paintPet(c, p, have ? null : shade);
      b.disabled = !have;
      b.classList.toggle('is-active', state.active === p.id);
      b.title = have ? `${p.name} · ${p.rarity}${have > 1 ? ` · ×${have}` : ''}` : `??? · ${p.rarity}`;
      b.setAttribute('aria-label', have ? `${p.name}, ${p.rarity}${state.active === p.id ? ', your buddy' : ''}` : `not found yet, ${p.rarity}`);
    }
    if (state.active) {
      paintPet(pet, byId[state.active]);
      const was = SIZE;
      SIZE = petPixels(byId[state.active]).size * PX;
      pet.style.width = pet.style.height = `${SIZE}px`;
      y += was - SIZE;   // a bigger buddy grows upward, feet where they were
    }
    if (state.active && !spinning) {
      paintPet(reel, byId[state.active]);
      if (!result.dataset.fresh) showResult(byId[state.active], null);
    }
    tickTimers();
    running ? null : start();
  }

  function showResult(p, note) {
    const res = petPixels(p).size - 2;
    result.innerHTML = `<b>${p.name}</b><span class="r-${p.rarity}">${p.rarity} · ${res}×${res}</span>${note ? `<span>${note}${note === 'new' ? ' · tint unlocked' : ''}</span>` : ''}`;
  }

  // ---- timers
  const left = (kind) => {
    const last = kind === 'free' ? state.lastFree : state.lastSpecial;
    return Math.max(0, last + (kind === 'free' ? FREE_EVERY : SPECIAL_EVERY) - Date.now());
  };
  const mmss = (ms) => { const s = Math.ceil(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  function tickTimers() {
    let any = false;
    for (const kind of ['free', 'special']) {
      const ms = left(kind);
      rollBtn[kind].disabled = ms > 0 || spinning;
      rollBtn[kind].querySelector('.bd-time').textContent = ms > 0 ? mmss(ms) : 'ready';
      if (ms === 0) any = true;
    }
    ready.textContent = any ? 'roll ready' : '';
  }
  setInterval(() => { if (state.on) tickTimers(); }, 1000);

  // ---- rolling
  function pick(kind) {
    const weights = RARITIES.map((r) => r[kind]);
    let x = Math.random() * weights.reduce((a, b) => a + b, 0), tier = RARITIES[0].id;
    for (let i = 0; i < RARITIES.length; i++) { x -= weights[i]; if (x < 0) { tier = RARITIES[i].id; break; } }
    const pool = PETS.filter((p) => p.rarity === tier);
    return pool[(Math.random() * pool.length) | 0];
  }

  let spinning = false;
  function roll(kind) {
    if (spinning || left(kind) > 0) return;
    const won = pick(kind);
    if (kind === 'free') state.lastFree = Date.now(); else state.lastSpecial = Date.now();
    save();
    spinning = true;
    tickTimers();
    result.dataset.fresh = '1';
    result.innerHTML = '<b>rolling…</b><span>&nbsp;</span>';
    stage.className = 'bd-stage';
    const land = () => {
      spinning = false;
      const count = (state.owned[won.id] || 0) + 1;
      state.owned[won.id] = count;
      state.active = won.id;
      save();
      if (count === 1) document.dispatchEvent(new CustomEvent('buddy:new', { detail: won }));
      paintPet(reel, won);
      showResult(won, count === 1 ? 'new' : `×${count}`);
      stage.classList.add(`hit-${won.rarity}`);
      render();
      if (!pet.hidden) hop();
    };
    if (reduced) { land(); return; }
    // the reel flicks through pets, slowing down, then lands
    const t0 = performance.now();
    let next = 0;
    const spin = (now) => {
      const p = (now - t0) / SPIN_TIME;
      if (p >= 1) { land(); return; }
      if (now >= next) {
        paintPet(reel, PETS[(Math.random() * PETS.length) | 0]);
        next = now + 40 + 260 * p * p;
      }
      requestAnimationFrame(spin);
    };
    requestAnimationFrame(spin);
  }
  rollBtn.free.addEventListener('click', () => roll('free'));
  rollBtn.special.addEventListener('click', () => roll('special'));
  fold.addEventListener('click', () => { state.folded = !state.folded; save(); render(); });
  toggle.addEventListener('click', () => { state.on = !state.on; save(); render(); });

  // ---- wandering
  const home = () => ({
    x: Math.max(8, (dock.hidden ? innerWidth : dock.getBoundingClientRect().left) - SIZE - 16),
    y: innerHeight - SIZE - 14,
  });
  let x = 0, y = 0, tx = 0, ty = 0, dir = 1, mode = 'rest', until = 0, jump = 0, placed = false;
  let running = false, last = 0;
  // picked up: where on the pet you're holding it, its velocity, and its tilt
  // (a damped spring, so it swings behind your cursor and wobbles when let go)
  let gx = 27, gy = 11, vx = 0, vy = 0, tilt = 0, spin = 0, squash = 0;
  const ptr = { id: null, x: 0, y: 0, px: 0, py: 0, sx: 0, sy: 0, moved: false };
  function start() {
    if (running || pet.hidden) return;
    running = true;
    last = performance.now();
    requestAnimationFrame(frame);
  }
  function frame(now) {
    if (pet.hidden) { running = false; return; }
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!placed) { ({ x, y } = home()); placed = true; until = now + rand(...REST); }

    if (mode === 'held') {
      // follow the pointer; velocity is smoothed so the tilt doesn't jitter
      // (measured from the pointer itself, so pinning it at a screen edge
      // doesn't read as speed)
      const k = 1 - Math.exp(-dt * 18);
      vx += ((ptr.x - ptr.px) / Math.max(dt, 1e-3) - vx) * k;
      vy += ((ptr.y - ptr.py) / Math.max(dt, 1e-3) - vy) * k;
      ptr.px = ptr.x; ptr.py = ptr.y;
      x = ptr.x - gx; y = ptr.y - gy;
    } else if (mode === 'drop') {
      // let go: it glides on with your throw, slowing down, then settles
      x += vx * dt; y += vy * dt;
      const f = Math.exp(-dt * 5);
      vx *= f; vy *= f;
      if (x < 0 || x > innerWidth - SIZE) vx *= -0.4;
      if (y < 0 || y > innerHeight - SIZE) vy *= -0.4;
      if (Math.hypot(vx, vy) < 12) {
        mode = 'rest'; until = now + rand(...REST); vx = vy = 0;
        squash = reduced ? 0 : 1;
      }
    }

    if (mode === 'rest' && now > until && !reduced) {
      // off somewhere: usually a random spot on screen, sometimes back home
      if (Math.random() < 0.3) ({ x: tx, y: ty } = home());
      else { tx = rand(16, innerWidth - SIZE - 16); ty = rand(70, innerHeight - SIZE - 14); }
      mode = 'walk';
    }
    if (mode === 'walk') {
      const dx = tx - x, dy = ty - y, d = Math.hypot(dx, dy);
      if (d < 2) { mode = 'rest'; until = now + rand(...REST); }
      else {
        const s = Math.min(d, SPEED * dt);
        x += (dx / d) * s; y += (dy / d) * s;
        if (Math.abs(dx) > 1) dir = dx < 0 ? -1 : 1;
      }
    }
    // keep on screen if the window shrinks
    x = Math.min(Math.max(0, x), innerWidth - SIZE);
    y = Math.min(Math.max(0, y), innerHeight - SIZE);

    // tilt: it swings behind the way it's moving like something dangling
    // from your hand (or tips over the other way if you hold it by its feet),
    // as a damped spring so it overshoots and wobbles back
    const moving = mode === 'held' || mode === 'drop';
    const hang = gy < SIZE / 2 ? 1 : -1;
    const want = moving && !reduced ? Math.max(-45, Math.min(45, hang * vx * 0.06)) : 0;
    spin += ((want - tilt) * 140 - spin * 9) * dt;
    tilt += spin * dt;

    // little steps while walking, a slow breath while resting, and hops
    let lift = 0;
    if (mode === 'walk') lift = Math.floor(now / 140) % 2 ? 4 : 0;
    else if (mode === 'rest' && !reduced) lift = Math.floor(now / 900) % 2 ? 0 : 1;
    if (jump > 0) { jump = Math.max(0, jump - dt); lift += Math.sin((1 - jump / 0.45) * Math.PI) * 22; }
    // a quick squash as it lands after being put down
    let sy = 1;
    if (squash > 0) { squash = Math.max(0, squash - dt / 0.3); sy = 1 - Math.sin(squash * Math.PI) * 0.14; }

    // rotate about where it was last held, flip about its center, squash from its feet
    const ox = gx, oy = gy;
    pet.style.transform =
      `translate(${x.toFixed(1)}px, ${(y - lift).toFixed(1)}px) ` +
      `translate(${ox.toFixed(1)}px, ${oy.toFixed(1)}px) rotate(${tilt.toFixed(2)}deg) translate(${(-ox).toFixed(1)}px, ${(-oy).toFixed(1)}px) ` +
      `translate(${SIZE / 2}px, ${SIZE}px) scale(${dir * (2 - sy)}, ${sy}) translate(${-SIZE / 2}px, ${-SIZE}px)`;
    if (say.classList.contains('is-on')) say.style.transform = `translate(${(x + SIZE / 2).toFixed(1)}px, ${(y - lift - 8).toFixed(1)}px) translate(-50%, -100%)`;
  }
  let sayTimer = 0;
  function hop() {
    jump = reduced ? 0 : 0.45;
    if (!state.active) return;
    say.textContent = byId[state.active].name;
    say.classList.add('is-on');
    clearTimeout(sayTimer);
    sayTimer = setTimeout(() => say.classList.remove('is-on'), 1400);
  }

  // ---- picking it up: press and drag moves it, a plain click makes it hop
  pet.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || ptr.id !== null) return;
    e.preventDefault();
    ptr.id = e.pointerId;
    ptr.x = ptr.sx = e.clientX; ptr.y = ptr.sy = e.clientY;
    ptr.moved = false;
    try { pet.setPointerCapture(e.pointerId); } catch {}
  });
  pet.addEventListener('pointermove', (e) => {
    if (e.pointerId !== ptr.id) return;
    ptr.x = e.clientX; ptr.y = e.clientY;
    if (!ptr.moved && Math.hypot(ptr.x - ptr.sx, ptr.y - ptr.sy) > 4) {
      // picked up: hold it by the point you grabbed (in its unflipped frame)
      ptr.moved = true;
      ptr.px = ptr.x; ptr.py = ptr.y;
      gx = ptr.sx - x; gy = ptr.sy - y;
      if (mode !== 'held') { vx = vy = 0; }
      mode = 'held'; jump = 0;
      pet.classList.add('is-held');
      document.documentElement.classList.add('buddy-dragging');
    }
  });
  const letGo = (e) => {
    if (e.pointerId !== ptr.id) return;
    ptr.id = null;
    pet.classList.remove('is-held');
    document.documentElement.classList.remove('buddy-dragging');
    if (!ptr.moved) { if (e.type === 'pointerup') hop(); return; }
    mode = 'drop';
    const sp = Math.hypot(vx, vy), cap = 1400;   // a throw, not a launch
    if (sp > cap) { vx *= cap / sp; vy *= cap / sp; }
    if (Math.abs(vx) > 30) dir = vx < 0 ? -1 : 1;
  };
  pet.addEventListener('pointerup', letGo);
  pet.addEventListener('pointercancel', letGo);
  addEventListener('resize', () => { if (mode === 'rest') ({ x, y } = home()); });

  render();
}

// chance of rare or better, for the little odds line
function oddsRare(kind) {
  return RARITIES.slice(2).reduce((a, r) => a + r[kind], 0);
}
