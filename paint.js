// Painting the name: moving the mouse over it washes color back into the letters.
// Both words share one gradient that starts out white. The stops near the pointer turn
// to color, so painted letters blend into each other and into the unpainted ones.
document.addEventListener('DOMContentLoaded', () => {
  const COLORS = ['#ffc53d', '#ff8a3d', '#ff6b78', '#ff70c8', '#a99bff', '#86bbe6', '#4fd6b4'];
  const HOLD_MS = 8000; // how long a letter stays in color
  const NAME = 1713;    // both words and the space between them, in drawing units
  const STEP = NAME / 72;
  const BRUSH = 40;     // full color this far on each side of the pointer, in drawing units
  const SOFT = 200;     // then fading out to nothing over this distance
  const NS = 'http://www.w3.org/2000/svg';

  const words = document.querySelector('.words');
  if (!words) return;

  const colorAt = (x) => {
    const place = Math.min(0.9999, Math.max(0, x / NAME)) * (COLORS.length - 1);
    const [a, b] = [0, 1].map((i) => COLORS[Math.floor(place) + i].match(/\w\w/g).map((h) => parseInt(h, 16)));
    return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * (place % 1))).join(' ')})`;
  };

  const parts = [...words.querySelectorAll('svg')].map((svg, n, all) => {
    const width = svg.viewBox.baseVal.width;
    const start = n === all.length - 1 ? NAME - width : 0; // where this word begins in the name
    const gradient = document.createElementNS(NS, 'linearGradient');
    const set = { id: `paint-${n}`, gradientUnits: 'userSpaceOnUse', x1: -start, x2: NAME - start, y1: 0, y2: 0 };
    Object.entries(set).forEach(([key, value]) => gradient.setAttribute(key, value));
    const stops = [];
    for (let x = 0; x <= NAME + 1; x += STEP) {
      const el = document.createElementNS(NS, 'stop');
      el.setAttribute('offset', x / NAME);
      el.style.setProperty('--c', colorAt(x));
      gradient.append(el);
      stops.push({ el, x, amount: 0, timer: 0 });
    }
    svg.prepend(gradient);
    svg.querySelectorAll('path').forEach((path) => path.setAttribute('stroke', `url(#paint-${n})`));
    svg.querySelectorAll('circle').forEach((dot) => { dot.style.fill = colorAt(start + dot.cx.baseVal.value); });
    return { svg, start, width, stops, last: null };
  });

  const setAmount = (stop, amount) => {
    stop.amount = amount;
    stop.el.style.setProperty('--amount', `${Math.round(amount * 100)}%`);
    stop.el.classList.toggle('painted', amount > 0);
  };

  const wash = (part, from, to) => {
    part.stops.forEach((stop) => {
      const away = Math.max(Math.min(from, to) - stop.x, stop.x - Math.max(from, to), 0);
      const near = Math.min(1, 1 - (away - BRUSH) / SOFT);
      if (near <= 0) return;
      setAmount(stop, Math.max(stop.amount, near * near * (3 - 2 * near)));
      clearTimeout(stop.timer);
      stop.timer = setTimeout(function fade() {
        // Keep the color while the pointer rests on it.
        if (part.last !== null && Math.abs(stop.x - part.last) < BRUSH + SOFT) stop.timer = setTimeout(fade, HOLD_MS);
        else setAmount(stop, 0);
      }, HOLD_MS);
    });
  };

  words.addEventListener('pointermove', (event) => {
    if (event.pointerType !== 'mouse' || words.closest('.drawing')) return;
    parts.forEach((part) => {
      const box = part.svg.getBoundingClientRect();
      const inRow = event.clientY >= box.top - 4 && event.clientY <= box.bottom + 4;
      const x = part.start + (event.clientX - box.left) / box.width * part.width;
      // Fill in from the last position, so a quick sweep leaves no gaps.
      if (inRow) wash(part, part.last ?? x, x);
      part.last = inRow ? x : null;
    });
  });
  words.addEventListener('pointerleave', () => parts.forEach((part) => { part.last = null; }));
});
