// The map: named areas drawn from the server's own coordinates. The server's x runs south and its y runs east,
// so the map is drawn with y across and x down, which puts north at the top.
const SPACE = 'http://www.w3.org/2000/svg';
export const MARKS = {
  giver: ['Quest givers', '#ffffff'], reward: ['Rewards', '#ffd84d'], item: ['Quest items', '#ff9d3c'], repeat: ['Repeatable quests', '#ffb7d5'],
  key: ['Keys', '#ffe98a'], door: ['Locked doors', '#c08a5a'], wall: ['Fake walls', '#b9b9c9'], pole: ['Poles', '#69d2ff'],
  rebirth: ['Rebirth poles', '#3a8dff'], seyan: ["Seyan'du doors", '#ff5a5a'], potion: ['Potions', '#8cf07a'], trap: ['Traps', '#ff3fb4'],
  guide: ['Guide marks', '#d7a6ff'], route: ['Routes', '#d7a6ff'],
};
const HOME = [200, 200, 780, 780];

function node(name, attributes, parent) {
  const element = document.createElementNS(SPACE, name);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
  parent?.append(element);
  return element;
}

export function drawAtlas(holder, model, { still = false, focus = null, hidden = new Set(), onPick } = {}) {
  holder.classList.add('atlas');
  holder.classList.toggle('still', still);
  const svg = node('svg', { role: 'img', 'aria-label': 'Map of the named areas', preserveAspectRatio: 'xMidYMid slice' }, holder);
  const boxes = node('g', {}, svg), routes = node('g', {}, svg), notes = node('g', {}, svg), marks = node('g', {}, svg), labels = node('g', {}, svg);
  const sorted = [...model.areas].sort((a, b) => b.size - a.size);
  const shapes = new Map();
  for (const area of sorted) {
    shapes.set(area, area.boxes.map(([x1, y1, x2, y2]) => {
      const box = node('rect', { x: y1, y: x1, width: y2 - y1 + 1, height: x2 - x1 + 1, class: `box ${area.kind}` }, boxes);
      box.dataset.area = area.slug;
      node('title', {}, box).textContent = area.name;
      return box;
    }));
  }
  const dots = model.waypoints.map(point => {
    const dot = node('circle', { cx: point.y, cy: point.x, class: 'way' }, marks);
    node('title', {}, dot).textContent = `Waypoint: ${point.name}`;
    return dot;
  });

  const pins = [];
  if (!still) {
    for (const path of model.paths) {
      const line = node('path', { d: path.lines.map(([x1, y1, x2, y2]) => `M${y1 + .5} ${x1 + .5}L${y2 + .5} ${x2 + .5}`).join(''), class: 'route' }, routes);
      node('title', {}, line).textContent = `Route: ${path.label || path.area?.name || ''}`;
    }
    for (const mark of [...model.marks, ...model.givers]) {
      const pin = node('rect', { class: 'pin', fill: MARKS[mark.kind][1] }, notes);
      node('title', {}, pin).textContent = `${MARKS[mark.kind][0]}: ${mark.label || mark.area?.name || ''}`;
      pins.push([pin, mark]);
    }
  }

  const middle = area => {
    const [x1, y1, x2, y2] = area.boxes.reduce((big, box) =>
      (box[2] - box[0]) * (box[3] - box[1]) > (big[2] - big[0]) * (big[3] - big[1]) ? box : big);
    return { x: (y1 + y2) / 2, y: (x1 + x2) / 2, width: y2 - y1 };
  };
  let view = [...HOME];
  function paint() {
    svg.setAttribute('viewBox', view.join(' '));
    const scale = Math.max(svg.clientWidth / view[2], svg.clientHeight / view[3]) || 1;
    const size = 14 / scale;
    dots.forEach(dot => dot.setAttribute('r', 5 / scale));
    const close = scale > 1.1;
    routes.style.display = close && !hidden.has('route') ? '' : 'none';
    notes.style.display = close ? '' : 'none';
    if (close) for (const [pin, mark] of pins) {
      const side = Math.max(.9, 9 / scale);
      pin.style.display = hidden.has(mark.kind) ? 'none' : '';
      for (const [key, value] of Object.entries({ x: mark.y + .5 - side / 2, y: mark.x + .5 - side / 2, width: side, height: side })) pin.setAttribute(key, value);
    }
    labels.replaceChildren();
    const taken = [];
    for (const area of [...(focus ? [focus] : []), ...sorted]) {
      const at = middle(area), width = area.name.length * size * 0.5;
      if (area !== focus && at.width * 1.25 < width) continue;
      const place = [at.x - width / 2, at.y - size / 2, at.x + width / 2, at.y + size / 2];
      if (taken.some(other => place[0] < other[2] && place[2] > other[0] && place[1] < other[3] && place[3] > other[1])) continue;
      taken.push(place);
      node('text', { x: at.x, y: at.y + size * 0.35, 'font-size': size, 'stroke-width': size / 4 }, labels).textContent = area.name;
    }
  }
  function zoom(factor, x = view[0] + view[2] / 2, y = view[1] + view[3] / 2) {
    const width = Math.min(2048, Math.max(50, view[2] * factor)), ratio = width / view[2];
    view = [x - (x - view[0]) * ratio, y - (y - view[1]) * ratio, width, view[3] * ratio];
    paint();
  }
  function show(area) {
    shapes.get(focus)?.forEach(box => box.classList.remove('on'));
    focus = area;
    shapes.get(area)?.forEach(box => box.classList.add('on'));
    if (area) {
      const at = middle(area), span = Math.max(110, Math.min(700, at.width * 3, 1400));
      view = [at.x - span / 2, at.y - span / 2, span, span];
    }
    paint();
  }
  const toMap = event => new DOMPoint(event.clientX, event.clientY).matrixTransform(svg.getScreenCTM().inverse());
  svg.addEventListener('click', event => {
    const slug = event.target.dataset?.area;
    if (slug && !moved) onPick?.(slug);
  });
  let moved = false;
  if (!still) {
    const fingers = new Map();
    let apart = 0;
    svg.addEventListener('pointerdown', event => { fingers.set(event.pointerId, event); moved = false; apart = 0; });
    svg.addEventListener('pointermove', event => {
      const last = fingers.get(event.pointerId);
      if (!last) return;
      if (fingers.size === 2) {
        fingers.set(event.pointerId, event);
        const [one, two] = [...fingers.values()];
        const gap = Math.hypot(one.clientX - two.clientX, one.clientY - two.clientY);
        const at = toMap({ clientX: (one.clientX + two.clientX) / 2, clientY: (one.clientY + two.clientY) / 2 });
        if (apart) zoom(apart / gap, at.x, at.y);
        apart = gap; moved = true;
        return;
      }
      if (!moved && Math.hypot(event.clientX - last.clientX, event.clientY - last.clientY) < 5) return;
      moved = true;
      const from = toMap(last), to = toMap(event);
      view[0] += from.x - to.x; view[1] += from.y - to.y;
      fingers.set(event.pointerId, event);
      paint();
    });
    const release = event => { fingers.delete(event.pointerId); apart = 0; };
    addEventListener('pointerup', release);
    addEventListener('pointercancel', release);
    svg.addEventListener('wheel', event => {
      event.preventDefault();
      const at = toMap(event);
      zoom(event.deltaY > 0 ? 1.2 : 1 / 1.2, at.x, at.y);
    }, { passive: false });
    const bar = document.createElement('div');
    bar.className = 'zoom';
    for (const [text, label, act] of [['+', 'Zoom in', () => zoom(0.7)], ['−', 'Zoom out', () => zoom(1.4)],
      ['⌂', 'Show the mainland', () => { view = [...HOME]; paint(); }]]) {
      const button = document.createElement('button');
      button.type = 'button'; button.textContent = text; button.ariaLabel = label;
      button.addEventListener('click', act);
      bar.append(button);
    }
    holder.append(bar);
  }
  const resize = new ResizeObserver(paint);
  resize.observe(svg);
  show(focus);
  return { show, repaint: paint };
}
