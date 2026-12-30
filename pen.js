// Draws the name as if with a scratchy pen: each stroke becomes a few thin, slightly shaky passes.
// The passes are a mask over the plain strokes, so the intro and the painting work as before.
document.addEventListener('DOMContentLoaded', () => {
  const PASSES = 5;      // thin lines per stroke
  const WIDTH = 4.2;     // of each line, in drawing units
  const SPREAD = 6.6;    // how far the outer lines sit from the middle
  const SHAKE = 1.8;
  const ENDS = 5;        // how unevenly the lines start and stop
  const SKIPS = 0.016;   // chance per step that the pen lifts for a moment
  const SHORTEST = 6;    // steps between lifts, so no loose specks are left behind
  const STEP = 5;
  const NS = 'http://www.w3.org/2000/svg';

  const mark = document.querySelector('.wordmark');
  if (!mark) return;

  // Always the same "random" numbers, so the name looks the same on every visit.
  let seed = 7;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const shake = () => {
    const values = Array.from({ length: 40 }, () => random() * 2 - 1);
    return (t) => {
      const i = Math.floor(t);
      const f = (t - i) * (t - i) * (3 - 2 * (t - i));
      return values[i % 40] * (1 - f) + values[(i + 1) % 40] * f;
    };
  };

  const scratch = (path) => {
    const length = path.getTotalLength();
    const count = Math.ceil(length / STEP);
    const middle = Array.from({ length: count + 1 }, (_, i) => path.getPointAtLength(length * i / count));
    const points = middle.map((p, i) => {
      const a = middle[Math.max(0, i - 1)];
      const b = middle[Math.min(count, i + 1)];
      const size = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      return { x: p.x, y: p.y, tx: (b.x - a.x) / size, ty: (b.y - a.y) / size };
    });
    let d = '';
    for (let n = 0; n < PASSES; n++) {
      const side = (n / (PASSES - 1) * 2 - 1) * SPREAD;
      const wobble = shake();
      let lifted = 0;
      let down = false;
      let drawn = 0;       // steps since the pen last came down
      points.forEach((p, i) => {
        if (lifted > 0) { lifted--; down = false; drawn = 0; return; }
        if (++drawn > SHORTEST && random() < SKIPS && count - i > SHORTEST + 2) lifted = 1 + Math.floor(random() * 2);
        const along = i === 0 ? (random() - 0.4) * ENDS : i === count ? (0.4 - random()) * ENDS : 0;
        const off = side + wobble(i * STEP / 26) * SHAKE;
        d += `${down ? 'L' : 'M'}${(p.x + p.tx * along - p.ty * off).toFixed(1)} ${(p.y + p.ty * along + p.tx * off).toFixed(1)}`;
        down = true;
      });
    }
    return d;
  };

  mark.querySelectorAll('.letters').forEach((letters, n) => {
    const svg = letters.ownerSVGElement;
    const mask = document.createElementNS(NS, 'mask');
    const area = { id: `pen-${n}`, maskUnits: 'userSpaceOnUse', x: -30, y: -190, width: svg.viewBox.baseVal.width + 60, height: 230 };
    Object.entries(area).forEach(([key, value]) => mask.setAttribute(key, value));
    // The plain strokes stay in the mask when the intro ends, then fade out to reveal the scratches.
    const plain = document.createElementNS(NS, 'g');
    plain.setAttribute('class', 'plain');
    [...letters.children].forEach((shape) => {
      const copy = shape.cloneNode();
      if (shape.matches('path')) {
        copy.style.cssText = 'stroke: #fff; stroke-width: 17';
        const line = shape.cloneNode();
        line.setAttribute('d', scratch(shape));
        line.style.cssText = `stroke: #fff; stroke-width: ${WIDTH}`;
        mask.append(line);
        plain.append(copy);
      } else {
        copy.style.cssText = 'fill: #fff; transform: none; opacity: 1';
        mask.append(copy);
      }
    });
    mask.append(plain);
    svg.prepend(mask);
    letters.setAttribute('mask', `url(#${mask.id})`);
  });
  mark.classList.add('scratchy');
});
