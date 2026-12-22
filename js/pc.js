// The PC page. The parts are plain HTML in pc.html; this starts the ring of
// photos and what every page shares: the theme, the sky and the tint menu.
import { initTheme } from './theme.js';
import { initSky } from './sky.js';
import { initTint } from './tint.js';
import { initRing } from './ring.js';

const $ = (s) => document.querySelector(s);
function safely(name, fn) {
  try { return fn(); } catch (err) { console.error(`[${name}]`, err); return undefined; }
}

$('.year').textContent = new Date().getFullYear();
safely('theme', initTheme);
safely('sky', initSky);
const tintOk = safely('tint', () => { initTint({ button: $('.tint-toggle') }); return true; });
if (!tintOk) $('.tint-toggle').hidden = true;

// no WebGL: the photos stay a plain row you can scroll
const ring = $('.pc-ring');
if (!safely('ring', () => initRing(ring))) ring.classList.add('is-flat');
