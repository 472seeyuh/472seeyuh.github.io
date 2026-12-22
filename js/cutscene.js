// A short scene for the one buddy that isn't like the others. The page goes
// dark and quiet, shapes of other buddies come and go where it will stand,
// slower and slower, until what's left is a dark figure with no face. The
// question mark is typed onto it, the line under it changes, and it walks
// off to its place at the bottom of the page. About 9 seconds; a click or a
// key skips to the end. With "reduce motion" it's one still picture.

import { paintPet, petPixels } from './pets.js';
import { cssColor } from './colors.js';

const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const SHAPES = 9;                    // how many other buddies come and go
const LINES = ['it could be anyone', "it's you"];

// pet: who it is; others: whose shapes come first; reveal: called once the
// page behind can change; spot: where the buddy ended up, as {x, y, size}
// (or null); done: called when the page is back
export function cutscene({ pet, others, reveal, spot, done }) {
  const el = document.createElement('div');
  el.className = 'cutscene';
  el.tabIndex = -1;
  el.innerHTML = '<div class="cs-bg"></div><canvas class="cs-figure" aria-hidden="true"></canvas><p class="cs-line mono" aria-hidden="true"><span></span></p>';
  const cv = el.querySelector('canvas'), line = el.querySelector('span');
  const back = document.activeElement;
  document.body.append(el);
  el.focus({ preventScroll: true });

  // whole screen pixels per sprite pixel, so it stays crisp
  const { size } = petPixels(pet);
  const zoom = Math.max(3, Math.min(8, Math.floor(Math.min(innerWidth * 0.6, innerHeight * 0.42) / size)));
  const at = { x: Math.round((innerWidth - size * zoom) / 2), y: Math.round(innerHeight * 0.44 - (size * zoom) / 2) };
  cv.width = cv.height = size;
  cv.style.width = cv.style.height = `${size * zoom}px`;
  cv.style.transform = `translate(${at.x}px, ${at.y}px)`;
  el.querySelector('.cs-line').style.top = `${at.y + size * zoom + 28}px`;
  const g = cv.getContext('2d');
  const tmp = document.createElement('canvas');
  const draw = (p, shade) => {
    paintPet(tmp, p, shade);
    g.clearRect(0, 0, size, size);
    g.drawImage(tmp, Math.floor((size - tmp.width) / 2), size - tmp.height);   // feet on the same line
  };
  // the figure with only the first n rows of its question mark
  const figure = (n) => draw({ ...pet, id: `${pet.id}-${n}`, shapes: pet.shapes.filter((s) => s.mark === undefined || s.mark < n) });

  // waits end at once when skipped, so the rest runs straight through
  let skipped = false;
  const waiting = new Set();
  const wait = (ms) => new Promise((ok) => {
    if (skipped) { ok(); return; }
    const end = () => { clearTimeout(t); waiting.delete(end); ok(); };
    const t = setTimeout(end, ms);
    waiting.add(end);
  });
  const skip = () => { skipped = true; [...waiting].forEach((end) => end()); };
  const onKey = (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || e.key === 'Shift') return;
    e.preventDefault();
    e.stopPropagation();
    if (!e.repeat) skip();
  };
  el.addEventListener('click', skip);
  addEventListener('keydown', onKey, true);
  const pause = (ms) => new Promise((ok) => setTimeout(ok, ms));   // these can't be skipped
  const type = async (text) => {
    for (let i = 1; i <= text.length; i++) { line.textContent = text.slice(0, i); await wait(55); }
  };
  const erase = async () => {
    while (line.textContent) { line.textContent = line.textContent.slice(0, -1); await wait(22); }
  };

  async function play() {
    await pause(30);   // so the fade has somewhere to start from
    el.classList.add('is-on');
    if (reduced.matches) {
      figure(Infinity);
      line.textContent = LINES[1];
      await wait(3200);
      return;
    }
    await wait(800);
    const shade = cssColor('--line-strong').rgba;
    const pool = [...others].sort(() => Math.random() - 0.5).slice(0, SHAPES);
    const typed = wait(500).then(() => type(LINES[0]));
    for (const [i, p] of pool.entries()) {
      if (skipped) break;
      draw(p, shade);
      await wait(200 + 260 * (i / SHAPES) ** 2);
    }
    figure(0);
    await typed;
    await wait(900);
    for (let n = 1; n <= 7 && !skipped; n++) { figure(n); await wait(75); }
    figure(Infinity);
    await wait(350);
    await erase();
    await wait(250);
    await type(LINES[1]);
    await wait(1500);
  }

  async function leave() {
    removeEventListener('keydown', onKey, true);
    figure(Infinity);
    reveal();
    await pause(60);   // let the buddy find its place first
    const to = spot();
    el.classList.add('is-leaving');
    if (to && !reduced.matches) cv.style.transform = `translate(${to.x}px, ${to.y}px) scale(${to.size / (size * zoom)})`;
    else el.classList.add('is-fading');
    await pause(900);
    el.remove();
    if (back && back.isConnected && !back.disabled) back.focus({ preventScroll: true });
    done();
  }
  play().catch((err) => console.error('[cutscene]', err)).then(leave);
}
