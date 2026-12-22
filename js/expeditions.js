// The expeditions page: send buddies up into the sky, open what they bring
// back, and switch finds on and off. The rules are in js/trips.js.
//
// Three parts:
//   the map    a canvas showing each destination's height and where every
//              buddy on a trip is right now (up, a while there, back down)
//   the crew   SLOTS cards: pick a buddy and a place and send it; a timer
//              while it's away; open its find when it's back
//   the finds  every cosmetic, ??? until found, each with an on/off switch

import { initTheme, whenWaveReaches } from './theme.js';
import { initSky } from './sky.js';
import { initMenu } from './menu.js';
import { initBuddy } from './buddy.js';
import { initTint } from './tint.js';
import { PETS, paintPet, petPixels } from './pets.js';
import { readBuddy, levelOf, nameOf } from './progress.js';
import { sparkle } from './levelup.js';
import { cssColor, onColorChange } from './colors.js';
import {
  DESTS, COSMETICS, SLOTS, RARITY_ORDER,
  readTrips, saveTrips, destOf, cosmeticOf, rollFind, payBits, payPet, stowaway, luckOf, onTrips, activeCosmetics,
} from './trips.js';

const $ = (s, el = document) => el.querySelector(s);
const root = document.documentElement;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const byId = Object.fromEntries(PETS.map((p) => [p.id, p]));
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const RCOLOR = { common: '#c9c9c4', uncommon: '#19c37d', rare: '#4d8dff', epic: '#ff5ca8', legendary: '#ffb800' };

function safely(name, fn) {
  try { return fn(); } catch (err) { console.error(`[${name}]`, err); return undefined; }
}

$('.year').textContent = new Date().getFullYear();
safely('theme', initTheme);
safely('sky', initSky);
safely('menu', initMenu);
const buddyOk = safely('buddy', () => { initBuddy({ toggle: $('.buddy-toggle') }); return true; });
if (!buddyOk) $('.buddy-toggle').hidden = true;
const tintOk = safely('tint', () => { initTint({ button: $('.tint-toggle') }); return true; });
if (!tintOk) $('.tint-toggle').hidden = true;

const mmss = (ms) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}` : `${m}:${String(r).padStart(2, '0')}`;
};
const mins = (ms) => `${Math.round(ms / 60000)}m`;
// which rarities a place can turn up, e.g. "common to rare"
const range = (d) => {
  const ok = d.odds.map((o, i) => (o > 0 ? RARITY_ORDER[i] : null)).filter(Boolean);
  return ok.length > 1 ? `${ok[0]} to ${ok[ok.length - 1]}` : ok[0];
};

// a pet's sprite, drawn once
const sprites = new Map();
function sprite(id) {
  if (!sprites.has(id)) { const c = document.createElement('canvas'); paintPet(c, byId[id]); sprites.set(id, c); }
  return sprites.get(id);
}

// the cosmetics switched on, for the CSS ones (star knobs)
const flagCosmetics = () => { root.dataset.cosmetics = activeCosmetics().join(' '); };

// ---- state
let trips = readTrips();
let buddy = readBuddy();
const choice = Array.from({ length: SLOTS }, () => ({ pet: null, dest: DESTS[0].id }));
// the slot is away, back or opened
const phase = (s, now = Date.now()) => (!s ? 'empty' : now < s.end ? 'away' : s.find ? 'found' : 'back');
// pets that can't be sent: out, or back with a find still to open
const busyIds = () => new Set(trips.slots.filter((s) => s && phase(s) !== 'found').map((s) => s.pet));

// ---- the crew
const crew = $('.ex-crew');
function ownedPets() { return PETS.filter((p) => (buddy.owned || {})[p.id] > 0); }

function renderCrew() {
  const pets = ownedPets();
  if (!pets.length) {
    crew.innerHTML = `<p class="ex-empty">You need a buddy first. Roll one in the buddies panel, at the bottom of the screen.</p>`;
    return;
  }
  const away = busyIds();
  crew.innerHTML = '';
  trips.slots.forEach((s, i) => {
    const card = document.createElement('div');
    card.className = `ex-slot is-${phase(s)}`;
    card.dataset.wipePin = '';
    card.dataset.slot = i;
    crew.append(card);
    const head = `<p class="ex-slot-head mono"><span>slot ${i + 1}</span><span class="ex-left"></span></p>`;

    if (!s) {
      // free: pick a buddy and a place
      const free = pets.filter((p) => !away.has(p.id));
      const ch = choice[i];
      if (!free.some((p) => p.id === ch.pet)) {
        // default to a buddy no other slot has picked, your current buddy first
        const taken = new Set(choice.filter((c, k) => k !== i && !trips.slots[k]).map((c) => c.pet));
        const pref = free.find((p) => p.id === buddy.active && !taken.has(p.id)) || free.find((p) => !taken.has(p.id)) || free[0];
        ch.pet = pref ? pref.id : null;
      }
      if (!ch.pet) {
        card.innerHTML = `${head}<p class="ex-quiet mono">every buddy you have is out already</p>`;
        return;
      }
      card.innerHTML = `${head}
        <label class="ex-field mono"><span>buddy</span>
          <select class="ex-pet">${free.map((p) => `<option value="${p.id}"${p.id === ch.pet ? ' selected' : ''}>${esc(nameOf(buddy, p.id).toLowerCase())} · ${p.rarity} · lv ${levelOf(buddy, p.id)}</option>`).join('')}</select>
        </label>
        <div class="ex-dests mono" role="radiogroup" aria-label="Where to">
          ${DESTS.map((d) => `<button type="button" role="radio" aria-checked="${d.id === ch.dest}" data-dest="${d.id}"><span>${d.name}</span><span>${mins(d.time)}</span></button>`).join('')}
        </div>
        <p class="ex-luck mono"></p>
        <button class="ex-go mono" type="button">send ${esc(nameOf(buddy, ch.pet).toLowerCase())}</button>`;
      const luck = () => {
        const d = destOf(ch.dest);
        $('.ex-luck', card).textContent = `finds ${range(d)} · luck +${Math.round(luckOf(ch.pet, buddy) * 100)}%`;
        $('.ex-go', card).textContent = `send ${nameOf(buddy, ch.pet).toLowerCase()} · ${mins(d.time)}`;
      };
      luck();
      $('.ex-pet', card).addEventListener('change', (e) => { ch.pet = e.target.value; luck(); });
      card.querySelectorAll('[data-dest]').forEach((b) => b.addEventListener('click', () => {
        ch.dest = b.dataset.dest;
        card.querySelectorAll('[data-dest]').forEach((x) => x.setAttribute('aria-checked', String(x === b)));
        luck();
      }));
      $('.ex-go', card).addEventListener('click', () => send(i));
      return;
    }

    // out, back or opened: who went where
    const p = byId[s.pet], d = destOf(s.dest);
    const who = `<div class="ex-who"><canvas class="ex-sprite" aria-hidden="true"></canvas><div><b>${esc(p ? nameOf(buddy, p.id) : '?')}</b><span class="mono ex-where"></span></div></div>`;
    if (phase(s) === 'away') {
      card.innerHTML = `${head}${who}<div class="ex-bar" aria-hidden="true"><i></i></div>`;
      $('.ex-where', card).textContent = `up to ${d.name}`;
    } else if (phase(s) === 'back') {
      card.innerHTML = `${head}${who}<button class="ex-go ex-open mono" type="button">see what it found</button>`;
      $('.ex-where', card).textContent = `back from ${d.name}`;
      $('.ex-open', card).addEventListener('click', (e) => open(i, e.currentTarget));
    } else {
      const c = cosmeticOf(s.find.id);
      card.innerHTML = `${head}${who}
        <div class="ex-got r-${c.rarity}">
          <p class="mono"><span class="ex-r">${c.rarity}</span> · ${s.find.dupe ? `repeat · +${s.find.bits} bits` : 'new'}</p>
          <b>${c.name}</b>
          <p class="ex-about">${c.about}</p>
        </div>
        ${s.stowaway && byId[s.stowaway] ? `<div class="ex-got ex-stow r-${byId[s.stowaway].rarity}"><p class="mono"><span class="ex-r">${byId[s.stowaway].rarity}</span> · followed it home</p><div class="ex-who"><canvas class="ex-sprite ex-stow-sprite" aria-hidden="true"></canvas><div><b>${esc(byId[s.stowaway].name)}</b><span class="mono ex-where">now one of your buddies</span></div></div></div>` : ''}
        <div class="ex-acts mono">
          <button type="button" class="ex-again">send again · ${mins(d.time)}</button>
          <button type="button" class="ex-done">done</button>
        </div>`;
      $('.ex-where', card).textContent = `back from ${d.name}`;
      const canAgain = p && (buddy.owned || {})[p.id] > 0 && !away.has(p.id);
      $('.ex-again', card).disabled = !canAgain;
      $('.ex-again', card).addEventListener('click', () => { choice[i] = { pet: s.pet, dest: s.dest }; trips.slots[i] = null; send(i); });
      $('.ex-done', card).addEventListener('click', () => { choice[i] = { pet: s.pet, dest: s.dest }; trips.slots[i] = null; saveTrips(trips); });
    }
    const stow = $('.ex-stow-sprite', card);
    if (stow) { paintPet(stow, byId[s.stowaway]); stow.style.setProperty('--px', `${petPixels(byId[s.stowaway]).size * 2}px`); }
    if (p) {
      const cv = $('.ex-sprite', card);
      paintPet(cv, p);
      cv.style.setProperty('--px', `${petPixels(p).size * 2}px`);
    }
  });
  tick();
}

function send(i) {
  trips = readTrips();
  buddy = readBuddy();
  const ch = choice[i], d = destOf(ch.dest);
  if (trips.slots[i] || !ch.pet || !(buddy.owned || {})[ch.pet] || busyIds().has(ch.pet)) { renderAll(); return; }
  const now = Date.now();
  trips.slots[i] = { pet: ch.pet, dest: d.id, start: now, end: now + d.time };
  saveTrips(trips);
}

function open(i, btn) {
  trips = readTrips();
  buddy = readBuddy();
  const s = trips.slots[i];
  if (!s || phase(s) !== 'back') { renderAll(); return; }
  const find = rollFind(trips, destOf(s.dest), s.pet, buddy);
  s.find = find;
  trips.finds[find.id] = (trips.finds[find.id] || 0) + 1;
  if (find.bits) payBits(find.bits);
  // now and then, something follows it home from deep sky
  const extra = stowaway(destOf(s.dest));
  if (extra) { s.stowaway = extra; payPet(extra); }
  const r = btn.getBoundingClientRect(), c = cosmeticOf(find.id);
  sparkle({ level: Math.min(5, RARITY_ORDER.indexOf(c.rarity) + 2), x: r.left + r.width / 2, y: r.top + r.height / 2, color: RCOLOR[c.rarity] });
  saveTrips(trips);
}

// once a second: timers and progress bars; a full redraw when a trip ends
let lastSig = '';
const sig = () => trips.slots.map((s) => phase(s)).join();
function tick() {
  const now = Date.now();
  if (sig() !== lastSig) { lastSig = sig(); renderCrew(); return; }
  crew.querySelectorAll('.ex-slot').forEach((card) => {
    const s = trips.slots[+card.dataset.slot];
    const left = $('.ex-left', card);
    if (!s) { left.textContent = 'ready'; return; }
    if (phase(s, now) === 'away') {
      left.textContent = mmss(s.end - now);
      const bar = $('.ex-bar i', card);
      if (bar) bar.style.transform = `scaleX(${Math.min(1, (now - s.start) / (s.end - s.start))})`;
    } else left.textContent = phase(s, now) === 'back' ? 'back!' : 'back';
  });
}
setInterval(tick, 1000);

// ---- the finds
const finds = $('.ex-finds');
function renderFinds() {
  const n = COSMETICS.filter((c) => trips.finds[c.id]).length;
  $('.ex-found').textContent = `${n}/${COSMETICS.length}`;
  finds.innerHTML = '';
  for (const c of COSMETICS) {
    const have = trips.finds[c.id] || 0;
    const from = DESTS.filter((d) => d.odds[RARITY_ORDER.indexOf(c.rarity)] > 0).map((d) => d.name).join(', ');
    const li = document.createElement('li');
    li.className = `ex-find r-${c.rarity}${have ? '' : ' is-locked'}`;
    li.dataset.wipePin = '';
    li.innerHTML = have
      ? `<p class="mono"><span class="ex-r">${c.rarity}</span> · ${c.where}</p><b>${c.name}</b><p class="ex-about">${c.about}</p>
         <button type="button" class="ex-switch mono" aria-pressed="${!trips.off[c.id]}" aria-label="${c.name}: ${trips.off[c.id] ? 'off' : 'on'}">${trips.off[c.id] ? 'off' : 'on'}</button>`
      : `<p class="mono"><span class="ex-r">${c.rarity}</span> · ${c.where}</p><b>???</b><p class="ex-about">found at ${from}</p>`;
    if (have) {
      $('.ex-switch', li).addEventListener('click', () => {
        trips = readTrips();
        if (trips.off[c.id]) delete trips.off[c.id]; else trips.off[c.id] = true;
        saveTrips(trips);
      });
    }
    finds.append(li);
  }
}

function renderAll() {
  trips = readTrips();
  buddy = readBuddy();
  flagCosmetics();
  lastSig = sig();
  renderCrew();
  renderFinds();
  drawMap();
}
onTrips(renderAll);
// the collection can change in another tab (a new buddy, a level up, a sale)
addEventListener('storage', (e) => { if (e.key === 'buddy') renderAll(); });
// or in the panel on this page. Afterwards, not during: opening a find pays
// bits into the panel halfway through
document.addEventListener('buddy:change', () => queueMicrotask(renderAll));

// ---- the map
const box = $('.ex-map');
const canvas = document.createElement('canvas');
canvas.className = 'ex-canvas';
box.append(canvas);
const g = canvas.getContext('2d');
let W = 0, H = 0, dpr = 1, col = {};
function readColors() {
  col = { fg: cssColor('--fg').css, dim: cssColor('--dim').css, line: cssColor('--line-strong').css, accent: cssColor('--accent').css };
}
readColors();
// the map sits above the theme wipe, so it changes colors as the wave reaches it
onColorChange(() => whenWaveReaches(box, () => { readColors(); drawMap(); }));
function size() {
  dpr = Math.min(2, devicePixelRatio || 1);
  W = box.clientWidth; H = box.clientHeight;
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
}
new ResizeObserver(() => { size(); drawMap(); }).observe(box);

const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
// how high a buddy is, 0 (ground) to 1 (its destination), p of the way through
const height = (p) => (p < 0.4 ? ease(p / 0.4) : p < 0.6 ? 1 : 1 - ease((p - 0.6) / 0.4));

function drawMap(now = performance.now()) {
  if (!W) return;
  const t = Date.now();
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, W, H);
  const ground = H - 34, top = 26;
  const yOf = (alt) => ground - alt * (ground - top);
  // on a narrow screen the place names sit above their lines, not beside them
  const narrow = W < 560, side = narrow ? 0 : 150;
  g.font = '400 10.5px "Martian Mono", ui-monospace, monospace';
  g.textBaseline = 'middle';
  // the destinations
  g.lineWidth = 1;
  for (const d of DESTS) {
    const y = Math.round(yOf(d.alt)) + 0.5;
    g.strokeStyle = col.line;
    g.setLineDash([2, 6]);
    g.beginPath(); g.moveTo(0, y); g.lineTo(W - side, y); g.stroke();
    g.setLineDash([]);
    g.fillStyle = col.dim;
    g.textAlign = 'right';
    g.fillText(`${d.name} · ${mins(d.time)}`, W - 12, narrow ? y - 9 : y);
  }
  // the ground
  g.strokeStyle = col.line;
  g.beginPath(); g.moveTo(0, ground + 0.5); g.lineTo(W, ground + 0.5); g.stroke();
  // each slot's buddy
  const lane = (i) => Math.round(((i + 1) / (SLOTS + 1)) * (W - side));
  trips.slots.forEach((s, i) => {
    const x = lane(i);
    g.fillStyle = col.dim;
    g.textAlign = 'center';
    g.fillText(`slot ${i + 1}`, x, ground + 17);
    if (!s || !byId[s.pet]) return;
    const pet = byId[s.pet], img = sprite(pet.id), sz = petPixels(pet).size * 2;
    const p = Math.min(1, (t - s.start) / (s.end - s.start));
    const alt = phase(s, t) === 'away' ? height(p) * destOf(s.dest).alt : 0;
    const bob = phase(s, t) === 'away' && !reduced.matches ? Math.sin(now / 420 + i) * 2 : 0;
    const feet = yOf(alt) + bob;
    // the rope of dots it climbed
    if (alt > 0.01) {
      g.fillStyle = pet.tint;
      g.globalAlpha = 0.55;
      for (let yy = ground - 6; yy > feet + 4; yy -= 7) g.fillRect(x - 1, Math.round(yy), 2, 2);
      g.globalAlpha = 1;
    }
    g.imageSmoothingEnabled = false;
    g.drawImage(img, Math.round(x - sz / 2), Math.round(feet - sz), sz, sz);
    if (phase(s, t) === 'back') {
      g.fillStyle = col.accent;
      g.font = '600 13px "Martian Mono", ui-monospace, monospace';
      g.fillText('!', x, feet - sz - 10 + (reduced.matches ? 0 : Math.sin(now / 200) * 2));
      g.font = '400 10.5px "Martian Mono", ui-monospace, monospace';
    }
  });
}
function loop(now) {
  drawMap(now);
  if (!reduced.matches) requestAnimationFrame(loop);
}
if (reduced.matches) setInterval(() => drawMap(), 1000);

size();
renderAll();
requestAnimationFrame(loop);
