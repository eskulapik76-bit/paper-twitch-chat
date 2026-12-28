(() => {
  const FRAME_MS = 1000 / 12;
  const DURATION = 1400;
  const COLS = 10;
  const ROWS = 7;
  const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)');

  function animatePaper(card) {
    if (!(card instanceof Element) || !card.isConnected) return;
    const content = card.querySelector('.message-content');
    if (!content) return;

    const previous = card.__paperAnimation;
    if (previous) previous();

    const rect = card.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0 || reduceMotion?.matches) return;

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const oldPosition = card.style.position;
    const oldContentVisibility = content.style.visibility;
    if (getComputedStyle(card).position === 'static') card.style.position = 'relative';
    canvas.setAttribute('aria-hidden', 'true');
    Object.assign(canvas.style, {
      position: 'absolute', inset: '0', width: '100%', height: '100%',
      pointerEvents: 'none', zIndex: '5'
    });
    card.append(canvas);
    const texture = document.createElement('canvas');
    texture.width = Math.ceil(rect.width);
    texture.height = Math.ceil(rect.height);
    const ink = texture.getContext('2d');
    ink.fillStyle = '#d9d4bd';
    ink.fillRect(0, 0, texture.width, texture.height);
    ink.strokeStyle = '#6c879d88';
    ink.lineWidth = 0.7;
    for (let x = 0; x < texture.width; x += 22) { ink.beginPath(); ink.moveTo(x, 0); ink.lineTo(x, texture.height); ink.stroke(); }
    for (let y = 0; y < texture.height; y += 22) { ink.beginPath(); ink.moveTo(0, y); ink.lineTo(texture.width, y); ink.stroke(); }
    ink.strokeStyle = '#aa635a88';
    ink.beginPath(); ink.moveTo(25, 0); ink.lineTo(25, texture.height); ink.stroke();
    content.style.visibility = 'hidden';

    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    ctx.scale(dpr, dpr);

    const width = rect.width;
    const height = rect.height;
    const seed = (width * 31 + height * 17) % 997;
    const vertices = [];
    const flat = [];
    for (let y = 0; y <= ROWS; y++) {
      vertices[y] = [];
      flat[y] = [];
      for (let x = 0; x <= COLS; x++) {
        const fx = width * x / COLS;
        const fy = height * y / ROWS;
        flat[y][x] = { x: fx, y: fy };
        const angle = seed * 0.01 + x * 2.41 + y * 1.73;
        const radius = 4 + ((x * 13 + y * 7 + seed) % 19);
        vertices[y][x] = {
          x: width * 0.5 + Math.cos(angle) * radius,
          y: height * 0.5 + Math.sin(angle) * radius
        };
      }
    }

    const finish = () => {
      if (canvas.parentNode) canvas.remove();
      content.style.visibility = oldContentVisibility;
      if (card.style.position === 'relative' && oldPosition === '') card.style.position = '';
      if (card.__paperAnimation === cancel) delete card.__paperAnimation;
    };
    let timer = 0;
    let cancelled = false;
    const cancel = () => {
      if (cancelled) return;
      cancelled = true;
      clearTimeout(timer);
      finish();
    };
    card.__paperAnimation = cancel;

    function draw(progress) {
      if (!card.isConnected) { cancel(); return; }
      const ease = progress * progress * (3 - 2 * progress);
      ctx.clearRect(0, 0, width, height);
      const points = vertices.map((row, y) => row.map((p, x) => ({
        x: p.x + (flat[y][x].x - p.x) * ease,
        y: p.y + (flat[y][x].y - p.y) * ease
      })));

      for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
        const a = points[y][x], b = points[y][x + 1];
        const c = points[y + 1][x + 1], d = points[y + 1][x];
        const triangles = [[a, b, c], [a, c, d]];
        for (let t = 0; t < triangles.length; t++) {
          const tri = triangles[t];
          const cx = (tri[0].x + tri[1].x + tri[2].x) / 3;
          const cy = (tri[0].y + tri[1].y + tri[2].y) / 3;
          const fold = Math.sin((cx + cy * 1.7 + seed) * 0.09) * (1 - ease) * 0.14;
          ctx.beginPath();
          ctx.moveTo(tri[0].x, tri[0].y);
          ctx.lineTo(tri[1].x, tri[1].y);
          ctx.lineTo(tri[2].x, tri[2].y);
          ctx.closePath();
          ctx.save();
          ctx.clip();
          const source = t === 0
            ? [flat[y][x], flat[y][x + 1], flat[y + 1][x + 1]]
            : [flat[y][x], flat[y + 1][x + 1], flat[y + 1][x]];
          const [s0, s1, s2] = source;
          const [p0, p1, p2] = tri;
          const ux = s1.x - s0.x, uy = s1.y - s0.y;
          const vx = s2.x - s0.x, vy = s2.y - s0.y;
          const det = ux * vy - uy * vx;
          const ax = ((p1.x - p0.x) * vy - (p2.x - p0.x) * uy) / det;
          const bx = ((p2.x - p0.x) * ux - (p1.x - p0.x) * vx) / det;
          const ay = ((p1.y - p0.y) * vy - (p2.y - p0.y) * uy) / det;
          const by = ((p2.y - p0.y) * ux - (p1.y - p0.y) * vx) / det;
          ctx.transform(ax, ay, bx, by, p0.x - ax * s0.x - bx * s0.y, p0.y - ay * s0.x - by * s0.y);
          ctx.drawImage(texture, 0, 0, width, height);
          ctx.restore();
          ctx.fillStyle = `rgba(${fold > 0 ? '255,255,255' : '35,31,25'},${Math.abs(fold) * 3})`;
          ctx.fill();
        }
      }

      // Текст появляется на уже расправленном листе.
    }

    const started = performance.now();
    function frame() {
      if (cancelled || !card.isConnected) { cancel(); return; }
      const elapsed = performance.now() - started;
      draw(Math.min(1, elapsed / DURATION));
      if (elapsed >= DURATION) { finish(); return; }
      timer = setTimeout(frame, FRAME_MS);
    }
    frame();
  }

  window.animatePaper = animatePaper;
})();
