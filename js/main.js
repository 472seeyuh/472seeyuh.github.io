import { initTheme } from './theme.js';
import { initSwarm } from './swarm.js';
import { initParticles } from './particles.js';
import { initPicker } from './picker.js';
import { initCats, MAX_CATS } from './cats.js';
import { initPendulum, COUNT as PEND_COUNT, MAX_COUNT as PEND_MAX, SPREAD as PEND_SPREAD, GRAVITY as PEND_GRAVITY, START_GRAVITY as PEND_START_G } from './pendulum.js';
import { initBuddy } from './buddy.js';
import { initTint } from './tint.js';
import { initPerks } from './perks.js';
import { initSky } from './sky.js';
import { initMenu } from './menu.js';
import { slider } from './slider.js';
import { activeCosmetics, onTrips } from './trips.js';

const $ = (sel) => document.querySelector(sel);

// Each part is independent: if one fails, the rest still work.
function safely(name, fn) {
  try { return fn(); } catch (err) { console.error(`[${name}]`, err); return undefined; }
}

// Set the year first, so the swarm types it like everything else.
$('.year').textContent = new Date().getFullYear();

safely('theme', initTheme);
safely('sky', initSky);
safely('menu', initMenu);
// finds from expeditions: the CSS ones read this; the rest listen for changes themselves
const flagCosmetics = () => { document.documentElement.dataset.cosmetics = activeCosmetics().join(' '); };
safely('cosmetics', () => { flagCosmetics(); onTrips(flagCosmetics); });

const swarmOk = safely('swarm', () => { initSwarm({ meter: $('.build-meter') }); return true; });
if (!swarmOk) document.documentElement.classList.remove('build-on');

const hero = $('.hero');
const particles = safely('particles', () => initParticles({
  canvas: $('.particles'),
  section: hero,
  hud: { shape: $('.hud-shape'), int: $('.hud-int'), bar: $('.hud-bar'), count: $('.hud-count') },
}));
if (particles) {
  safely('particle slider', () => slider($('.slider[name="particles"]'), {
    value: particles.count,
    format: (v) => (+v).toLocaleString('en-US'),
    onInput: (v) => particles.setCount(+v),
  }));
  safely('shape picker', () => initPicker({ button: $('.shape-toggle'), panel: $('.shape-menu'), particles }));
} else {
  hero.classList.add('no-webgl');
}

const cats = safely('cats', () => initCats({
  box: $('.catbox'),
  countEl: $('.cat-count'),
  hitsEl: $('.cat-hits'),
}));

if (cats) {
  safely('sliders', () => {
    // One slider: how many cats, from 1 to MAX_CATS on a logarithmic scale so
    // small numbers stay easy to pick. Their size follows from the count.
    const STEPS = 1000, LOG_MAX = Math.log(MAX_CATS);
    const toCount = (v) => Math.round(Math.exp((v / STEPS) * LOG_MAX));
    const catsInput = $('.slider[name="cats"]');
    catsInput.max = STEPS;
    slider(catsInput, {
      value: Math.round((Math.log(cats.count) / LOG_MAX) * STEPS),
      format: (v) => { const n = toCount(+v); return n === 1 ? '1 cat · fills the box' : `${n.toLocaleString('en-US')} cats`; },
      onInput: (v) => cats.setCount(toCount(+v)),
    });
  });
} else {
  $('.slider[name="cats"]').closest('.knob').hidden = true;
}

const pendulums = safely('pendulum', () => initPendulum({
  box: $('.pendbox'),
  spreadEl: $('.pend-spread'),
}));

if (pendulums) {
  safely('pendulum sliders', () => {
    // gravity, as a multiple of the usual
    const gOut = $('.pend-g');
    gOut.textContent = `${PEND_START_G.toFixed(2)}×`;
    slider($('.slider[name="gravity"]'), {
      value: PEND_START_G,
      format: (v) => `gravity ${(+v).toFixed(2)}×`,
      onInput: (v) => { gOut.textContent = `${(+v).toFixed(2)}×`; pendulums.setGravity(PEND_GRAVITY * v); },
    });

    // how many, from 1 to PEND_MAX on a logarithmic scale
    const STEPS = 10000, LOG_MAX = Math.log(PEND_MAX);
    const toCount = (v) => Math.round(Math.exp((v / STEPS) * LOG_MAX));
    const countOut = $('.pend-count');
    countOut.textContent = PEND_COUNT.toLocaleString('en-US');
    const countInput = $('.slider[name="pendulums"]');
    countInput.max = STEPS;
    slider(countInput, {
      value: Math.round((Math.log(PEND_COUNT) / LOG_MAX) * STEPS),
      format: (v) => { const n = toCount(+v); return n === 1 ? '1 pendulum' : `${n.toLocaleString('en-US')} pendulums`; },
      onInput: (v) => { const n = toCount(+v); countOut.textContent = n.toLocaleString('en-US'); pendulums.setCount(n); },
    });

    // the angle between neighbouring launches, from a millionth of a degree
    // to a whole degree, on a logarithmic scale
    const toDeg = (v) => 10 ** (-6 + v / 100);
    // two significant figures, written out in full (0.000001°, not 1e-6°)
    const showDeg = (d) => d.toFixed(Math.max(0, Math.min(8, 1 - Math.floor(Math.log10(d))))).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '') + '°';
    const apartOut = $('.pend-apart');
    apartOut.textContent = showDeg(PEND_SPREAD);
    slider($('.slider[name="apart"]'), {
      value: Math.round((Math.log10(PEND_SPREAD) + 6) * 100),
      format: (v) => `${showDeg(toDeg(+v))} apart`,
      onInput: (v) => { const d = toDeg(+v); apartOut.textContent = showDeg(d); pendulums.setSpread(d); },
    });
  });
} else {
  document.querySelectorAll('.pend-meta .knob').forEach((k) => { k.hidden = true; });
}

const buddyOk = safely('buddy', () => { initBuddy({ toggle: $('.buddy-toggle') }); return true; });
if (!buddyOk) $('.buddy-toggle').hidden = true;
const tintOk = safely('tint', () => { initTint({ button: $('.tint-toggle') }); return true; });
if (!tintOk) $('.tint-toggle').hidden = true;
safely('perks', initPerks);
