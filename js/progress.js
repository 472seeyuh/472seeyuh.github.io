// Buddy progress: names, bits (the currency), levels and tint perks.
//
// Duplicate pets can be sold for bits; bits level up the pets you own, up to
// MAX_LEVEL. Every 5 levels a pet's tint gains a perk (PERKS), so a tint at
// level 25 has all five. Everything lives in the same localStorage entry as
// the collection ('buddy'), so tint.js can read it too.

import { PETS } from './pets.js';

export const MAX_LEVEL = 25;
export const PERK_EVERY = 5;

// what one duplicate sells for
export const SELL = { common: 5, uncommon: 12, rare: 30, epic: 75, legendary: 200 };

// what a roll costs in bits, any time, on top of the free ones. On average
// a spare from a roll sells for about half of this, so bits can't be farmed
export const BUY = { free: 30, special: 90 };

// bits to go from level L to L + 1: 8 at first, about 220 for the last one,
// about 2,200 to take a pet from 1 to 25
export const upgradeCost = (level) => 5 + 3 * level + Math.floor((level * level) / 4);

// in order; a tint gets the first n perks at level n × PERK_EVERY
export const PERKS = [
  { id: 'accents', name: 'accents', about: 'the orange highlights, selections and focus rings take the color' },
  { id: 'grids', name: 'grids', about: 'the dot grids, box borders and section numbers take the color' },
  { id: 'footprints', name: 'footprints', about: 'your buddy leaves fading pixel footprints in the color' },
  { id: 'dust', name: 'dust', about: 'specks of colored pixel dust drift up the page' },
  { id: 'crown', name: 'crown', about: 'the particle shape takes the color, and this buddy wears a crown' },
];

export const levelOf = (state, id) => Math.min(MAX_LEVEL, Math.max(1, (state.levels && state.levels[id]) || 1));
export const perksAt = (level) => PERKS.slice(0, Math.floor(level / PERK_EVERY));

// the name you gave it, or its own
const byId = Object.fromEntries(PETS.map((p) => [p.id, p]));
export const nameOf = (state, id) => (state.names && state.names[id]) || (byId[id] ? byId[id].name : id);
export const MAX_NAME = 14;
export const cleanName = (s) => String(s).replace(/[\u0000-\u001f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, MAX_NAME);

// read the saved buddy state (for modules other than buddy.js)
export function readBuddy() {
  try { return JSON.parse(localStorage.getItem('buddy') || '{}') || {}; } catch { return {}; }
}
