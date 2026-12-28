(() => {
  const FPS = 14, DURATION = 1650, COLS = 20, ROWS = 12;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const names = ['center-crumple', 'left-crumple', 'right-crumple', 'bottom-crumple', 'top-crumple', 'diagonal-crumple', 'twisted-crumple', 'corner-crumple'];
  const active = new Set();
  let counter = 0;
  new MutationObserver(() => {
    for (const cancel of active) if (!cancel.card.isConnected) cancel();
  }).observe(document.documentElement, {childList:true, subtree:true});

  const clamp = x => Math.max(0, Math.min(1, x));
  const smooth = x => { x = clamp(x); return x * x * (3 - 2 * x); };

  function texture(w, h, dpr, variant) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(w * dpr);
    canvas.height = Math.ceil(h * dpr);
    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);
    let seed = variant * 731 + 193;
    const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) | 0; return (seed >>> 0) / 4294967296; };
    ctx.beginPath();
    ctx.moveTo(2, 3);
    for (let x = 8; x < w - 4; x += 9) ctx.lineTo(x, 1 + random() * 3);
    ctx.lineTo(w - 2, 3);
    for (let y = 9; y < h - 4; y += 9) ctx.lineTo(w - 1 - random() * 2, y);
    ctx.lineTo(w - 3, h - 2);
    for (let x = w - 8; x > 3; x -= 9) ctx.lineTo(x, h - 1 - random() * 3);
    ctx.lineTo(2, h - 3);
    for (let y = h - 9; y > 3; y -= 9) ctx.lineTo(1 + random() * 2, y);
    ctx.closePath();
    ctx.clip();
    ctx.fillStyle = ['#dddcca','#e5e2cf','#d8d6bf','#e3dfca','#dadbc9','#e7e2ce','#dedbc5','#e1dfce'][variant];
    ctx.fillRect(0, 0, w, h);
    const step = 20 + variant % 3;
    const offset = 3 + variant * 2 % step;
    ctx.strokeStyle = '#617f9c65';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    for (let x = offset; x < w; x += step) { ctx.moveTo(x, 0); ctx.lineTo(x, h); }
    for (let y = offset; y < h; y += step) { ctx.moveTo(0, y); ctx.lineTo(w, y); }
    ctx.stroke();
    ctx.strokeStyle = '#aa62516b';
    ctx.beginPath(); ctx.moveTo(27 + variant % 3, 0); ctx.lineTo(27 + variant % 3, h); ctx.stroke();
    for (let i = 0; i < 7; i++) {
      const x = random() * w, y = random() * h;
      const angle = random() * Math.PI;
      ctx.save(); ctx.translate(x, y); ctx.rotate(angle);
      const crease = ctx.createLinearGradient(-5, 0, 5, 0);
      crease.addColorStop(0, '#ffffff00'); crease.addColorStop(0.43, '#514a3420');
      crease.addColorStop(0.53, '#ffffff40'); crease.addColorStop(1, '#ffffff00');
      ctx.fillStyle = crease; ctx.fillRect(-5, -w, 10, w * 2); ctx.restore();
    }
    for (let i = 0; i < Math.min(6500, w * h / 5); i++) {
      ctx.fillStyle = random() > 0.5 ? '#544b3010' : '#ffffff22';
      ctx.fillRect(random() * w, random() * h, 1, 1);
    }
    return canvas;
  }

  function animatePaper(card) {
    if (!card.isConnected) return;
    const content = card.querySelector('.message-content');
    if (!content) return;
    card.__paperAnimation?.();
    const variant = counter++ % 8;
    card.dataset.paperVariant = String(variant);
    card.dataset.paperTexture = `graph-paper-${variant + 1}`;
    card.dataset.paperMotion = names[variant];
    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    Object.assign(canvas.style, {position:'absolute', inset:'0', width:'100%', height:'100%', pointerEvents:'none', zIndex:'0'});
    card.prepend(canvas);
    const ctx = canvas.getContext('2d');
    if (!ctx) { canvas.remove(); return; }
    const previousVisibility = content.style.visibility;
    content.style.visibility = 'hidden';
    let width, height, dpr, paper, timer, progress = 0, finished = false, cancelled = false;

    function resize() {
      const rect = card.getBoundingClientRect();
      width = rect.width; height = rect.height;
      if (!width || !height) return;
      dpr = Math.min(devicePixelRatio || 1, 2);
      canvas.width = Math.ceil(width * dpr); canvas.height = Math.ceil(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      paper = texture(width, height, dpr, variant);
    }
    function point(u, v, time) {
      const x = u - 0.5, y = v - 0.5;
      // Соседние участки раскрываются с задержкой: складка бежит по листу.
      const direction = [Math.hypot(x, y) * 1.4, u, 1-u, 1-v, v, (u+v)/2, Math.abs(x-y), (1-u+v)/2][variant];
      const p = smooth((time - direction * 0.18) / 0.82), q = 1 - p;
      const phase = variant * 0.71;
      const ax = (x * 4.8 + Math.sin(y * 5 + phase) * 0.55) * Math.PI;
      const ay = (y * 4 + Math.sin(x * 5 - phase) * 0.5) * Math.PI;
      const foldX = Math.asin(Math.sin(ax)) / (Math.PI / 2);
      const foldY = Math.asin(Math.sin(ay)) / (Math.PI / 2);
      const radius = Math.min(width * 0.23, height * 0.68);
      const twist = q * (variant % 2 ? -1 : 1) * (1 + variant * 0.08);
      const sx = x * width * (0.08 + 0.92 * p) + foldX * radius * q * 0.56;
      const sy = y * height * (0.16 + 0.84 * p) + foldY * radius * q * 0.45;
      const z = (Math.cos(ax) * 0.6 + Math.cos(ay) * 0.4) * radius * q;
      const angle = twist * (0.6 + y);
      const rx = sx * Math.cos(angle) - sy * Math.sin(angle);
      const ry = sx * Math.sin(angle) + sy * Math.cos(angle);
      const perspective = 650 / (650 + z);
      const tilt = q * 0.65;
      return {
        x: width * 0.5 + rx * perspective,
        y: height * 0.5 + (ry * Math.cos(tilt) - z * Math.sin(tilt)) * perspective,
        z, q
      };
    }
    function draw(time) {
      if (!paper || !width || !height) return;
      ctx.clearRect(0, 0, width, height);
      if (time >= 1) { ctx.drawImage(paper, 0, 0, width, height); return; }
      const points = Array.from({length:ROWS + 1}, (_, y) => Array.from({length:COLS + 1}, (_, x) => point(x/COLS, y/ROWS, time)));
      const faces = [];
      for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
        for (const indices of [[[x,y],[x+1,y],[x+1,y+1]], [[x,y],[x+1,y+1],[x,y+1]]]) {
          const dest = indices.map(([i,j]) => points[j][i]);
          faces.push({dest, source:indices.map(([i,j]) => ({x:i/COLS*width, y:j/ROWS*height})), depth:dest.reduce((sum,p) => sum+p.z,0)});
        }
      }
      faces.sort((a,b) => b.depth-a.depth);
      for (const {dest:[a,b,c], source:[s,t,r]} of faces) {
        const ux=t.x-s.x, uy=t.y-s.y, vx=r.x-s.x, vy=r.y-s.y, det=ux*vy-uy*vx;
        const aa=((b.x-a.x)*vy-(c.x-a.x)*uy)/det;
        const bb=((b.y-a.y)*vy-(c.y-a.y)*uy)/det;
        const cc=((c.x-a.x)*ux-(b.x-a.x)*vx)/det;
        const dd=((c.y-a.y)*ux-(b.y-a.y)*vx)/det;
        if (Math.abs(aa*dd-bb*cc) < 0.00001) continue;
        ctx.save();
        ctx.beginPath(); ctx.moveTo(a.x,a.y); ctx.lineTo(b.x,b.y); ctx.lineTo(c.x,c.y); ctx.closePath(); ctx.clip();
        ctx.transform(aa,bb,cc,dd,a.x-aa*s.x-cc*s.y,a.y-bb*s.x-dd*s.y);
        ctx.drawImage(paper,0,0,width,height);
        const nx=(b.y-a.y)*(c.z-a.z)-(b.z-a.z)*(c.y-a.y);
        const ny=(b.z-a.z)*(c.x-a.x)-(b.x-a.x)*(c.z-a.z);
        const nz=(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
        const norm=Math.hypot(nx,ny,nz)||1;
        const light=(nx*-0.3+ny*-0.5+Math.abs(nz)*0.81)/norm;
        ctx.globalCompositeOperation='source-atop';
        ctx.fillStyle=`rgba(35,31,22,${Math.max(0,1-light)*0.48*a.q})`;
        ctx.fillRect(0,0,width,height);
        ctx.restore();
      }
    }
    const observer = new ResizeObserver(() => { if (!card.isConnected) { cancel(); return; } resize(); draw(finished?1:progress); });
    function cancel() {
      if (cancelled) return;
      cancelled=true; clearTimeout(timer); observer.disconnect(); active.delete(cancel); canvas.remove();
      content.style.visibility=previousVisibility;
      if (card.__paperAnimation===cancel) delete card.__paperAnimation;
    }
    cancel.card=card; card.__paperAnimation=cancel; active.add(cancel);
    resize(); observer.observe(card);
    if (reduced.matches) { finished=true; draw(1); content.style.visibility=previousVisibility; return; }
    const started=performance.now();
    function frame() {
      if (cancelled || !card.isConnected) { cancel(); return; }
      progress=clamp((performance.now()-started)/DURATION);
      draw(progress);
      if (progress===1) { finished=true; content.style.visibility=previousVisibility; return; }
      timer=setTimeout(frame,1000/FPS);
    }
    frame();
  }
  window.animatePaper=animatePaper;
})();
