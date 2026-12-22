// A range slider whose value bubble has momentum.
//
// When you press a slider (or move it with the keyboard), a bubble with the
// value pops up over the thumb. The bubble is tied to the thumb by a loose
// spring, so how fast you drag sets how fast it flies: drag slowly and it
// glides along; fling the thumb and the bubble whips after it, leans into
// the motion, stretches with speed, and overshoots before settling.

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const THUMB = matchMedia('(pointer: coarse)').matches ? 20 : 12;  // px, matches the thumb width in style.css

export function slider(input, { value, format, onInput }) {
  if (value != null) input.value = value;
  const knob = input.closest('.knob');
  const bubble = document.createElement('span');
  bubble.className = 'bubble';
  bubble.setAttribute('aria-hidden', 'true');
  knob.append(bubble);

  let bx = null, bv = 0;           // bubble x and velocity
  let scale = 0, sv = 0;           // pop-in scale and its velocity
  let show = false, pressed = false, raf = 0, last = 0, hideTimer = 0;

  const label = () => format(input.value);
  const refresh = () => { bubble.textContent = label(); input.setAttribute('aria-valuetext', label()); };
  const thumbX = () => {
    const min = +input.min, max = +input.max, p = (input.value - min) / (max - min);
    return input.offsetLeft + THUMB / 2 + p * (input.offsetWidth - THUMB);
  };

  function tick(now) {
    const dt = Math.min(0.033, (now - last) / 1000) || 1 / 60;
    last = now;
    const tx = thumbX();
    if (bx === null) bx = tx;

    if (reduced) {
      bx = tx; bv = 0; scale = show ? 1 : 0; sv = 0;
    } else {
      // loose, underdamped spring: the bubble's speed comes from the thumb's
      const k = 240, c = 2 * Math.sqrt(k) * 0.42;
      bv += ((tx - bx) * k - bv * c) * dt;
      bx += bv * dt;
      const ks = 340, cs = 2 * Math.sqrt(ks) * 0.5;
      sv += ((show ? 1 : 0) - scale) * ks * dt - sv * cs * dt;
      scale += sv * dt;
    }

    const s = Math.max(0, scale);
    const lean = Math.max(-38, Math.min(38, -bv * 0.05));
    const stretch = 1 + Math.min(0.45, Math.abs(bv) / 2200);
    bubble.style.transform =
      `translateX(${bx.toFixed(1)}px) translateX(-50%) rotate(${lean.toFixed(2)}deg) scale(${(s * stretch).toFixed(3)}, ${(s / Math.sqrt(stretch)).toFixed(3)})`;
    bubble.style.opacity = Math.min(1, s * 1.6).toFixed(3);

    if (!show && scale < 0.01 && Math.abs(sv) < 0.02 && Math.abs(bv) < 2) {
      raf = 0;
      bubble.style.opacity = '0';
      return;
    }
    raf = requestAnimationFrame(tick);
  }
  const wake = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); } };
  const open = () => { clearTimeout(hideTimer); show = true; refresh(); wake(); };
  const close = (delay) => {
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => { show = false; wake(); }, delay);
  };

  input.addEventListener('pointerdown', () => { pressed = true; open(); });
  window.addEventListener('pointerup', () => { if (pressed) { pressed = false; close(450); } });
  window.addEventListener('pointercancel', () => { if (pressed) { pressed = false; close(0); } });
  input.addEventListener('input', () => {
    onInput(input.value);
    refresh();
    if (!pressed) { open(); close(900); }   // keyboard: show briefly
  });
  input.addEventListener('blur', () => close(0));
  refresh();
}
