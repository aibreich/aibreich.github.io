// Lines arc across the screen and bend into place.
// Homepage: they become the name, on every load, refresh and return. Project pages: one line becomes the rule under the title.
// Skipped for anyone who prefers reduced motion. Any click, key, scroll or touch ends it early.
(function () {
  const root = document.documentElement;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !Element.prototype.animate) return;

  // A link to a section (index.html#work) goes straight there. Refreshing or coming back always
  // plays the intro. If the page was scrolled down, it stays where it was: the lines start at the
  // bottom of the screen and run up the page to the name.
  const onHome = root.dataset.page === 'home';
  const visit = performance.getEntriesByType('navigation')[0];
  const returning = !!visit && (visit.type === 'reload' || visit.type === 'back_forward');
  let leftAt = 0; // how far down the page was when the visitor left it
  if (onHome) {
    try { if (returning) leftAt = Number(sessionStorage.getItem('home-scroll')) || 0; } catch (e) { /* start at the top */ }
    addEventListener('pagehide', () => {
      try { sessionStorage.setItem('home-scroll', Math.round(scrollY)); } catch (e) { /* fine */ }
    });
    if (returning || location.hash.length < 2) {
      root.classList.add(...(leftAt > 0 ? ['intro-up', 'covered'] : ['intro-on']));
      if (location.hash) history.replaceState(history.state, '', location.pathname + location.search);
    }
  }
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

  // The same stroke drawn from its other end. The letters are all one M followed by C curves.
  function reversed(d) {
    const n = d.match(/-?[\d.]+/g).map(Number);
    const points = [];
    for (let i = 0; i < n.length; i += 2) points.unshift(`${n[i]} ${n[i + 1]}`);
    return `M${points[0]}C${points.slice(1).join(' ')}`;
  }

  // For a visitor who is `down` pixels down the page, the lines first run up from below the screen:
  // four up the left side and three up the right, then each stroke peels off to its own loop.
  // `end` is where the loop starts and `dir` the direction there, both measured from the top of the page.
  function climb(lane, end, dir, { W, H, down, bottom, gap }) {
    const side = lane === 0 || lane === 2 || lane === 4 ? -1 : 1; // 1: left side
    const place = (away) => (side > 0 ? away : W - away);
    const inset = Math.max(14, W * 0.04) + (lane >> 1) * gap;
    const start = down + H + 60;
    const split = Math.min(bottom + H * 0.45, H);
    const bends = Math.max(1, Math.round((start - split) / (H * 0.8)));
    const step = (start - split) / bends;
    const x = (n) => place(inset + (n % 2 ? W * 0.11 : 0)); // sways in and out on the way
    let d = `M${x(bends)} ${start}`;
    for (let n = bends; n > 0; n--) {
      const y = split + step * n;
      d += `C${x(n)} ${y - step * 0.5} ${x(n - 1)} ${y - step * 0.5} ${x(n - 1)} ${y - step}`;
    }
    const rise = split - end.y;
    const reach = Math.max(W * 0.08, Math.abs(end.x - x(0)) * 0.55);
    return `${d}C${x(0)} ${split - rise * 0.6} ${end.x - dir.x * reach} ${end.y - dir.y * reach} ${end.x} ${end.y}`;
  }

  function planStrokes(mark, down) {
    const W = root.clientWidth;
    const H = innerHeight;
    // Plan everything as seen from the top of the page, where the name ends up.
    const place = (el) => { const b = el.getBoundingClientRect(); return { left: b.left, width: b.width, top: b.top + scrollY, bottom: b.bottom + scrollY }; };
    const { top, bottom } = place(mark);
    const radius = Math.max(W * 1.35, H * 0.7);
    const cx = W * 0.56;
    const cy = Math.max(top - H * 0.21, 24) + radius;
    const smallest = Math.min(60, Math.max(24, W * 0.042)); // loop radius
    const strokes = [];
    const colorOf = (el) => el.style.getPropertyValue('--c');
    const colors = [...new Set([...mark.querySelectorAll('.letters > path, .letters > circle')].map(colorOf))];

    mark.querySelectorAll('svg').forEach((svg) => {
      const box = place(svg);
      const view = svg.viewBox.baseVal;
      const unit = box.width / view.width;
      const X = (px) => ((px - box.left) / unit + view.x).toFixed(1);
      const Y = (px) => ((px - box.top) / unit + view.y).toFixed(1);

      svg.querySelectorAll('.letters > path').forEach((path) => {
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
        const swoopPath = `C${X(q2.x)} ${Y(q2.y)} ${X(q3.x)} ${Y(q3.y)} ${a.x} ${a.y}`;
        path.setAttribute('d', `M${X(q1.x)} ${Y(q1.y)}${swoopPath}`);
        const swoop = path.getTotalLength();

        // How the line gets to its loop: along the ribbon, or up from further down the page.
        let approach = `M${X(q0.x)} ${Y(q0.y)}A${(r / unit).toFixed(1)} ${(r / unit).toFixed(1)} 0 0 1 ${X(q1.x)} ${Y(q1.y)}`;
        let climbs = 0;
        if (down) {
          const dir = { x: facing * Math.cos(to), y: facing * Math.sin(to) };
          let n = 0;
          approach = climb(lane, q1, dir, { W, H, down, bottom, gap: Math.max(9, 34 * unit) })
            .replace(/-?[\d.]+/g, (v) => ((n++ % 2 ? Y : X)(Number(v))));
          path.setAttribute('d', approach);
          climbs = path.getTotalLength();
        }

        // The whole route, with one full circle on the side of the ribbon that faces the name.
        const route = (loop) => {
          const across = turn({ x: p1.x - Math.sin(to) * loop * 2, y: p1.y + Math.cos(to) * loop * 2 });
          const L = (loop / unit).toFixed(1);
          return approach +
            `A${L} ${L} 0 0 1 ${X(across.x)} ${Y(across.y)}A${L} ${L} 0 0 1 ${X(q1.x)} ${Y(q1.y)}` +
            swoopPath + written.replace(/^M\s*[-\d.]+[ ,]?[-\d.]+/, '');
        };
        strokes.push({ path, original, letter, unit, route, pageY: (y) => box.top + (y - view.y) * unit, along: r * (to - from),
          swoop, climbs, trail: Math.max(W * 0.5, down && H * 0.8) / unit });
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
    const flyMs = Math.max(...strokes.map((s) => (s.ribbon - s.climbs) / s.fast + s.swoopMs));
    const scale = Math.min(1, 2600 / (flyMs + WRITE_MS));
    // Climbing takes a little longer from further down, and every line reaches its loop together.
    const climbMs = down && Math.min(Math.min(2400, 1200 + down * 0.4) / scale, ...strokes.map((s) => s.climbs / s.fast));
    const writeAt = flyMs + climbMs;
    strokes.forEach((s) => {
      s.leaves = writeAt - s.swoopMs;
      s.lands = writeAt + WRITE_MS;
    });
    return { strokes, writeAt, scale, climbMs };
  }

  // Slow enough to follow across the screen, then fast up the rest of the page.
  const speedUp = (x) => (x * x * (3 - 2 * x)) ** 2;

  function playName() {
    const mark = document.querySelector('.wordmark');
    if (!mark) return;
    const down = root.classList.contains('intro-up') ? Math.round(scrollY) : 0;
    const { strokes, writeAt, scale, climbMs } = planStrokes(mark, down);
    mark.classList.add('drawing');

    let started = 0;
    let done = false;
    let covered = down > 0;

    const draw = (now) => {
      if (done) return;
      started = started || now;
      const t = (now - started) / scale;
      let flying = false;
      let inView = false;
      strokes.forEach((s) => {
        if (s.landed) return;
        let head;
        if (t < climbMs) {
          head = s.fast * t + (s.climbs - s.fast * climbMs) * speedUp(t / climbMs);
        } else if (t < s.leaves) {
          head = Math.max(0, s.ribbon - s.fast * (s.leaves - t));
        } else if (t < writeAt) {
          const u = t - s.leaves;
          head = s.ribbon + s.fast * u + (s.slow - s.fast) * u * u / (2 * s.swoopMs);
        } else {
          const rest = 1 - Math.min(1, (t - writeAt) / WRITE_MS);
          head = s.total - s.letter * rest * rest;
        }
        const p = Math.min(1, Math.max(0, (t - s.leaves) / (s.lands - s.leaves)));
        const settle = p * p * (3 - 2 * p);
        const dash = s.trail + (s.letter - s.trail) * settle;
        const tail = Math.max(0, head - dash);
        if (covered && !inView) inView = s.pageY(s.path.getPointAtLength(tail).y) > scrollY - 20;
        s.path.style.strokeDasharray = `${Math.max(0.01, head - tail)} ${s.total * 2}`;
        s.path.style.strokeDashoffset = -tail;
        s.path.style.strokeWidth = THIN + (THICK - THIN) * settle;
        if (p === 1) {
          land(s);
        } else {
          flying = true;
        }
      });
      // Once the last line has left the screen, there is nothing more to see from here.
      if (covered && !inView) {
        covered = false;
        root.classList.remove('covered');
      }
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

    // Further down, nothing is hidden or held still, so there is nothing to skip.
    const events = down ? [] : ['pointerdown', 'keydown', 'wheel', 'touchmove', 'scroll'];
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      events.forEach((name) => removeEventListener(name, finish));
      strokes.forEach(land);
      root.classList.remove('intro-on', 'intro-up', 'covered');
      setTimeout(() => {
        mark.classList.remove('drawing');
        strokes.forEach((s) => s.path.classList.remove('landed'));
      }, 700);
    };
    const timer = setTimeout(finish, 3500 + climbMs * scale); // in case the tab is in the background
    events.forEach((name) => addEventListener(name, finish, { passive: true }));
    requestAnimationFrame(draw);
  }

  // Painting the name: the mouse turns every stroke it crosses back to color. After a hold,
  // white follows the route the mouse took, in the same direction, through each letter.
  const HOLD_MS = 8000;
  const BRUSH = 16;            // px above and below the pointer
  const EDGE = 140;            // width of the soft edge of the white, in drawing units
  const SLOWEST = 0.35;        // speed of the white, in drawing units per ms. It keeps the mouse's
  const FASTEST = 1.1;         // pace within these limits, so a quick sweep is still visible.
  const MAX_LAG = 2000;        // how far it may fall behind the mouse, in ms

  function paintName(words) {
    const NS = 'http://www.w3.org/2000/svg';
    const strokes = new Map();
    const painted = new Set();
    let last = null;           // last pointer position
    let clock = 0;             // when the white passes that position, not counting the hold
    let heading = { x: 1, y: 0 };
    let under = new Set();     // strokes under the resting pointer
    let running = false;

    // White on one side, see-through on the other.
    const addFade = (svg, id) => {
      const gradient = document.createElementNS(NS, 'linearGradient');
      gradient.id = id;
      gradient.setAttribute('gradientUnits', 'userSpaceOnUse');
      [1, 0].forEach((opacity, offset) => {
        const stop = document.createElementNS(NS, 'stop');
        stop.setAttribute('offset', offset);
        stop.style.stopColor = 'var(--ink)';
        stop.style.stopOpacity = opacity;
        gradient.append(stop);
      });
      svg.prepend(gradient);
      return gradient;
    };
    const setLine = (gradient, [dx, dy], from, to) => {
      const ends = { x1: from * dx, y1: from * dy, x2: to * dx, y2: to * dy };
      Object.entries(ends).forEach(([key, value]) => gradient.setAttribute(key, value.toFixed(1)));
    };

    // Behind each white stroke sits a copy in the color of the intro line that drew it.
    // Painting makes the white see-through, and the fade brings it back from one side to the other.
    const layers = new Map([...words.querySelectorAll('svg')].map((svg) => {
      const layer = document.createElementNS(NS, 'g');
      layer.setAttribute('class', 'tints');
      svg.querySelector('.letters').prepend(layer);
      return [svg, layer];
    }));
    [...words.querySelectorAll('.letters > path')].forEach((path, n) => {
      const svg = path.ownerSVGElement;
      const tint = path.cloneNode();
      tint.setAttribute('class', 'tint');
      tint.style.stroke = 'var(--c)';
      layers.get(svg).append(tint);
      const fade = addFade(svg, `fade-${n}`);
      strokes.set(path, { path, svg, tint, fade });
    });

    const clear = (s) => {
      s.path.style.stroke = '';
      s.tint.style.visibility = '';
      getComputedStyle(s.path).stroke; // apply it before the stylesheet's own fade is back on
      s.path.style.transition = '';
      painted.delete(s);
    };

    const paint = (s, x, y, at, speed) => {
      const box = s.svg.getBoundingClientRect();
      const view = s.svg.viewBox.baseVal;
      const unit = box.width / view.width;
      const b = s.path.getBBox();
      const { x: dx, y: dy } = heading;
      // Where the stroke starts and ends, measured along the direction of the mouse.
      const corners = [b.x, b.x + b.width].flatMap((cx) => [b.y, b.y + b.height].map((cy) => cx * dx + cy * dy));
      Object.assign(s, { dx, dy, at, speed,
        start: Math.min(...corners) - 9,
        end: Math.max(...corners) + 9,
        crossed: ((x - box.left) / unit + view.x) * dx + ((y - box.top) / unit + view.y) * dy });
      s.path.style.transition = 'none';
      s.path.style.stroke = 'transparent';
      s.tint.style.visibility = 'visible';
      s.wiping = false;
      painted.add(s);
    };

    const frame = (now) => {
      const drawing = words.closest('.drawing');
      painted.forEach((s) => {
        if (drawing) { clear(s); return; }
        if (last && under.has(s)) s.at = Math.max(s.at, now); // keep the color under a resting pointer
        const front = s.crossed + s.speed * (now - s.at - HOLD_MS) + EDGE / 2;
        if (front <= s.start) return;
        if (front - EDGE >= s.end) { clear(s); return; }
        setLine(s.fade, [s.dx, s.dy], front - EDGE, front);
        if (!s.wiping) s.path.style.stroke = `url(#${s.fade.id})`;
        s.wiping = true;
      });
      running = painted.size > 0;
      if (running) requestAnimationFrame(frame);
    };

    words.addEventListener('pointerleave', () => { last = null; });
    words.addEventListener('pointermove', (event) => {
      if (event.pointerType !== 'mouse' || words.closest('.drawing')) return;
      const { clientX: x, clientY: y } = event;
      const now = performance.now();
      const from = last || { x, y };
      const before = last ? clock : now;
      last = { x, y };

      const svg = words.querySelector('svg');
      const unit = svg.getBoundingClientRect().width / svg.viewBox.baseVal.width;
      const moved = Math.hypot(x - from.x, y - from.y);
      const distance = moved / unit;
      clock = Math.min(now + MAX_LAG, Math.max(now, before + distance / FASTEST));
      const speed = Math.min(FASTEST, Math.max(SLOWEST, distance / Math.max(1, clock - before)));
      if (moved) {
        // Smooth out small wobbles, but turn at once when the mouse turns back.
        const step = { x: (x - from.x) / moved, y: (y - from.y) / moved };
        const turn = step.x * heading.x + step.y * heading.y < 0 ? 1 : Math.min(1, distance / 60);
        const mix = { x: heading.x + (step.x - heading.x) * turn, y: heading.y + (step.y - heading.y) * turn };
        const size = Math.hypot(mix.x, mix.y);
        heading = { x: mix.x / size, y: mix.y / size };
      }

      // A quick sweep can jump over letters between two mouse events, so check the line between them.
      const steps = Math.max(1, Math.ceil(moved / 4));
      for (let i = 1; i <= steps; i++) {
        const px = from.x + (x - from.x) * i / steps;
        const py = from.y + (y - from.y) * i / steps;
        under = new Set();
        for (const dy of [-BRUSH, 0, BRUSH]) {
          document.elementsFromPoint(px, py + dy).forEach((el) => { if (strokes.has(el)) under.add(strokes.get(el)); });
        }
        under.forEach((s) => paint(s, px, py, before + (clock - before) * i / steps, speed));
      }
      if (painted.size && !running) {
        running = true;
        requestAnimationFrame(frame);
      }
    });
  }

  addEventListener('DOMContentLoaded', () => {
    const words = document.querySelector('.words');
    if (words) paintName(words);

    if (root.classList.contains('intro-on') || root.classList.contains('intro-up')) {
      // Go back to where the visitor was. The browser does this too, but can be slower than the lines.
      let moved = false;
      ['wheel', 'touchmove', 'keydown', 'pointerdown'].forEach((name) => addEventListener(name, () => { moved = true; }, { once: true, passive: true }));
      const goBack = () => { if (leftAt && !moved) scrollTo({ top: leftAt, behavior: 'instant' }); };
      goBack();
      // Text can still change height while the page loads. Hold the visitor's place when it does.
      if (leftAt) {
        const watch = new ResizeObserver(() => { goBack(); requestAnimationFrame(goBack); });
        watch.observe(document.body);
        setTimeout(() => watch.disconnect(), 4000);
      }
      // Give the typeface a moment to load so nothing shifts mid-animation.
      Promise.race([document.fonts.load('1rem "Schibsted Grotesk"').catch(() => {}), new Promise((ok) => setTimeout(ok, 400))]).then(() => {
        // Two frames, so the page has been laid out with it before the lines are planned.
        requestAnimationFrame(() => requestAnimationFrame(() => {
          goBack();
          playName();
        }));
      });
    }

    const playAgain = () => {
      if (document.querySelector('.wordmark.drawing')) return;
      root.classList.add(...(scrollY > 0 ? ['intro-up', 'covered'] : ['intro-on']));
      playName();
    };
    const replay = document.querySelector('.replay');
    if (replay) {
      replay.hidden = false;
      replay.addEventListener('click', () => {
        scrollTo({ top: 0, behavior: 'instant' });
        requestAnimationFrame(() => requestAnimationFrame(playAgain)); // after its scroll event
      });
    }
    // Back and Forward can bring the page back as it was left, without loading it again.
    if (onHome) addEventListener('pageshow', (event) => { if (event.persisted) playAgain(); });

    const line = document.querySelector('.case-line');
    if (line) {
      const width = root.clientWidth - line.getBoundingClientRect().left; // runs off the right edge
      const path = line.querySelector('path');
      path.setAttribute('d', `M0 2H${width}`);
      fly(path, { radius: Math.max(260, width * 0.45), degrees: 100, side: -1, tail: width * 0.5, duration: 1100, delay: 100 });
    }
  });
})();
