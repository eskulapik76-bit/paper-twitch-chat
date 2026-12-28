(() => {
  if (!document.body.classList.contains('native-glass')) return;
  let busy = false;
  async function publish() {
    if (busy) return;
    busy = true;
    try {
      const width = innerWidth, height = innerHeight;
      const rects = [...document.querySelectorAll('.message')].slice(-16).map(card => {
        const r = card.getBoundingClientRect();
        const left = Math.max(0, Math.min(width, r.left));
        const top = Math.max(0, Math.min(height, r.top));
        const right = Math.max(left, Math.min(width, r.right));
        const bottom = Math.max(top, Math.min(height, r.bottom));
        return [left/width, top/height, (right-left)/width, (bottom-top)/height];
      }).filter(r => r[2] > 0 && r[3] > 0);
      await fetch('/api/layout', {
        method:'POST', headers:{'Content-Type':'application/json','X-Chat-Layout':'1'},
        body:JSON.stringify({width,height,rects})
      });
    } catch { /* Локальный плагин необязателен для обычного режима. */ }
    finally { busy = false; }
  }
  const timer = setInterval(publish, 100);
  publish();
  addEventListener('pagehide', () => clearInterval(timer));
})();
