// Buddy progress: names, bits (the currency), levels and tint perks.
//
// Pets can be sold for bits; bits level up the pets you own, from 1 to
// MAX_LEVEL. Each level up gives the pet's tint a perk (PERKS), and level 5
// has them all. Everything lives in the same localStorage entry as the
// collection ('buddy'), so tint.js can read it too.

import { PETS } from './pets.js';

export const MAX_LEVEL = 5;

// what one copy of a pet sells for
export const SELL = { common: 5, uncommon: 12, rare: 30, epic: 75, legendary: 200, secret: 500 };   // You (js/pets.js) can't be sold

// what a roll costs in bits, any time, on top of the free ones
export const BUY = { free: 20, special: 50 };

// Pity: rolling a buddy you already have adds pity points, more for rarer
// ones. At PITY_MAX the next roll (either kind) is sure to be epic or
// better, and the counter starts again from 0.
export const PITY = { common: 1, uncommon: 2, rare: 5, epic: 10, legendary: 20, secret: 20 };
export const PITY_MAX = 100;

// bits to go from level 1 to 2, 2 to 3, 3 to 4 and 4 to 5: the first is
// one common pet's worth, 160 in all
export const COSTS = [5, 15, 40, 100];
export const upgradeCost = (level) => COSTS[level - 1];

// each level is a tier with its own name and look: the panel, the buddy and
// its collection square all change with it (style.css, [data-tier])
export const TIERS = [
  { level: 1, name: 'plain' },
  { level: 2, name: 'spark' },
  { level: 3, name: 'flare' },
  { level: 4, name: 'blaze' },
  { level: 5, name: 'crowned' },
];

// what each level adds to the pet's tint (level 5 adds two)
export const PERKS = [
  { id: 'accents', level: 2, name: 'accents', about: 'the orange highlights, selections and focus rings take the color' },
  { id: 'grids', level: 3, name: 'grids', about: 'the dot grids, box borders and section numbers take the color' },
  { id: 'footprints', level: 4, name: 'footprints', about: 'your buddy leaves fading pixel footprints in the color' },
  { id: 'dust', level: 5, name: 'dust', about: 'specks of colored pixel dust drift up the page' },
  { id: 'crown', level: 5, name: 'crown', about: 'the particle shape takes the color, and this buddy wears a crown' },
];

// levels[id] is the highest level a pet has reached; picked[id] is a lower
// level you chose to show it at instead (its perks, crown and tint follow)
const clampLevel = (n) => Math.min(MAX_LEVEL, Math.max(1, Math.floor(Number(n)) || 1));
export const reachedOf = (state, id) => clampLevel(state.levels && state.levels[id]);
export const levelOf = (state, id) => {
  const top = reachedOf(state, id), pick = state.picked && state.picked[id];
  return pick ? Math.min(top, clampLevel(pick)) : top;
};

// how many pets you have in all, spares included
export const petCount = (state) => Object.values(state.owned || {}).reduce((a, n) => a + (n > 0 ? n : 0), 0);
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
