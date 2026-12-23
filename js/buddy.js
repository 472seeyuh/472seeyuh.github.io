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
// You can rename your buddy, sell pets for bits, and spend bits to level
// pets up to 5; every level adds a perk to its tint (the rules are in
// js/progress.js). A level 5 buddy wears a crown.
//
// The panel is on every page and starts closed each time one opens. The
// "buddy" button in the top bar turns the whole thing on and off.
// Everything else (collection, names, levels, bits, timers, on/off) is saved in
// this browser's localStorage, so the timers keep running across visits.

import { PETS, RARITIES, SECRET, YOU, anySecret, isSecret, paintPet, petPixels } from './pets.js';
import { cssColor, onColorChange } from './colors.js';
import { whenWaveReaches } from './theme.js';
import { sparkle } from './levelup.js';
import { cutscene } from './cutscene.js';
import { setFrame } from './frame.js';
import { isAway, takeBits, takePets, onTrips, BITS_KEY, PETS_KEY } from './trips.js';
import { PITY, PITY_MAX } from './progress.js';
import { MAX_LEVEL, TIERS, PERKS, SELL, BUY, upgradeCost, levelOf, reachedOf, petCount, perksAt, nameOf, cleanName, MAX_NAME } from './progress.js';

const FREE_EVERY = 1 * 60 * 1000;
const SPECIAL_EVERY = 3 * 60 * 1000;
const KEY = 'buddy';
const SPIN_TIME = 1600;      // ms the roll spins before landing
const PX = 3;                // screen px per pet pixel: 54px for a house pet, 102px for a legend
const SPEED = 70;            // px per second when wandering
const REST = [5000, 14000];  // ms the buddy rests between wanders

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const byId = Object.fromEntries(PETS.map((p) => [p.id, p]));
const REEL = PETS.filter((p) => !isSecret(p));   // the roll reel never gives the secrets away
const rand = (a, b) => a + Math.random() * (b - a);

function load() {
  try { return { ...defaults(), ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return defaults(); }
}
function defaults() {
  return { on: true, owned: {}, active: null, lastFree: 0, lastSpecial: 0, bits: 0, pity: 0, levels: {}, picked: {}, names: {} };
}

export function initBuddy({ toggle }) {
  const state = load();
  let folded = true;   // not saved: every page starts with the panel closed
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {} };
  // tell the tint menu (and anything else) that names, levels or the collection changed
  const changed = () => { save(); document.dispatchEvent(new CustomEvent('buddy:change')); };
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // ---- the dock: rolls, result, collection
  const dock = document.createElement('section');
  dock.className = 'buddy-dock mono';
  dock.setAttribute('aria-label', 'Buddies');
  dock.innerHTML = `
    <div class="bd-head">
      <button class="bd-fold" type="button" aria-expanded="false">buddies</button>
      <span class="bd-ready"></span>
      <span class="bd-bits" title="bits: sell pets for them, spend them on levels and rolls"></span>
      <span class="bd-count"></span>
      <span class="bd-owned"></span>
    </div>
    <div class="bd-body">
      <div class="bd-stage">
        <canvas class="bd-reel" aria-hidden="true"></canvas>
        <div class="bd-info">
          <p class="bd-result" aria-live="polite"><b>no buddy yet</b><span>roll to get one</span></p>
          <button class="bd-rename" type="button" hidden>rename</button>
        </div>
      </div>
      <div class="bd-care" hidden>
        <div class="bd-level">
          <label class="bd-lv-pick"><select class="bd-lv" aria-label="Show your buddy at level"></select></label>
          <span class="bd-perks" role="img"></span>
          <span class="bd-next"></span>
        </div>
        <div class="bd-acts">
          <button class="bd-act" type="button" data-act="upgrade"><span>level up</span><span class="bd-cost"></span></button>
          <button class="bd-act" type="button" data-act="sell"><span>sell</span><span class="bd-cost"></span></button>
        </div>
        <p class="bd-msg" aria-live="polite"></p>
      </div>
      <div class="bd-rolls">
        <button class="bd-roll" type="button" data-kind="free"><span>roll</span><span class="bd-time"></span></button>
        <button class="bd-roll" type="button" data-kind="special"><span>special</span><span class="bd-time"></span></button>
      </div>
      <div class="bd-pity" title="a buddy you already have adds pity points, more for rarer ones; at ${PITY_MAX} your next roll is epic or better">
        <span>pity</span><span class="bd-pity-bar" aria-hidden="true"><i></i></span><span class="bd-pity-n"></span>
      </div>
      <p class="bd-buy">buy with bits:
        <button type="button" data-buy="free" aria-label="Buy a roll for ${BUY.free} bits">roll ${BUY.free}</button>
        <button type="button" data-buy="special" aria-label="Buy a special roll for ${BUY.special} bits">special ${BUY.special}</button>
      </p>
      <p class="bd-odds bd-odds-line"><span>rare+: roll ${oddsRare("free")}%, special ${oddsRare("special")}%</span>
        <button class="bd-help" type="button" aria-expanded="false" aria-controls="bd-oddsbox" title="odds for each rarity">?</button></p>
      <table class="bd-oddsbox" id="bd-oddsbox" hidden>
        <caption>odds per roll</caption>
        <thead><tr><th scope="col">rarity</th><th scope="col">roll</th><th scope="col">special</th></tr></thead>
        <tbody></tbody>
        <tfoot><tr><td colspan="3">repeats add pity: common ${PITY.common}, uncommon ${PITY.uncommon}, rare ${PITY.rare}, epic ${PITY.epic}, legendary ${PITY.legendary}. at ${PITY_MAX}, your next roll is epic or better<span class="bd-pity-secret"></span>.</td></tr></tfoot>
      </table>
      <p class="bd-odds"><a class="bd-trips" href="expeditions.html">send buddies on expeditions →</a></p>
      <ul class="bd-grid"></ul>
    </div>`;
  if (document.body.classList.contains('ex-page')) dock.querySelector('.bd-trips').parentElement.hidden = true;   // already there
  document.body.append(dock);
  const $ = (s) => dock.querySelector(s);
  const reel = $('.bd-reel'), result = $('.bd-result'), stage = $('.bd-stage');
  const fold = $('.bd-fold'), ready = $('.bd-ready'), owned = $('.bd-owned'), countEl = $('.bd-count');
  const rollBtn = { free: $('[data-kind="free"]'), special: $('[data-kind="special"]') };
  const buyBtn = { free: $('[data-buy="free"]'), special: $('[data-buy="special"]') };
  const grid = $('.bd-grid');
  const care = $('.bd-care'), bitsEl = $('.bd-bits'), renameBtn = $('.bd-rename');
  const lvEl = $('.bd-lv'), perksEl = $('.bd-perks'), nextEl = $('.bd-next'), msg = $('.bd-msg');
  const actBtn = { upgrade: $('[data-act="upgrade"]'), sell: $('[data-act="sell"]') };
  perksEl.innerHTML = PERKS.map(() => '<i></i>').join('');

  // the "?" next to the odds: a table of each rarity's chance on each roll.
  // The secret rarity only shows once you've found one, and You never does.
  const help = $('.bd-help'), oddsBox = $('.bd-oddsbox');
  function renderOdds() {
    const found = PETS.some((p) => p.rarity === 'secret' && state.owned[p.id]);
    $('.bd-pity-secret').textContent = found ? `, with a ${SECRET.pity * 100}% chance of secret` : '';
    const pct = (v) => (v ? `${+v.toFixed(1)}%` : '—');
    // a special roll checks for the secret first, so the others share what's
    // left; until it's found the table shows the round numbers, so it stays a secret
    const rest = found ? 1 - SECRET.special : 1;
    oddsBox.tBodies[0].innerHTML = RARITIES.filter((r) => r.id !== 'unique' && (r.id !== 'secret' || found)).map((r) => {
      const free = r.id === 'secret' ? 0 : r.free;
      const special = r.id === 'secret' ? SECRET.special * 100 : r.special * rest;
      return `<tr class="r-${r.id}"><th scope="row">${r.id}</th><td>${pct(free)}</td><td>${pct(special)}</td></tr>`;
    }).join('');
  }
  help.addEventListener('click', () => {
    const open = oddsBox.hidden;
    if (open) renderOdds();
    oddsBox.hidden = !open;
    help.setAttribute('aria-expanded', String(open));
  });

  // one cell per pet: owned ones in color, the rest as silhouettes (a secret
  // one isn't even on the page until you have it: see render)
  const cells = PETS.map((pet) => {
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `bd-cell r-${pet.rarity}`;
    const c = document.createElement('canvas');
    b.append(c);
    li.append(b);
    if (!isSecret(pet)) grid.append(li);
    b.addEventListener('click', () => {
      if (!state.owned[pet.id] || spinning) return;
      state.active = pet.id;
      save();
      delete result.dataset.fresh;   // show the chosen buddy, not the last roll
      stage.className = 'bd-stage';
      render();
      hop();
    });
    return { pet, b, c, li };
  });

  // ---- the buddy itself
  const pet = document.createElement('canvas');
  pet.className = 'buddy-pet';
  pet.setAttribute('aria-hidden', 'true');
  document.body.append(pet);
  // a max level buddy wears a little pixel crown, drawn on its own canvas and
  // moved with the same transform as the buddy so it tilts and flips along
  const crown = document.createElement('canvas');
  crown.className = 'buddy-crown';
  crown.setAttribute('aria-hidden', 'true');
  crown.hidden = true;
  paintCrown(crown);
  crown.style.width = `${crown.width * PX}px`;
  crown.style.height = `${crown.height * PX}px`;
  document.body.append(crown);
  let crownAt = [0, 0];
  // each tier from 3 up adds something around the buddy (sparkles, orbiting
  // pixels, then rays), drawn on a canvas that follows it, under it
  const AURA_PAD = 30;
  const aura = document.createElement('canvas');
  aura.className = 'buddy-aura';
  aura.setAttribute('aria-hidden', 'true');
  aura.hidden = true;
  document.body.append(aura);
  const auraG = aura.getContext('2d');
  let tier = 1, tierColor = '#ff4d1a', auraFg = '#e8e8e3';
  function placeCrown() {
    // on top of its head: the highest pixels in the middle third of the sprite
    const { size, data } = petPixels(byId[state.active]);
    for (let r = 0; r < size; r++) {
      const xs = [];
      for (let c = Math.floor(size / 3); c < Math.ceil((size * 2) / 3); c++) if (data[(r * size + c) * 4 + 3]) xs.push(c);
      if (xs.length) {
        const cx = xs.reduce((a, b) => a + b, 0) / xs.length + 0.5;
        crownAt = [(cx - crown.width / 2) * PX, (r + 2 - crown.height) * PX];
        return;
      }
    }
  }
  const say = document.createElement('span');
  say.className = 'buddy-say mono';
  say.setAttribute('aria-hidden', 'true');
  document.body.append(say);

  let shade = null, SIZE = 54, away = false;
  const readShade = () => { shade = cssColor('--line-strong').rgba; };
  readShade();
  // the dock keeps the old theme during a theme wipe until the wave reaches it
  onColorChange(() => whenWaveReaches(dock, () => { readShade(); render(); }));

  function render() {
    const on = state.on;
    toggle.setAttribute('aria-pressed', String(on));
    toggle.querySelector('.buddy-state').textContent = on ? 'on' : 'off';
    dock.hidden = !on;
    // a buddy out on an expedition (js/trips.js) isn't here to wander about
    away = !!state.active && isAway(state.active);
    pet.hidden = !on || !state.active || away;
    dock.classList.toggle('is-folded', folded);
    fold.setAttribute('aria-expanded', String(!folded));
    // a secret one only counts once you have it
    const kinds = PETS.filter((p) => !isSecret(p) || state.owned[p.id]);
    const n = kinds.filter((p) => state.owned[p.id]).length;
    owned.textContent = `${n}/${kinds.length}`;
    owned.title = `${n} of ${kinds.length} kinds found`;
    const total = petCount(state);
    countEl.textContent = `${total} pet${total === 1 ? '' : 's'}`;
    countEl.title = `you have ${total} pet${total === 1 ? '' : 's'} in all, spares included`;
    for (const { pet: p, b, c, li } of cells) {
      const have = state.owned[p.id] || 0;
      if (isSecret(p) && have > 0 !== li.isConnected) { if (have > 0) grid.append(li); else li.remove(); }
      paintPet(c, p, have ? null : shade);
      b.disabled = !have;
      b.classList.toggle('is-active', state.active === p.id);
      const nm = nameOf(state, p.id), lv = levelOf(state, p.id);
      b.title = have ? `${nm} · ${p.rarity} · lv ${lv}${have > 1 ? ` · ${have - 1} spare` : ''}` : `??? · ${p.rarity}`;
      b.setAttribute('aria-label', have ? `${nm}, ${p.rarity}, level ${lv}${have > 1 ? `, ${have - 1} spare` : ''}${state.active === p.id ? ', your buddy' : ''}` : `not found yet, ${p.rarity}`);
      b.classList.toggle('has-spares', have > 1);
      b.dataset.lv = have ? lv : 0;
      b.style.setProperty('--bt', p.tint);
    }
    if (state.active) {
      paintPet(pet, byId[state.active]);
      const was = SIZE;
      SIZE = petPixels(byId[state.active]).size * PX;
      pet.style.width = pet.style.height = `${SIZE}px`;
      y += was - SIZE;   // a bigger buddy grows upward, feet where they were
      x = Math.max(4, x + was - SIZE);   // and to the left, clear of the panel beside it
      placeCrown();
    }
    crown.hidden = pet.hidden || !state.active || levelOf(state, state.active) < MAX_LEVEL;
    // the tier look: panel, buddy and aura (style.css [data-tier])
    tier = state.active ? levelOf(state, state.active) : 1;
    tierColor = state.active ? byId[state.active].tint : tierColor;
    for (const el of [dock, pet]) {
      el.dataset.tier = tier;
      el.style.setProperty('--bt', tierColor);
    }
    aura.hidden = pet.hidden || tier < 3;
    setFrame(pet.hidden ? 0 : tier, tierColor);   // the frame around the page (js/frame.js)
    auraFg = cssColor('--fg').css;
    if (!aura.hidden) {
      aura.width = aura.height = SIZE + AURA_PAD * 2;
      aura.style.width = aura.style.height = `${aura.width}px`;
    }
    if (state.active && !spinning && !editing) {
      paintPet(reel, byId[state.active]);
      if (!result.dataset.fresh) showResult(byId[state.active], away ? 'away on an expedition' : null);
    }
    bitsEl.textContent = `${state.bits} bits`;
    renderPity();
    renderCare();
    tickTimers();
    running ? null : start();
  }

  function showResult(p, note) {
    const res = petPixels(p).size - 2;
    const nm = nameOf(state, p.id), renamed = nm !== p.name;
    result.innerHTML =
      `<b>${esc(nm)}</b>` +
      `<span class="r-${p.rarity}">${renamed ? `${p.name.toLowerCase()} · ` : ''}${p.rarity} · ${res}×${res}</span>` +
      (note ? `<span>${note}${note === 'new' ? ' · tint unlocked' : ''}</span>` : '');
  }

  // ---- looking after the active buddy: level, perks, level up, sell, rename
  function renderCare() {
    const id = state.active;
    // stays put while a roll spins (just disabled), so nothing below it moves
    care.hidden = !id;
    renameBtn.hidden = !id || spinning || editing;
    if (!id) return;
    const p = byId[id], lv = levelOf(state, id), top = reachedOf(state, id), n = perksAt(lv).length;
    perksEl.style.setProperty('--perk', p.tint);
    // the level menu: any level up to the highest this pet has reached
    let opts = '';
    for (let k = 1; k <= MAX_LEVEL; k++) {
      opts += `<option value="${k}"${k > top ? ' disabled' : ''}${k === lv ? ' selected' : ''}>lv ${k} · ${TIERS[k - 1].name}${k > top ? ' · locked' : ''}</option>`;
    }
    // only rebuilt when it changes, so an open menu isn't closed under you
    if (lvEl.dataset.opts !== opts) { lvEl.innerHTML = opts; lvEl.dataset.opts = opts; }
    lvEl.value = String(lv);
    // as wide as the chosen level's label (the font is monospaced)
    lvEl.style.width = `calc(${lvEl.options[lv - 1].text.length}ch + 22px)`;
    lvEl.disabled = spinning || top < 2;
    lvEl.title = top < 2 ? 'level up to unlock more levels to choose from' : `show ${nameOf(state, id)} at any level up to ${top}`;
    [...perksEl.children].forEach((i, k) => {
      i.classList.toggle('on', k < n);
      i.title = `${PERKS[k].name} (lv ${PERKS[k].level}): ${PERKS[k].about}`;
    });
    perksEl.setAttribute('aria-label', `tint perks: ${n} of ${PERKS.length}${n ? ` (${perksAt(lv).map((k) => k.name).join(', ')})` : ''}`);
    const next = PERKS.filter((k) => k.level === top + 1);
    nextEl.textContent = lv < top ? `reached lv ${top}` : next.length ? `${next.map((k) => k.name).join(' + ')} at lv ${top + 1}` : 'all perks';
    nextEl.title = next.length ? `next: ${next.map((k) => k.about).join('; ')}` : '';
    const cost = upgradeCost(top);
    actBtn.upgrade.disabled = spinning || top >= MAX_LEVEL || state.bits < cost;
    actBtn.upgrade.querySelector('.bd-cost').textContent = top >= MAX_LEVEL ? 'max' : String(cost);
    actBtn.upgrade.title = top >= MAX_LEVEL ? `already level ${MAX_LEVEL}, the top` : `level ${top + 1} for ${cost} bits${state.bits < cost ? ` (you have ${state.bits})` : ''}`;
    const have = state.owned[id] || 0;
    const sure = confirmSell === id;
    actBtn.sell.disabled = spinning || have < 1 || id === YOU.id;
    actBtn.sell.querySelector('span').textContent = sure ? 'sure?' : 'sell';
    actBtn.sell.querySelector('.bd-cost').textContent = id === YOU.id ? 'never' : `+${SELL[p.rarity]}`;
    actBtn.sell.title = id === YOU.id ? "there's only one of you" : have > 1
      ? `sell 1 of your ${have} for ${SELL[p.rarity]} bits`
      : `sell your only ${p.name} for ${SELL[p.rarity]} bits: it leaves your collection, with its level, name and tint`;
  }
  let msgTimer = 0, confirmSell = null, confirmTimer = 0;
  function note(text) {
    msg.textContent = text;
    clearTimeout(msgTimer);
    msgTimer = setTimeout(() => { msg.textContent = ''; }, 4000);
  }
  actBtn.upgrade.addEventListener('click', () => {
    const id = state.active;
    if (!id || spinning) return;
    const lv = reachedOf(state, id), cost = upgradeCost(lv);
    if (lv >= MAX_LEVEL || state.bits < cost) return;
    state.bits -= cost;
    state.levels = { ...state.levels, [id]: lv + 1 };
    // a level up shows the new level, even if a lower one was picked
    if (state.picked) delete state.picked[id];
    const gained = PERKS.filter((k) => k.level === lv + 1);
    changed();
    render();
    const nm = nameOf(state, id), to = TIERS[lv];
    if (lv + 1 === MAX_LEVEL) note(`level ${MAX_LEVEL}, ${to.name}! pixel dust now drifts up the page, the particle shape takes the color, and ${nm === byId[YOU.id].name ? 'you wear' : `${nm} wears`} a crown`);
    else note(`level ${lv + 1}, ${to.name}: new tint perk, ${gained.map((k) => `${k.name}: ${k.about}`).join('; ')}`);
    // sparks from the buddy (or from the panel's level if it's hidden)
    let cx, cy;
    if (!pet.hidden) { cx = x + SIZE / 2; cy = y + SIZE / 2; }
    else { const r = lvEl.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2; }
    sparkle({ level: lv + 1, x: cx, y: cy, color: byId[id].tint });
    if (!reduced) jump = 0.45;
    dock.classList.remove('is-lvup');
    void dock.offsetWidth;   // restart the new perk's blink
    dock.classList.add('is-lvup');
    clearTimeout(lvupTimer);
    lvupTimer = setTimeout(() => dock.classList.remove('is-lvup'), 2400);
    [...perksEl.children].forEach((i, k) => i.classList.toggle('just', gained.includes(PERKS[k])));
    say.textContent = `lv ${lv + 1} · ${to.name}!`;
    say.classList.add('is-on');
    clearTimeout(sayTimer);
    sayTimer = setTimeout(() => say.classList.remove('is-on'), 2600);
  });
  lvEl.addEventListener('change', () => {
    const id = state.active;
    if (!id || spinning) return;
    const top = reachedOf(state, id), want = Math.min(top, Math.max(1, Number(lvEl.value) || top));
    state.picked = { ...state.picked };
    if (want >= top) delete state.picked[id]; else state.picked[id] = want;
    changed();
    render();
    const on = perksAt(want).map((k) => k.name);
    note(`${nameOf(state, id)} now ${nameOf(state, id) === byId[YOU.id].name ? 'show' : 'shows'} as lv ${want}${want < top ? ` (reached ${top})` : ''}: ${on.length ? `tint perks ${on.join(', ')}` : 'no tint perks'}`);
  });
  actBtn.sell.addEventListener('click', () => {
    const id = state.active;
    const have = state.owned[id] || 0;
    if (!id || spinning || have < 1 || id === YOU.id) return;
    // selling the last one takes it out of the collection, so ask first
    if (have === 1 && confirmSell !== id) {
      confirmSell = id;
      renderCare();
      note(`that's your only ${nameOf(state, id)}. click sell again to sell it, with its level and name`);
      clearTimeout(confirmTimer);
      confirmTimer = setTimeout(() => { confirmSell = null; renderCare(); }, 4000);
      return;
    }
    confirmSell = null;
    const value = SELL[byId[id].rarity];
    const name = nameOf(state, id);
    state.bits += value;
    if (have > 1) {
      state.owned[id] = have - 1;
    } else {
      // gone: forget its level and name, and pick another buddy if there is one
      delete state.owned[id];
      if (state.levels) delete state.levels[id];
      if (state.picked) delete state.picked[id];
      if (state.names) delete state.names[id];
      state.active = PETS.find((p) => state.owned[p.id])?.id || null;
      delete result.dataset.fresh;
      stage.className = 'bd-stage';
      if (!state.active) result.innerHTML = '<b>no buddy yet</b><span>roll to get one</span>';
    }
    changed();
    render();
    note(have > 1 ? `sold one for ${value} bits, ${have - 1} left` : `sold ${name} for ${value} bits`);
  });

  // rename: the name turns into a text field; enter saves, escape cancels
  let editing = false;
  renameBtn.addEventListener('click', () => {
    const id = state.active;
    if (!id || spinning) return;
    editing = true;
    renameBtn.hidden = true;
    result.innerHTML = '';
    const input = document.createElement('input');
    input.className = 'bd-name-input';
    input.type = 'text';
    input.maxLength = MAX_NAME;
    input.value = nameOf(state, id);
    input.setAttribute('aria-label', `New name for ${byId[id].name}`);
    input.spellcheck = false;
    const hint = document.createElement('span');
    hint.textContent = 'enter to save · empty resets';
    result.append(input, hint);
    input.focus();
    input.select();
    let done = false;
    const finish = (keep) => {
      if (done) return;
      done = true;
      editing = false;
      if (keep) {
        const name = cleanName(input.value);
        const names = { ...state.names };
        if (!name || name === byId[id].name) delete names[id]; else names[id] = name;
        state.names = names;
        changed();
      }
      delete result.dataset.fresh;
      render();
      renameBtn.focus();
    };
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); finish(true); }
      else if (e.key === 'Escape') { e.preventDefault(); finish(false); }
    });
    input.addEventListener('blur', () => finish(true));
  });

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
      buyBtn[kind].disabled = spinning || state.bits < BUY[kind];
      buyBtn[kind].title = state.bits < BUY[kind] ? `${BUY[kind]} bits (you have ${state.bits})` : `spend ${BUY[kind]} bits on a ${kind === 'free' ? '' : 'special '}roll now; your timer keeps running`;
      if (ms === 0) any = true;
    }
    ready.textContent = any ? 'roll ready' : '';
  }
  setInterval(() => {
    if (state.on) tickTimers();
    // back from an expedition: show it again
    if (away && !isAway(state.active)) render();
  }, 1000);

  // bits that finds on expeditions were traded for, and pets that came
  // back with a buddy (js/trips.js)
  function collectBits() {
    const n = takeBits(), pets = takePets();
    let got = false;
    for (const [id, k] of Object.entries(pets)) {
      if (!byId[id] || !(k > 0)) continue;
      const first = !state.owned[id];
      state.owned[id] = (state.owned[id] || 0) + k;
      if (first) document.dispatchEvent(new CustomEvent('buddy:new', { detail: byId[id] }));
      got = true;
    }
    if (!n && !got) return;
    state.bits += n;
    changed();
    render();
  }
  addEventListener('storage', (e) => { if ((e.key === BITS_KEY || e.key === PETS_KEY) && e.newValue) collectBits(); });
  document.addEventListener('trips:bits', collectBits);   // opened on this very page
  onTrips(() => render());

  // The collection may have changed somewhere else: another tab, or a page
  // visited since this one, if you came back to it with the back button. Take
  // the newest save, or the next thing done here would undo it.
  function reload() {
    for (const k of Object.keys(state)) delete state[k];
    Object.assign(state, load());
    if (!spinning) { delete result.dataset.fresh; stage.className = 'bd-stage'; }
    if (!state.active && !spinning && !editing) result.innerHTML = '<b>no buddy yet</b><span>roll to get one</span>';
    render();
    document.dispatchEvent(new CustomEvent('buddy:change'));
  }
  addEventListener('storage', (e) => { if (e.key === KEY || e.key === null) reload(); });
  addEventListener('pageshow', (e) => {
    if (!e.persisted) return;
    folded = true;
    reload();
    collectBits();
    document.dispatchEvent(new CustomEvent('trips:change'));
  });

  // ---- pity: points from repeats, and a sure epic-or-better roll at PITY_MAX
  const pityEl = $('.bd-pity'), pityBar = $('.bd-pity-bar i'), pityN = $('.bd-pity-n');
  const pityOf = () => Math.max(0, Math.min(PITY_MAX, Math.floor(Number(state.pity) || 0)));
  function renderPity() {
    const p = pityOf(), full = p >= PITY_MAX;
    pityBar.style.transform = `scaleX(${p / PITY_MAX})`;
    pityN.textContent = full ? `${p}/${PITY_MAX} · next roll epic+` : `${p}/${PITY_MAX}`;
    pityEl.classList.toggle('is-full', full);
  }

  // ---- rolling
  // sure: a pity roll, which can only land on epic or better
  function pick(kind, sure) {
    // the secret rainbow ones: a small chance on a special roll, a better one on a pity roll
    const chance = (s) => (sure ? s.pity : kind === 'special' ? s.special : 0);
    if (Math.random() < chance(SECRET)) return anySecret();
    // rarer still, and only while you don't have it
    if (!state.owned[YOU.id] && Math.random() < chance(YOU)) return byId[YOU.id];
    const weights = RARITIES.map((r) => (sure && (r.id === 'common' || r.id === 'uncommon' || r.id === 'rare') ? 0 : r[kind]));
    let x = Math.random() * weights.reduce((a, b) => a + b, 0), tier = RARITIES[0].id;
    for (let i = 0; i < RARITIES.length; i++) { x -= weights[i]; if (x < 0) { tier = RARITIES[i].id; break; } }
    const pool = PETS.filter((p) => p.rarity === tier);
    return pool[(Math.random() * pool.length) | 0];
  }

  let spinning = false;
  // paid: bought with bits instead of waiting, so the timer isn't touched
  function roll(kind, paid) {
    if (spinning) return;
    if (paid) {
      if (state.bits < BUY[kind]) return;
      state.bits -= BUY[kind];
      bitsEl.textContent = `${state.bits} bits`;
    } else {
      if (left(kind) > 0) return;
      if (kind === 'free') state.lastFree = Date.now(); else state.lastSpecial = Date.now();
    }
    // a full pity counter makes this roll epic or better, and starts again
    const sure = pityOf() >= PITY_MAX;
    const won = pick(kind, sure);
    if (sure) state.pity = 0;
    save();
    spinning = true;
    tickTimers();
    result.dataset.fresh = '1';
    result.innerHTML = '<b>rolling…</b><span>&nbsp;</span>';
    stage.className = 'bd-stage';
    renderCare();
    const land = () => {
      if (won.id !== YOU.id) { reveal(); return; }
      // this one gets a scene of its own (js/cutscene.js), and is yours from
      // the start of it, even if you leave halfway
      state.owned[won.id] = 1;
      save();
      cutscene({
        pet: won,
        others: REEL,
        reveal: () => { pet.style.visibility = 'hidden'; mode = 'rest'; until = performance.now() + REST[0]; reveal(); },
        spot: () => (pet.hidden ? null : { x, y, size: SIZE }),
        done: () => { pet.style.visibility = ''; if (!pet.hidden) hop(); },
      });
    };
    const reveal = () => {
      spinning = false;
      const count = won.id === YOU.id ? 1 : (state.owned[won.id] || 0) + 1;
      state.owned[won.id] = count;
      // a repeat adds pity points
      const pts = count > 1 ? Math.min(PITY[won.rarity] || 0, PITY_MAX - pityOf()) : 0;
      if (count > 1) state.pity = Math.min(PITY_MAX, pityOf() + (PITY[won.rarity] || 0));
      state.active = won.id;
      save();
      if (count === 1) document.dispatchEvent(new CustomEvent('buddy:new', { detail: won }));
      changed();
      paintPet(reel, won);
      const tag = won.id === YOU.id ? "there's only one of you" : count === 1 ? 'new' : `×${count} · sells for ${SELL[won.rarity]} bits${pts ? ` · +${pts} pity` : ''}`;
      showResult(won, sure && won.id !== YOU.id ? (count === 1 ? 'new' : `pity · ${tag}`) : tag);
      stage.classList.add(`hit-${won.rarity}`);
      render();
      if (!pet.hidden && won.id !== YOU.id) hop();
    };
    if (reduced) { land(); return; }
    // the reel flicks through pets, slowing down, then lands
    const t0 = performance.now();
    let next = 0;
    const spin = (now) => {
      const p = (now - t0) / SPIN_TIME;
      if (p >= 1) { land(); return; }
      if (now >= next) {
        paintPet(reel, REEL[(Math.random() * REEL.length) | 0]);
        next = now + 40 + 260 * p * p;
      }
      requestAnimationFrame(spin);
    };
    requestAnimationFrame(spin);
  }
  rollBtn.free.addEventListener('click', () => roll('free'));
  rollBtn.special.addEventListener('click', () => roll('special'));
  buyBtn.free.addEventListener('click', () => roll('free', true));
  buyBtn.special.addEventListener('click', () => roll('special', true));
  fold.addEventListener('click', () => { folded = !folded; render(); });
  toggle.addEventListener('click', () => { state.on = !state.on; save(); render(); });

  // ---- wandering
  // home is beside the panel, or on top of it where there's no room beside it
  const home = () => {
    const r = dock.hidden ? null : dock.getBoundingClientRect();
    const beside = (r ? r.left : innerWidth) - SIZE - 16;
    if (!r || beside >= 8) return { x: beside, y: innerHeight - SIZE - 14 };
    return { x: r.right - SIZE - 10, y: Math.max(60, r.top - SIZE - 4) };
  };
  const behindDock = () => {
    if (dock.hidden) return false;
    const r = dock.getBoundingClientRect();
    return x < r.right && x + SIZE > r.left && y + SIZE > r.top + 6 && r.left < SIZE + 24;
  };
  let x = 0, y = 0, tx = 0, ty = 0, dir = 1, mode = 'rest', until = 0, jump = 0, placed = false;
  let lvupTimer = 0;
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
      else { tx = rand(16, innerWidth - SIZE - 16); ty = rand(70, innerHeight - SIZE - 14);
        const h = home(); if (h.y < innerHeight - SIZE - 14) ty = Math.max(60, Math.min(ty, h.y)); }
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
    if (!aura.hidden) {
      aura.style.transform = `translate(${(x - AURA_PAD).toFixed(1)}px, ${(y - lift - AURA_PAD).toFixed(1)}px)`;
      drawAura(reduced ? 0 : now);
    }
    if (!crown.hidden) crown.style.transform = `${pet.style.transform} translate(${crownAt[0].toFixed(1)}px, ${crownAt[1].toFixed(1)}px)`;
    // footprints tint perk: a pixel print every few steps, left then right
    if (mode === 'walk' && !reduced && document.documentElement.dataset.tintPerks?.includes('footprints')) {
      stepDist += SPEED * dt;
      if (stepDist > 16) { stepDist = 0; footprint(x + SIZE / 2 + (stepSide = -stepSide) * 5, y + SIZE - 3); }
    }
    if (say.classList.contains('is-on')) {
      // centered over the buddy, but never past the edges of the screen or
      // under the panel, when the buddy is standing beside it
      const half = say.offsetWidth / 2, d = dock.hidden ? null : dock.getBoundingClientRect();
      const beside = d && x + SIZE <= d.left + 6 && y - lift > d.top && d.left > half * 2 + 12;
      const sx = Math.min(Math.max(x + SIZE / 2, half + 6), (beside ? d.left : innerWidth) - half - 6);
      say.style.transform = `translate(${sx.toFixed(1)}px, ${(y - lift - 8).toFixed(1)}px) translate(-50%, -100%)`;
    }
  }
  // tier 3: sparkles blink around it; tier 4: + pixels orbit it;
  // tier 5: + rays turn slowly behind it (and the crown)
  function drawAura(now) {
    const S = aura.width, c = S / 2, g = auraG;
    g.clearRect(0, 0, S, S);
    const fg = auraFg;
    const t = now / 1000;
    if (tier >= 5) {
      g.fillStyle = tierColor;
      g.globalAlpha = 0.55;
      for (let i = 0; i < 12; i++) {
        const a = t * 0.5 + (i / 12) * Math.PI * 2;
        for (let r = SIZE * 0.42; r < c - 2; r += 6) {
          g.fillRect(Math.round((c + Math.cos(a) * r) / 3) * 3 - 1.5, Math.round((c + Math.sin(a) * r) / 3) * 3 - 1.5, 3, 3);
        }
      }
      g.globalAlpha = 1;
    }
    if (tier >= 4) {
      const rx = SIZE / 2 + 16, ry = rx * 0.32;
      for (let i = 0; i < 6; i++) {
        const a = t * 2.2 + (i / 6) * Math.PI * 2;
        g.fillStyle = i % 2 ? fg : tierColor;
        g.fillRect(Math.round((c + Math.cos(a) * rx) / 3) * 3 - 3, Math.round((c + SIZE * 0.18 + Math.sin(a) * ry) / 3) * 3 - 3, 6, 6);
      }
    }
    if (tier >= 3) {
      for (let i = 0; i < 4; i++) {
        // each sparkle blinks on its own beat at a spot that moves each blink
        const beat = t * 1.3 + i * 0.37, n = Math.floor(beat), k = beat - n;
        const h = Math.sin((n + 1) * 91.7 + i * 13.1) * 43758.5;
        const a = (h - Math.floor(h)) * Math.PI * 2, r = SIZE * 0.45 + ((h * 7) % 1 + 1) % 1 * (AURA_PAD - 6);
        const arm = [0, 3, 6, 3, 0][Math.min(4, Math.floor(k * 5))];
        if (!arm) continue;
        const sx = Math.round((c + Math.cos(a) * r) / 3) * 3, sy = Math.round((c + Math.sin(a) * r) / 3) * 3;
        g.fillStyle = i % 2 ? tierColor : fg;
        g.fillRect(sx - 1.5, sy - 1.5 - arm, 3, 3 + arm * 2);
        g.fillRect(sx - 1.5 - arm, sy - 1.5, 3 + arm * 2, 3);
      }
    }
  }
  let stepDist = 0, stepSide = 1;
  function footprint(fx, fy) {
    const f = document.createElement('i');
    f.className = 'buddy-print';
    f.setAttribute('aria-hidden', 'true');
    f.style.transform = `translate(${Math.round(fx)}px, ${Math.round(fy)}px)`;
    f.addEventListener('animationend', () => f.remove());
    document.body.append(f);
  }
  let sayTimer = 0;
  function hop(text) {
    jump = reduced ? 0 : 0.45;
    if (!state.active || pet.hidden) return;
    say.textContent = typeof text === 'string' ? text : `${nameOf(state, state.active)} · lv ${levelOf(state, state.active)}`;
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
  // on a phone the panel opens over where it was resting: it hops back on top
  new ResizeObserver(() => { if (placed && mode !== 'held' && behindDock()) { ({ x, y } = home()); mode = 'rest'; } }).observe(dock);

  collectBits();
  render();
}

// the crown: g gold, l light gold, r ruby, d dark gold; outlined like the pets
function paintCrown(canvas) {
  const rows = ['g..g..g', 'gg.l.gg', 'glggglg', 'grglgrg', 'ddddddd'];
  const col = { g: '#ffc83a', l: '#fff0a0', r: '#ff4d6d', d: '#d8961a' };
  const w = rows[0].length + 2, h = rows.length + 2;
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  const at = (x, y) => rows[y - 1] && rows[y - 1][x - 1] && rows[y - 1][x - 1] !== '.';
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (at(x, y)) ctx.fillStyle = col[rows[y - 1][x - 1]];
      else if (at(x - 1, y) || at(x + 1, y) || at(x, y - 1) || at(x, y + 1)) ctx.fillStyle = '#4a3208';
      else continue;
      ctx.fillRect(x, y, 1, 1);
    }
  }
}

// chance of rare or better, for the little odds line
function oddsRare(kind) {
  return RARITIES.slice(2).reduce((a, r) => a + r[kind], 0);
}
