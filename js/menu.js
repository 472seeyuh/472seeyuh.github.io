// The menu on small screens, where the links don't fit in the top bar.
//
// A full-screen list of the same links as the bar's own <nav>, so there's one
// list to edit (in the HTML). It's laid over the page outside the bar, because
// the bar inverts itself against whatever is under it.

export function initMenu() {
  const bar = document.querySelector('.bar'), tools = bar.querySelector('.bar-tools');
  const root = document.documentElement;
  const small = matchMedia('(max-width: 860px)');

  const button = document.createElement('button');
  button.className = 'menu-toggle';
  button.type = 'button';
  button.textContent = 'menu';
  button.setAttribute('aria-expanded', 'false');
  button.setAttribute('aria-controls', 'site-menu');
  tools.append(button);

  const menu = document.createElement('nav');
  menu.className = 'site-menu';
  menu.id = 'site-menu';
  menu.hidden = true;
  menu.setAttribute('aria-label', 'Menu');
  for (const link of bar.querySelectorAll('.bar-nav a')) menu.append(link.cloneNode(true));

  // the buddy switch has no room in the bar on a phone, so it sits here too
  const toggle = bar.querySelector('.buddy-toggle');
  let buddy = null;
  if (toggle) {
    buddy = document.createElement('button');
    buddy.type = 'button';
    buddy.className = 'mono';
    buddy.addEventListener('click', () => { toggle.click(); label(); });
    menu.append(buddy);
  }
  const label = () => {
    if (!buddy) return;
    buddy.hidden = toggle.hidden;
    buddy.textContent = toggle.textContent;
    buddy.setAttribute('aria-pressed', toggle.getAttribute('aria-pressed'));
  };
  bar.after(menu);

  let asleep = [];   // the rest of the page, out of reach while the menu is up
  function show(open) {
    if (open === !menu.hidden) return;
    label();
    menu.hidden = !open;
    button.textContent = open ? 'close' : 'menu';
    button.setAttribute('aria-expanded', String(open));
    root.classList.toggle('menu-open', open);
    for (const el of asleep) el.inert = false;
    asleep = open ? [...document.body.children].filter((el) => el !== bar && el !== menu && !el.inert && !el.matches('script, .tint-menu')) : [];
    for (const el of asleep) el.inert = true;
  }
  button.addEventListener('click', () => show(menu.hidden));
  menu.addEventListener('click', (e) => {
    if (!e.target.closest('a')) return;
    show(false);
    // an open buddy panel covers a phone's screen: close it, to see where you went
    if (innerWidth <= 520) document.querySelector('.buddy-dock:not(.is-folded) .bd-fold')?.click();
  });
  bar.querySelector('.bar-name').addEventListener('click', () => show(false));
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !menu.hidden) { show(false); button.focus(); }
  });
  small.addEventListener('change', () => show(false));
  // coming back with the browser's back button shouldn't find it still open
  addEventListener('pageshow', () => show(false));
}
