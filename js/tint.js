// Tints: every buddy you collect unlocks its color as a tint for the site.
//
// A tint doesn't recolor anything outright: the background, text and lines
// are each mixed a little toward the color (see :root[data-tint] in
// style.css), so the page keeps its look, just warmer, cooler or greener.
// The menu sits next to the light/dark toggle; locked tints show as ???
// until you roll that buddy. The choice is saved in localStorage, and the
// little script in <head> applies it before the page paints.

import { PETS } from './pets.js';

const KEY = 'tint';

const owned = () => {
  try { return JSON.parse(localStorage.getItem('buddy') || '{}').owned || {}; } catch { return {}; }
};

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

  let current = 'none';
  function apply(id) {
    const pet = PETS.find((p) => p.id === id);
    if (pet) {
      root.style.setProperty('--tint', pet.tint);
      root.dataset.tint = pet.id;
      try { localStorage.setItem(KEY, JSON.stringify({ id: pet.id, color: pet.tint })); } catch {}
    } else {
      root.style.removeProperty('--tint');
      delete root.dataset.tint;
      try { localStorage.removeItem(KEY); } catch {}
    }
    current = pet ? pet.id : 'none';
    label.textContent = pet ? pet.name.toLowerCase() : 'none';
    button.setAttribute('aria-label', `Tint: ${label.textContent}`);
  }
  // keep a saved tint only if its buddy is still in the collection
  const saved = root.dataset.tint;
  apply(saved && owned()[saved] ? saved : 'none');

  // ---- the menu
  let items = [], active = -1;
  function build() {
    const have = owned();
    const list = [{ id: 'none', name: 'none', open: true }, ...PETS.map((p) => ({ id: p.id, name: p.name, tint: p.tint, open: !!have[p.id] }))];
    const n = list.filter((t) => t.open).length - 1;
    menu.innerHTML = `<li class="tm-head" role="presentation">tints ${n}/${PETS.length}</li>`;
    items = list.map((t) => {
      const li = document.createElement('li');
      li.id = `tint-${t.id}`;
      li.setAttribute('role', 'option');
      li.setAttribute('aria-selected', String(t.id === current));
      if (!t.open) li.setAttribute('aria-disabled', 'true');
      li.innerHTML =
        `<span class="tm-sw"${t.open && t.tint ? ` style="--sw: ${t.tint}"` : ''}></span>` +
        `<span>${t.open ? t.name.toLowerCase() : '???'}</span>` +
        `<span class="tm-note">${t.id === current ? 'on' : t.open ? '' : 'locked'}</span>`;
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
}
