// Expeditions: the rules, shared by the expeditions page and the home page.
//
// You send buddies up into the sky (DESTS). A trip takes real time, and
// keeps going with the page closed. When a buddy comes back it brings one
// find, a cosmetic (COSMETICS) that adds a small touch to the home page:
// something in the sky, the sliders, the cat box, the particle shape or the
// building agents. Farther trips take longer and find rarer things, and a
// rarer or higher-level buddy is luckier. A find you already have is
// traded for bits instead.
//
// Everything is in localStorage under 'trips'. The expeditions page never
// writes the buddy collection itself: bits it pays out wait under
// 'tripBits' until js/buddy.js collects them.

import { PETS, SECRET, anySecret } from './pets.js';
import { readBuddy, levelOf } from './progress.js';

export const KEY = 'trips';
export const BITS_KEY = 'tripBits';
export const PETS_KEY = 'tripPets';
export const SLOTS = 3;
const MIN = 60 * 1000;

export const RARITY_ORDER = ['common', 'uncommon', 'rare', 'epic', 'legendary'];

// how far up, how long, and the odds (%) of each rarity of find
export const DESTS = [
  { id: 'clouds', name: 'low clouds', alt: 0.2, time: 2 * MIN, odds: [70, 25, 5, 0, 0] },
  { id: 'winds', name: 'high winds', alt: 0.45, time: 8 * MIN, odds: [35, 40, 20, 5, 0] },
  { id: 'moon', name: 'the moon', alt: 0.7, time: 20 * MIN, odds: [10, 30, 35, 20, 5] },
  { id: 'deep', name: 'deep sky', alt: 0.92, time: 45 * MIN, odds: [0, 10, 35, 35, 20] },
];

// what each find does on the home page; `where` says which part it touches
export const COSMETICS = [
  { id: 'moon', name: 'pixel moon', rarity: 'common', where: 'night sky', about: 'a crescent moon hangs in the night sky' },
  { id: 'balloon', name: 'balloon', rarity: 'common', where: 'day sky', about: 'a hot-air balloon drifts across the day sky' },
  { id: 'starthumbs', name: 'star knobs', rarity: 'common', where: 'sliders', about: 'the slider knobs turn into pixel stars' },
  { id: 'comets', name: 'comet tails', rarity: 'uncommon', where: 'night sky', about: 'shooting stars leave rainbow tails' },
  { id: 'crew', name: 'crew badges', rarity: 'uncommon', where: 'agents', about: 'the agents that build the page are named after your buddies and wear their colors' },
  { id: 'shower', name: 'meteor shower', rarity: 'rare', where: 'night sky', about: 'now and then, a burst of shooting stars' },
  { id: 'rainbow', name: 'rainbow', rarity: 'rare', where: 'day sky', about: 'a pixel rainbow over the day sky' },
  { id: 'constellation', name: 'constellation', rarity: 'epic', where: 'night sky', about: 'your buddy, traced in the stars' },
  { id: 'buddybox', name: 'buddy box', rarity: 'epic', where: 'cat box', about: 'the cat box fills with your buddies instead' },
  { id: 'statue', name: 'statue', rarity: 'legendary', where: 'particles', about: 'the particle shape can become a statue of your buddy' },
];

// bits for a find you already have
export const DUPE_BITS = { common: 5, uncommon: 10, rare: 20, epic: 40, legendary: 80 };

const byId = Object.fromEntries(PETS.map((p) => [p.id, p]));
export const destOf = (id) => DESTS.find((d) => d.id === id) || DESTS[0];
export const cosmeticOf = (id) => COSMETICS.find((c) => c.id === id);

function defaults() { return { slots: Array(SLOTS).fill(null), finds: {}, off: {} }; }
export function readTrips() {
  let t;
  try { t = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { t = null; }
  t = { ...defaults(), ...(t && typeof t === 'object' ? t : {}) };
  if (!Array.isArray(t.slots)) t.slots = [];
  t.slots = Array.from({ length: SLOTS }, (_, i) => t.slots[i] || null);
  return t;
}
export function saveTrips(t) {
  try { localStorage.setItem(KEY, JSON.stringify(t)); } catch {}
  document.dispatchEvent(new CustomEvent('trips:change'));
}

// pets out on a trip right now (not back yet)
export const awayIds = (t, now = Date.now()) => new Set(t.slots.filter((s) => s && now < s.end).map((s) => s.pet));
export const isAway = (petId) => awayIds(readTrips()).has(petId);
// when the given pet gets back, or 0
export function backAt(petId) {
  const s = readTrips().slots.find((x) => x && x.pet === petId && Date.now() < x.end);
  return s ? s.end : 0;
}

// cosmetics found and switched on
export function activeCosmetics(t = readTrips()) {
  return COSMETICS.filter((c) => t.finds[c.id] && !t.off[c.id]).map((c) => c.id);
}
export const hasCosmetic = (id) => activeCosmetics().includes(id);

// Call back when cosmetics or trips change, in this tab or another one.
export function onTrips(cb) {
  document.addEventListener('trips:change', cb);
  addEventListener('storage', (e) => { if (e.key === KEY || e.key === null) cb(); });
}

// How lucky a pet is: each level past 1 and each rarity step past common
// gives a chance to bump the find up one rarity.
export function luckOf(petId, buddy = readBuddy()) {
  const p = byId[petId];
  if (!p) return 0;
  const r = p.rarity === 'unique' ? RARITY_ORDER.length + 1 : p.rarity === 'secret' ? RARITY_ORDER.length : RARITY_ORDER.indexOf(p.rarity);
  return (levelOf(buddy, petId) - 1) * 0.04 + r * 0.03;
}

// What a pet brings back from dest: a cosmetic, and bits if it's a repeat.
export function rollFind(t, dest, petId, buddy = readBuddy()) {
  const odds = dest.odds;
  let x = Math.random() * odds.reduce((a, b) => a + b, 0), r = 0;
  for (; r < odds.length; r++) { x -= odds[r]; if (x < 0) break; }
  r = Math.min(r, odds.length - 1);
  // luck: one step rarer, if this place has anything rarer
  const top = odds.reduce((m, o, i) => (o > 0 ? i : m), 0);
  if (r < top && Math.random() < luckOf(petId, buddy)) r++;
  const rarity = RARITY_ORDER[r];
  // prefer something new of that rarity, so collections fill up
  const pool = COSMETICS.filter((c) => c.rarity === rarity);
  const fresh = pool.filter((c) => !t.finds[c.id]);
  const list = fresh.length ? fresh : pool;
  const c = list[(Math.random() * list.length) | 0];
  const dupe = !!t.finds[c.id];
  return { id: c.id, dupe, bits: dupe ? DUPE_BITS[c.rarity] : 0 };
}

// Hand bits to the buddy collection (js/buddy.js picks them up).
export function payBits(n) {
  if (!n) return;
  let have = 0;
  try { have = Number(localStorage.getItem(BITS_KEY)) || 0; } catch {}
  try { localStorage.setItem(BITS_KEY, String(have + n)); } catch {}
  document.dispatchEvent(new CustomEvent('trips:bits'));
}
export function takeBits() {
  let n = 0;
  try { n = Number(localStorage.getItem(BITS_KEY)) || 0; localStorage.removeItem(BITS_KEY); } catch {}
  return Math.max(0, Math.floor(n));
}

// A secret buddy can follow a buddy home from deep sky.
export const stowaway = (dest) => (dest.id === 'deep' && Math.random() < SECRET.deepSky ? anySecret().id : null);
// Hand a pet to the collection, the same way as bits.
export function payPet(id) {
  let have = {};
  try { have = JSON.parse(localStorage.getItem(PETS_KEY) || '{}') || {}; } catch {}
  have[id] = (have[id] || 0) + 1;
  try { localStorage.setItem(PETS_KEY, JSON.stringify(have)); } catch {}
  document.dispatchEvent(new CustomEvent('trips:bits'));
}
export function takePets() {
  let have = {};
  try { have = JSON.parse(localStorage.getItem(PETS_KEY) || '{}') || {}; localStorage.removeItem(PETS_KEY); } catch {}
  return have;
}

// The buddy the cosmetics show (the one you picked on the home page, or any you own).
export function shownPet(buddy = readBuddy()) {
  const owned = buddy.owned || {};
  if (buddy.active && owned[buddy.active] && byId[buddy.active]) return byId[buddy.active];
  return PETS.find((p) => owned[p.id]) || null;
}
