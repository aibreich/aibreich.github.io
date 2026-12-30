// Lines arc across the screen and bend into place.
// Homepage: they become the name, once per visit. Project pages: one line becomes the rule under the title.
// Skipped for anyone who prefers reduced motion. Any click, key, scroll or touch ends it early.
(function () {
  const root = document.documentElement;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !Element.prototype.animate) return;

  let seen = false;
  try {
    seen = sessionStorage.getItem('intro-seen') === '1';
  } catch (e) { /* storage blocked: play it */ }
  const deepLink = location.hash.length > 1;
  const onHome = root.dataset.page === 'home';
  if (onHome && !seen && !deepLink) root.classList.add('intro-on');

  // Extend a stroke backwards with a large arc that meets its first point at the same angle.
  function runway(path, radius, degrees, side) {
    const length = path.getTotalLength();
    const p = path.getPointAtLength(0);
    const q = path.getPointAtLength(Math.min(1, length));
    const heading = Math.atan2(q.y - p.y, q.x - p.x);
    const toCenter = heading + side * Math.PI / 2;
    const cx = p.x + radius * Math.cos(toCenter);
    const cy = p.y + radius * Math.sin(toCenter);
    const from = toCenter + Math.PI - side * degrees * Math.PI / 180;
    const x = cx + radius * Math.cos(from);
    const y = cy + radius * Math.sin(from);
    const arc = `M${x} ${y}A${radius} ${radius} 0 ${degrees > 180 ? 1 : 0} ${side > 0 ? 1 : 0} ${p.x} ${p.y}`;
    return { d: arc + path.getAttribute('d').replace(/^M\s*[-\d.]+[ ,]?[-\d.]+/, ''), length };
  }

  // Send a dash along the runway so that it stops exactly on the stroke.
  function fly(path, options) {
    const original = path.getAttribute('d');
    const { d, length } = runway(path, options.radius, options.degrees, options.side);
    path.setAttribute('d', d);
    const total = path.getTotalLength();
    const tail = Math.max(length, options.tail);
    const gap = total + tail;
    const animation = path.animate([
      { strokeDasharray: `${tail} ${gap}`, strokeDashoffset: tail + 20 },
      { strokeDasharray: `${length} ${gap}`, strokeDashoffset: length - total }
    ], { duration: options.duration, delay: options.delay, easing: 'cubic-bezier(.25,.3,.2,1)', fill: 'both' });
    const settle = () => { path.setAttribute('d', original); animation.cancel(); };
    animation.onfinish = settle;
    return { settle };
  }

  // The name. Seven lines, one per color, sweep in as two ribbons: four from the upper left, passing
  // over the name, and three from the lower right, passing under it. Each stroke of the name rides its
  // ribbon, loops once near its letter and swoops in. Both sets loop, land and write in step.
  // Strokes of the same color share a lane and move together, so a line appears to split.
  const RIBBON_MS = 1150; // time for the ribbon to cross to the last letter
  const WRITE_MS = 800;   // time to write the letters, all at once
  const THIN = 7;         // line weight on the ribbon, in drawing units
  const THICK = 17;       // line weight of the finished letters

  // The same stroke drawn from its other end. Handles the M, H, V and A commands the letters use.
  function reversed(d) {
    let x = 0;
    let y = 0;
    const steps = [];
    for (const [, command, args] of d.matchAll(/([MHVA])([^MHVA]*)/g)) {
      const n = args.trim().split(/[\s,]+/).map(Number);
      const from = [x, y];
      if (command === 'H') x = n[0];
      else if (command === 'V') y = n[0];
      else [x, y] = n.slice(-2);
      if (command !== 'M') steps.push({ from, arc: command === 'A' && n });
    }
    return `M${x} ${y}` + steps.reverse().map(({ from, arc }) => (arc
      ? `A${arc[0]} ${arc[1]} 0 ${arc[3]} ${1 - arc[4]} ${from[0]} ${from[1]}`
      : `L${from[0]} ${from[1]}`)).join('');
  }

  function planStrokes(mark) {
    const W = root.clientWidth;
    const H = innerHeight;
    const { top, bottom } = mark.getBoundingClientRect();
    const radius = Math.max(W * 1.35, H * 0.7);
    const cx = W * 0.56;
    const cy = Math.max(top - H * 0.21, 24) + radius;
    const smallest = Math.min(60, Math.max(24, W * 0.042)); // loop radius
    const strokes = [];
    const colorOf = (el) => el.style.getPropertyValue('--c');
    const colors = [...new Set([...mark.querySelectorAll('path, circle')].map(colorOf))];

    mark.querySelectorAll('svg').forEach((svg) => {
      const box = svg.getBoundingClientRect();
      const view = svg.viewBox.baseVal;
      const unit = box.width / view.width;
      const X = (px) => ((px - box.left) / unit + view.x).toFixed(1);
      const Y = (px) => ((px - box.top) / unit + view.y).toFixed(1);

      svg.querySelectorAll('path').forEach((path) => {
        const original = path.getAttribute('d');
        const letter = path.getTotalLength();
        // Each color is one line. These three from below carry exactly half of the strokes.
        const lane = colors.indexOf(colorOf(path));
        const below = lane === 0 || lane === 2 || lane === 4;

        // Lines from below rise into their letters, so start those strokes at the lower end.
        const first = path.getPointAtLength(0);
        const last = path.getPointAtLength(letter);
        const level = Math.abs(first.y - last.y) < 1;
        const flip = below && (level ? first.x < last.x - 1 : first.y < last.y);
        const written = flip ? reversed(original) : original;
        path.setAttribute('d', written);

        // The lower ribbon is the upper one turned half way round the middle of the name,
        // so plan it the same way and turn the points back at the end.
        const turn = (q) => (below ? { x: W - q.x, y: top + bottom - q.y } : q);
        const facing = below ? -1 : 1;
        const a = path.getPointAtLength(0);
        const b = path.getPointAtLength(1);
        const end = turn({ x: box.left + (a.x - view.x) * unit, y: box.top + (a.y - view.y) * unit });
        const r = radius - (lane >> 1) * 34 * unit;

        // Along the ribbon, from off the left edge to the point where this stroke leaves.
        const from = Math.asin(Math.max(-0.98, (-40 - cx) / r));
        const leaveX = Math.max(W * 0.02, end.x - W * 0.17);
        const to = Math.max(from + 0.05, Math.asin(Math.min(0.9, (leaveX - cx) / r)));
        const point = (t) => ({ x: cx + r * Math.sin(t), y: cy - r * Math.cos(t) });
        const p0 = point(from);
        const p1 = point(to);

        // A curve that leaves along the ribbon and arrives in the direction the letter is written.
        const reach = Math.max(70, Math.hypot(end.x - p1.x, end.y - p1.y) * 0.62);
        const c1 = { x: p1.x + Math.cos(to) * reach, y: p1.y + Math.sin(to) * reach };
        const c2 = { x: end.x - facing * (b.x - a.x) * reach, y: end.y - facing * (b.y - a.y) * reach };
        const [q0, q1, q2, q3] = [p0, p1, c1, c2].map(turn);
        const swoop = `C${X(q2.x)} ${Y(q2.y)} ${X(q3.x)} ${Y(q3.y)} ${a.x} ${a.y}`;
        path.setAttribute('d', `M${X(q1.x)} ${Y(q1.y)}${swoop}`);

        // The whole route, with one full circle on the side of the ribbon that faces the name.
        const route = (loop) => {
          const across = turn({ x: p1.x - Math.sin(to) * loop * 2, y: p1.y + Math.cos(to) * loop * 2 });
          const R = (r / unit).toFixed(1);
          const L = (loop / unit).toFixed(1);
          return `M${X(q0.x)} ${Y(q0.y)}A${R} ${R} 0 0 1 ${X(q1.x)} ${Y(q1.y)}` +
            `A${L} ${L} 0 0 1 ${X(across.x)} ${Y(across.y)}A${L} ${L} 0 0 1 ${X(q1.x)} ${Y(q1.y)}` +
            swoop + written.replace(/^M\s*[-\d.]+[ ,]?[-\d.]+/, '');
        };
        strokes.push({ path, original, letter, unit, route, along: r * (to - from),
          swoop: path.getTotalLength(), trail: W * 0.5 / unit });
      });
    });

    // Every line starts its loop, reaches its letter and finishes writing at the same moments.
    // On the ribbon and loop all lines move at one speed, then slow down evenly. A line with a
    // shorter swoop gets a slightly bigger loop to use up the difference.
    const speed = Math.max(...strokes.map((s) => s.along)) / RIBBON_MS; // px per ms
    strokes.forEach((s) => {
      s.fast = speed / s.unit;              // drawing units per ms
      s.slow = 2 * s.letter / WRITE_MS;     // speed on reaching the letter
      s.swoopMs = 2 * s.swoop / (s.fast + s.slow);
    });
    const longest = Math.max(...strokes.map((s) => s.swoopMs));
    strokes.forEach((s) => {
      const loop = smallest + (longest - s.swoopMs) * speed / (2 * Math.PI);
      s.path.setAttribute('d', s.route(loop));
      s.total = s.path.getTotalLength();
      s.ribbon = s.total - s.letter - s.swoop;
    });
    const writeAt = Math.max(...strokes.map((s) => s.ribbon / s.fast + s.swoopMs));
    strokes.forEach((s) => {
      s.leaves = writeAt - s.swoopMs;
      s.lands = writeAt + WRITE_MS;
    });
    return { strokes, writeAt, scale: Math.min(1, 2600 / (writeAt + WRITE_MS)) };
  }

  function playName() {
    const mark = document.querySelector('.wordmark');
    if (!mark) return;
    const { strokes, writeAt, scale } = planStrokes(mark);
    mark.classList.add('drawing');

    let started = 0;
    let done = false;

    const draw = (now) => {
      if (done) return;
      started = started || now;
      const t = (now - started) / scale;
      let flying = false;
      strokes.forEach((s) => {
        if (s.landed) return;
        let head;
        if (t < s.leaves) {
          head = Math.max(0, s.ribbon - s.fast * (s.leaves - t));
        } else if (t < writeAt) {
          const u = t - s.leaves;
          head = s.ribbon + s.fast * u + (s.slow - s.fast) * u * u / (2 * s.swoopMs);
        } else {
          const left = 1 - Math.min(1, (t - writeAt) / WRITE_MS);
          head = s.total - s.letter * left * left;
        }
        const p = Math.min(1, Math.max(0, (t - s.leaves) / (s.lands - s.leaves)));
        const settle = p * p * (3 - 2 * p);
        const dash = s.trail + (s.letter - s.trail) * settle;
        const tail = Math.max(0, head - dash);
        s.path.style.strokeDasharray = `0 ${tail} ${Math.max(0.01, head - tail)} ${s.total}`;
        s.path.style.strokeWidth = THIN + (THICK - THIN) * settle;
        if (p === 1) {
          land(s);
        } else {
          flying = true;
        }
      });
      if (flying) requestAnimationFrame(draw);
      else finish();
    };

    // Back to the plain letter; the stylesheet fades it to white and drops in its dot.
    const land = (s) => {
      if (s.landed) return;
      s.landed = true;
      s.path.setAttribute('d', s.original);
      s.path.removeAttribute('style');
      s.path.style.setProperty('--c', s.color);
      s.path.classList.add('landed');
    };
    strokes.forEach((s) => { s.color = s.path.style.getPropertyValue('--c'); });

    const events = ['pointerdown', 'keydown', 'wheel', 'touchmove'];
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      events.forEach((name) => removeEventListener(name, finish));
      strokes.forEach(land);
      root.classList.remove('intro-on');
      setTimeout(() => {
        mark.classList.remove('drawing');
        strokes.forEach((s) => s.path.classList.remove('landed'));
      }, 700);
    };
    const timer = setTimeout(finish, 3500); // in case the tab is in the background
    events.forEach((name) => addEventListener(name, finish, { passive: true }));
    requestAnimationFrame(draw);
    try { sessionStorage.setItem('intro-seen', '1'); } catch (e) { /* fine */ }
  }

  // Painting the name: a quick sweep can jump over letters between two mouse events,
  // so color every stroke on the line between them. The stylesheet fades them back.
  const BRUSH = 16; // px above and below the pointer
  function paintName(words) {
    let last = null;
    let fading = 0;
    words.addEventListener('pointerleave', () => { last = null; });
    words.addEventListener('pointermove', (event) => {
      if (event.pointerType !== 'mouse') return;
      const { clientX: x, clientY: y } = event;
      const from = last || { x, y };
      last = { x, y };
      const steps = Math.ceil(Math.hypot(x - from.x, y - from.y) / 4);
      const hit = new Set();
      for (let i = 1; i <= steps; i++) {
        const px = from.x + (x - from.x) * i / steps;
        const py = from.y + (y - from.y) * i / steps;
        // The brush is a little taller than the pointer, and reaches strokes under other strokes.
        for (const dy of [-BRUSH, 0, BRUSH]) {
          document.elementsFromPoint(px, py + dy).forEach((el) => { if (el.matches('.words path')) hit.add(el); });
        }
      }
      if (!hit.size) return;
      // Soften the color edges until the last letter has faded (8s hold, 1.5s fade).
      words.classList.add('painted');
      clearTimeout(fading);
      fading = setTimeout(function done() {
        if (words.matches(':hover')) fading = setTimeout(done, 10000);
        else words.classList.remove('painted');
      }, 10000);
      hit.forEach((el) => el.classList.add('brushed'));
      hit.forEach((el) => getComputedStyle(el).stroke); // apply the color before the fade starts
      hit.forEach((el) => el.classList.remove('brushed'));
    });
  }

  addEventListener('DOMContentLoaded', () => {
    const words = document.querySelector('.words');
    if (words) paintName(words);

    if (root.classList.contains('intro-on')) {
      // Give the typeface a moment to load so nothing shifts mid-animation.
      Promise.race([document.fonts.ready, new Promise((ok) => setTimeout(ok, 400))]).then(playName);
    }

    const replay = document.querySelector('.replay');
    if (replay) {
      replay.hidden = false;
      replay.addEventListener('click', () => {
        if (document.querySelector('.wordmark.drawing')) return;
        scrollTo({ top: 0, behavior: 'instant' });
        root.classList.add('intro-on');
        playName();
      });
    }

    const line = document.querySelector('.case-line');
    if (line) {
      const width = root.clientWidth - line.getBoundingClientRect().left; // runs off the right edge
      const path = line.querySelector('path');
      path.setAttribute('d', `M0 2H${width}`);
      fly(path, { radius: Math.max(260, width * 0.45), degrees: 100, side: -1, tail: width * 0.5, duration: 1100, delay: 100 });
    }
  });
})();
