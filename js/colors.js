// Theme colors for canvas drawing.
//
// The page's colors live in CSS variables, and with a tint they're
// color-mix() expressions, which a canvas can't always read directly. This
// resolves a variable the way the page sees it and returns plain RGBA.

let probe, ctx;

export function cssColor(name) {
  if (!probe) {
    probe = document.createElement('span');
    probe.hidden = true;
    document.body.append(probe);
    const c = document.createElement('canvas');
    c.width = c.height = 1;
    ctx = c.getContext('2d', { willReadFrequently: true });
  }
  probe.style.color = `var(${name})`;
  ctx.clearRect(0, 0, 1, 1);
  ctx.fillStyle = '#000';
  ctx.fillStyle = getComputedStyle(probe).color;
  ctx.fillRect(0, 0, 1, 1);
  const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
  return { rgba: [r, g, b, a], css: `rgba(${r}, ${g}, ${b}, ${(a / 255).toFixed(3)})` };
}

// Call back whenever the theme or tint changes.
export function onColorChange(cb) {
  new MutationObserver(cb).observe(document.documentElement, {
    attributes: true, attributeFilter: ['data-theme', 'data-tint', 'data-tint-perks', 'style'],
  });
}
