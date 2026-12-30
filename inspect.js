// "Inspect this page": point at any element to see how it is set.
// Values are read live from the browser, so they always match styles.css.
(function () {
  const start = document.querySelector('.inspect-btn');
  if (!start) return;
  start.hidden = false;

  const make = (cls, html = '') => {
    const el = document.createElement('div');
    el.className = cls;
    el.innerHTML = html;
    return el;
  };
  const grid = make('i-grid', '<div class="wrap">' + '<span></span>'.repeat(12) + '</div>');
  const box = make('i-box');
  const tip = make('i-tip');
  const bar = make('i-bar', '<span>Point at or tap anything.</span><button type="button">Stop inspecting</button>');
  const parts = [grid, box, tip, bar];
  let on = false;
  let current = null;

  const rgb = (value) => (value.match(/[\d.]+/g) || []).map(Number);
  const hex = (c) => '#' + c.slice(0, 3).map((n) => Math.round(n).toString(16).padStart(2, '0')).join('');
  const luminance = (c) => {
    const [r, g, b] = c.slice(0, 3).map((n) => {
      n /= 255;
      return n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a, b) => {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  };
  const backgroundOf = (el) => {
    for (; el; el = el.parentElement) {
      const c = rgb(getComputedStyle(el).backgroundColor);
      if (c.length === 3 || c[3] > 0) return c;
    }
    return [255, 255, 255];
  };

  function describe(el) {
    const s = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    const lines = [Math.round(r.width) + ' × ' + Math.round(r.height) + ' px'];
    const hasText = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    if (hasText) {
      const color = rgb(s.color);
      const back = backgroundOf(el);
      lines.push(s.fontFamily.split(',')[0].replace(/"/g, '') + ' ' + s.fontWeight + ', ' +
        Math.round(parseFloat(s.fontSize)) + ' px on ' + Math.round(parseFloat(s.lineHeight)) + ' px');
      lines.push(hex(color) + ' on ' + hex(back) + ', contrast ' + contrast(color, back).toFixed(1) + ' to 1');
    } else if (s.display === 'grid') {
      lines.push('Grid, ' + s.gridTemplateColumns.split(' ').length + ' columns');
    }
    return [el.tagName.toLowerCase(), lines];
  }

  function show(el) {
    if (!el || bar.contains(el) || el === document.documentElement || el === document.body) return;
    current = el;
    const r = el.getBoundingClientRect();
    Object.assign(box.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
    const [tag, lines] = describe(el);
    tip.replaceChildren(Object.assign(document.createElement('b'), { textContent: tag }));
    lines.forEach((t) => tip.append(Object.assign(document.createElement('div'), { textContent: t })));
    const h = tip.offsetHeight;
    const below = r.bottom + 10;
    const top = below + h < innerHeight - 80 ? below : Math.max(12, r.top - h - 10);
    tip.style.top = top + 'px';
    tip.style.left = Math.max(12, Math.min(r.left, innerWidth - tip.offsetWidth - 12)) + 'px';
  }

  const onMove = (e) => show(e.target);
  const onClick = (e) => {
    if (bar.contains(e.target)) return;
    e.preventDefault();
    show(e.target);
  };
  const onKey = (e) => { if (e.key === 'Escape') stop(); };
  const onShift = () => show(current);

  function toggle(add) {
    const m = add ? 'addEventListener' : 'removeEventListener';
    document[m]('mouseover', onMove);
    document[m]('focusin', onMove);
    document[m]('click', onClick, true);
    document[m]('keydown', onKey);
    window[m]('scroll', onShift, { passive: true });
    window[m]('resize', onShift);
    document.body.classList.toggle('inspecting', add);
  }

  function stop() {
    if (!on) return;
    on = false;
    toggle(false);
    parts.forEach((p) => p.remove());
    start.focus();
  }

  start.addEventListener('click', () => {
    if (on) return;
    on = true;
    document.body.append(...parts);
    bar.querySelector('button').onclick = stop;
    bar.querySelector('button').focus();
    toggle(true);
    show(document.querySelector('h1'));
  });
})();
