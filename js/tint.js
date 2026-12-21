// Tints: every buddy you collect unlocks its color as a tint for the site.
//
// A tint doesn't recolor anything outright: the background, text and lines
// are each mixed a little toward the color (see :root[data-tint] in
// style.css), so the page keeps its look, just warmer, cooler or greener.
// The menu sits next to the light/dark toggle; locked tints show as ???
// until you roll that buddy. The choice is saved in localStorage, and the
// little script in <head> applies it before the page paints.
//
// Levelling a buddy up upgrades its tint: every 5 levels adds a perk (see
// js/progress.js), listed in data-tint-perks on <html> for the CSS and
// scripts that draw them.

import { PETS, isSecret } from './pets.js';
import { readBuddy, levelOf, perksAt, nameOf } from './progress.js';

const KEY = 'tint';

const owned = () => readBuddy().owned || {};

export function initTint({ button }) {
  const root = document.documentElement;
  const label = button.querySelector('.tint-name');
  const menu = document.createElement('ul');
  menu.className = 'tint-menu mono';
  menu.id = 'tint-menu';
  menu.setAttribute('role', 'listbox');
  menu.setAttribute('aria-label', 'Tint');
  menu.tabIndex = -1;
  menu.hidden = true;
  document.body.append(menu);
  button.setAttribute('aria-controls', menu.id);

  // The rainbow dragon's tint goes round the color wheel: a step every few
  // seconds (the canvases reread the color on each step, so not every frame).
  // Still with reduce motion.
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let cycle = 0, hue = 0;
  const hex = (h) => {
    const S = 0.85, L = 0.6, a = S * Math.min(L, 1 - L);   // hsl(h, 85%, 60%)
    const f = (n) => { const k = (n + h / 30) % 12; return Math.round(255 * (L - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); };
    return `#${[f(0), f(8), f(4)].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
  };
  function spin(on) {
    if (on && !cycle && !reduced.matches) {
      cycle = setInterval(() => { hue = (hue + 15) % 360; root.style.setProperty('--tint', hex(hue)); }, 2500);
    } else if (!on && cycle) { clearInterval(cycle); cycle = 0; }
  }

  let current = 'none';
  function apply(id) {
    const pet = PETS.find((p) => p.id === id);
    const buddy = readBuddy();
    if (pet) {
      const perks = perksAt(levelOf(buddy, pet.id)).map((k) => k.id).join(' ');
      root.style.setProperty('--tint', pet.tint);
      root.dataset.tint = pet.id;
      if (perks) root.dataset.tintPerks = perks; else delete root.dataset.tintPerks;
      try { localStorage.setItem(KEY, JSON.stringify({ id: pet.id, color: pet.tint, perks })); } catch {}
      if (pet.rainbow) root.style.setProperty('--tint', hex(hue));
      spin(!!pet.rainbow);
    } else {
      spin(false);
      root.style.removeProperty('--tint');
      delete root.dataset.tint;
      delete root.dataset.tintPerks;
      try { localStorage.removeItem(KEY); } catch {}
    }
    current = pet ? pet.id : 'none';
    label.textContent = pet ? nameOf(buddy, pet.id).toLowerCase() : 'none';
    button.setAttribute('aria-label', `Tint: ${label.textContent}`);
  }
  // keep a saved tint only if its buddy is still in the collection
  const saved = root.dataset.tint;
  apply(saved && owned()[saved] ? saved : 'none');

  // ---- the menu
  let items = [], active = -1;
  function build() {
    const buddy = readBuddy(), have = buddy.owned || {};
    // the secret buddy's tint is only listed once you have it
    const list = [{ id: 'none', name: 'none', open: true }, ...PETS.filter((p) => !isSecret(p) || have[p.id]).map((p) => ({
      id: p.id, name: nameOf(buddy, p.id), tint: p.tint, open: !!have[p.id],
      perks: perksAt(levelOf(buddy, p.id)).length, rainbow: !!p.rainbow,
    }))];
    const n = list.filter((t) => t.open).length - 1;
    menu.innerHTML = `<li class="tm-head" role="presentation">tints ${n}/${list.length - 1}</li>`;
    items = list.map((t) => {
      const li = document.createElement('li');
      li.id = `tint-${t.id}`;
      li.setAttribute('role', 'option');
      li.setAttribute('aria-selected', String(t.id === current));
      if (!t.open) li.setAttribute('aria-disabled', 'true');
      // built with textContent: names are typed in by the visitor
      const sw = document.createElement('span');
      sw.className = 'tm-sw';
      if (t.open && t.tint) sw.style.setProperty('--sw', t.tint);
      if (t.open && t.rainbow) sw.classList.add('is-rainbow');
      const nm = document.createElement('span');
      nm.className = 'tm-name';
      nm.textContent = t.open ? t.name.toLowerCase() : '???';
      const nt = document.createElement('span');
      nt.className = 'tm-note';
      const tier = t.open && t.perks ? `+${t.perks}` : '';
      nt.textContent = t.id === current ? ['on', tier].filter(Boolean).join(' ') : t.open ? tier : 'locked';
      if (t.perks) li.title = `${t.perks} tint perk${t.perks > 1 ? 's' : ''}`;
      li.append(sw, nm, nt);
      li.addEventListener('click', () => { if (t.open) { apply(t.id); close(true); } });
      li.addEventListener('pointermove', () => { if (t.open) focusItem(items.indexOf(li)); });
      menu.append(li);
      return li;
    });
  }
  const isOpen = (i) => items[i] && items[i].getAttribute('aria-disabled') !== 'true';
  function focusItem(i) {
    items.forEach((li, k) => li.classList.toggle('is-active', k === i));
    active = i;
    if (items[i]) { menu.setAttribute('aria-activedescendant', items[i].id); items[i].scrollIntoView({ block: 'nearest' }); }
  }
  function open() {
    build();
    const r = button.getBoundingClientRect();
    menu.style.top = `${Math.round(r.bottom + 6)}px`;
    menu.style.right = `${Math.max(8, Math.round(innerWidth - r.right))}px`;
    menu.hidden = false;
    button.setAttribute('aria-expanded', 'true');
    focusItem(Math.max(0, items.findIndex((li) => li.getAttribute('aria-selected') === 'true')));
    menu.focus();
  }
  function close(refocus) {
    menu.hidden = true;
    button.setAttribute('aria-expanded', 'false');
    if (refocus) button.focus();
  }
  button.addEventListener('click', () => (menu.hidden ? open() : close(false)));
  menu.addEventListener('keydown', (e) => {
    const step = (d) => {
      let i = active;
      for (let k = 0; k < items.length; k++) { i = (i + d + items.length) % items.length; if (isOpen(i)) break; }
      focusItem(i);
    };
    if (e.key === 'ArrowDown') { e.preventDefault(); step(1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); step(-1); }
    else if (e.key === 'Home') { e.preventDefault(); focusItem(0); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (isOpen(active)) { items[active].click(); } }
    else if (e.key === 'Escape' || e.key === 'Tab') { close(e.key === 'Escape'); }
  });
  document.addEventListener('pointerdown', (e) => {
    if (!menu.hidden && !menu.contains(e.target) && !button.contains(e.target)) close(false);
  });
  addEventListener('resize', () => { if (!menu.hidden) close(false); });

  // a new buddy: its tint is ready to pick
  document.addEventListener('buddy:new', () => { if (!menu.hidden) build(); });
  // renamed, levelled up, or sold its last copy: refresh the label and perks
  document.addEventListener('buddy:change', () => {
    apply(current !== 'none' && owned()[current] ? current : 'none');
    if (!menu.hidden) build();
  });
}
