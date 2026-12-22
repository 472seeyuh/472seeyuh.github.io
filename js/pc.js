// The PC page. The parts are plain HTML in pc.html; this starts the ring of
// photos and what every page shares: the theme, the sky, the menus and the buddies.
import { initTheme } from './theme.js';
import { initSky } from './sky.js';
import { initMenu } from './menu.js';
import { initBuddy } from './buddy.js';
import { initTint } from './tint.js';
import { initRing } from './ring.js';

const $ = (s) => document.querySelector(s);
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

// if it can't start (no WebGL, say), the photos stay a plain row you can scroll
safely('ring', () => initRing($('.pc-ring')));
