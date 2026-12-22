// The shape picker: the shape's name beside the particles is a button, and it
// opens a short checklist of which shapes come up. particles.js keeps the list
// and saves it; this only draws it.

export function initPicker({ button, panel, particles }) {
  panel.innerHTML = `
    <p class="sm-head"><span class="sm-count"></span>
      <button class="sm-all" type="button">all</button>
      <button class="sm-only" type="button" title="keep only the shape on screen">only this</button></p>
    <ul class="sm-list"></ul>`;
  const list = panel.querySelector('.sm-list'), count = panel.querySelector('.sm-count');
  const all = panel.querySelector('.sm-all'), only = panel.querySelector('.sm-only');
  let rows = new Map(), key = '';

  const ticked = () => [...rows].filter(([, r]) => r.box.checked).map(([id]) => id);

  function rebuild(shapes) {
    rows = new Map();
    list.replaceChildren(...shapes.map((s) => {
      const li = document.createElement('li'), label = document.createElement('label');
      const box = document.createElement('input'), name = document.createElement('span');
      box.type = 'checkbox';
      name.textContent = s.name;   // textContent: a statue carries a name the visitor typed in
      name.title = s.name;
      box.addEventListener('change', () => particles.pickShapes(ticked()));
      label.append(box, name);
      li.append(label);
      rows.set(s.id, { li, box });
      return li;
    }));
  }

  function render() {
    const shapes = particles.shapes(), on = shapes.filter((s) => s.on).length;
    // rows are only remade when the shapes themselves change, so focus stays put
    const now = JSON.stringify(shapes.map((s) => [s.id, s.name]));
    if (now !== key) { key = now; rebuild(shapes); }
    for (const s of shapes) {
      const { li, box } = rows.get(s.id);
      box.checked = s.on;
      box.disabled = s.on && on === 1;   // something has to be on screen
      li.title = box.disabled ? 'at least one shape stays on' : '';
      li.classList.toggle('is-up', s.up);
    }
    count.textContent = `${on} of ${shapes.length} on`;
    all.disabled = on === shapes.length;
    only.disabled = on === 1;
  }

  function show(open) {
    panel.hidden = !open;
    button.setAttribute('aria-expanded', String(open));
  }
  button.addEventListener('click', () => show(panel.hidden));
  all.addEventListener('click', () => particles.pickShapes([...rows.keys()]));
  only.addEventListener('click', () => particles.pickShapes(particles.shapes().filter((s) => s.up).map((s) => s.id)));
  for (const el of [button, panel]) {
    el.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !panel.hidden) { show(false); button.focus(); } });
  }
  particles.onShapes(render);
  render();
}
