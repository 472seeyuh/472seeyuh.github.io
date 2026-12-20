// Buddy progress: names, bits (the currency), levels and tint perks.
//
// Pets can be sold for bits; bits level up the pets you own, from 1 to
// MAX_LEVEL. Each level up gives the pet's tint a perk (PERKS), and level 5
// has them all. Everything lives in the same localStorage entry as the
// collection ('buddy'), so tint.js can read it too.

import { PETS } from './pets.js';

export const MAX_LEVEL = 5;

// what one copy of a pet sells for
export const SELL = { common: 5, uncommon: 12, rare: 30, epic: 75, legendary: 200 };

// what a roll costs in bits, any time, on top of the free ones. On average
// a spare from a roll sells for about half of this, so bits can't be farmed
export const BUY = { free: 30, special: 90 };

// bits to go from level 1 to 2, 2 to 3, 3 to 4 and 4 to 5: the first is
// one common pet's worth, 160 in all
export const COSTS = [5, 15, 40, 100];
export const upgradeCost = (level) => COSTS[level - 1];

// what each level adds to the pet's tint (level 5 adds two)
export const PERKS = [
  { id: 'accents', level: 2, name: 'accents', about: 'the orange highlights, selections and focus rings take the color' },
  { id: 'grids', level: 3, name: 'grids', about: 'the dot grids, box borders and section numbers take the color' },
  { id: 'footprints', level: 4, name: 'footprints', about: 'your buddy leaves fading pixel footprints in the color' },
  { id: 'dust', level: 5, name: 'dust', about: 'specks of colored pixel dust drift up the page' },
  { id: 'crown', level: 5, name: 'crown', about: 'the particle shape takes the color, and this buddy wears a crown' },
];

export const levelOf = (state, id) => Math.min(MAX_LEVEL, Math.max(1, (state.levels && state.levels[id]) || 1));
export const perksAt = (level) => PERKS.filter((k) => level >= k.level);

// the name you gave it, or its own
const byId = Object.fromEntries(PETS.map((p) => [p.id, p]));
export const nameOf = (state, id) => (state.names && state.names[id]) || (byId[id] ? byId[id].name : id);
export const MAX_NAME = 14;
export const cleanName = (s) => String(s).replace(/[\u0000-\u001f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, MAX_NAME);

// read the saved buddy state (for modules other than buddy.js)
export function readBuddy() {
  try { return JSON.parse(localStorage.getItem('buddy') || '{}') || {}; } catch { return {}; }
}
