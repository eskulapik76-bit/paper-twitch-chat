(() => {
  if (!document.body.classList.contains('native-glass')) return;
  let busy = false, lastState = '', lastPublished = 0, revision = '';
  async function publish() {
    if (busy) return;
    busy = true;
    try {
      const width = innerWidth, height = innerHeight;
      const cards = [...document.querySelectorAll('.message')].slice(-16).map(card => {
        const r = card.getBoundingClientRect();
        const left = Math.max(0, Math.min(width, r.left));
        const top = Math.max(0, Math.min(height, r.top));
        const right = Math.max(left, Math.min(width, r.right));
        const bottom = Math.max(top, Math.min(height, r.bottom));
        return {user:card.querySelector('.name').textContent,text:card.querySelector('.text').textContent,
          badges:card.querySelector('.badge-row').dataset.badges || '',id:card.dataset.id,
          badgeWidth:card.querySelector('.badge-row').getBoundingClientRect().width,
          rect:[left/width,top/height,(right-left)/width,(bottom-top)/height]};
      }).filter(card => card.rect[2] > 0 && card.rect[3] > 0);
      const headers = {'Content-Type':'application/json','X-Chat-Layout':'1'};
      await fetch('/api/layout', {method:'POST',headers,body:JSON.stringify({width,height,rects:cards.map(c=>c.rect)})});
      const serialized = JSON.stringify(cards);
      if (serialized !== lastState) revision = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      if (serialized !== lastState || Date.now() - lastPublished >= 2000) {
        const response = await fetch('/api/state', {method:'POST',headers,body:JSON.stringify({revision,cards})});
        if (response.ok) {
          lastState = serialized;
          lastPublished = Date.now();
        }
      }
    } catch { /* Публикация повторяется после восстановления локального сервера. */ }
    finally { busy = false; }
  }
  const timer = setInterval(publish, 100);
  publish();
  addEventListener('pagehide', () => clearInterval(timer));
})();
