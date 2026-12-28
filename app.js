const chat = document.querySelector('#chat');
const statusBox = document.querySelector('.status');
const input = document.querySelector('#channel');
const params = new URLSearchParams(location.search);
const overlay = params.get('overlay') === '1';
if (overlay) document.body.classList.add('overlay');
let savedTheme = 'paper';
try { savedTheme = localStorage.getItem('chat-theme') || 'paper'; } catch {}
let theme = (params.get('theme') || (overlay ? 'paper' : savedTheme)) === 'glass' ? 'glass' : 'paper';
document.body.dataset.theme = theme;
document.querySelector('#theme').value = theme;
document.querySelector('#glass-note').hidden = theme !== 'glass';
const nativeGlass = params.get('native') === '1' && overlay && theme === 'glass';
if (nativeGlass) document.body.classList.add('native-glass');
const textMask = params.get('mask') === '1' && overlay && theme === 'glass';
if (textMask) document.body.classList.add('text-mask');
const samples = [
  {name:'paper_moon',text:'Какой уютный чат получился ✨',badges:'vip/1'},
  {name:'mossyfox',text:'Всем привет! Как вам новый стрим?',badges:''},
  {name:'nightowl',text:'Разворачиваем новый лист!',badges:'moderator/1'},
  {name:'littlefern',text:'🍵 уже с чаем, можно начинать',badges:'subscriber/1'},
  {name:'streamkeeper',text:'Добро пожаловать на стрим!',badges:'broadcaster/1'}
];
let badgeCatalog = {}, channelBadges = {}, community = {telegram:[], discord:[]};
function renderBadges(row) {
  row.replaceChildren();
  for (const entry of (row.dataset.badges || '').split(',')) {
    const [type, version] = entry.split('/');
    const versions = channelBadges[type] || badgeCatalog[type];
    const badge = versions?.[version] || versions?.['1'] || Object.values(versions || {})[0];
    if (!badge) continue;
    const image = document.createElement('img');
    image.className = 'twitch-badge';
    image.width = image.height = 20;
    image.src = badge.url;
    image.alt = image.title = badge.title;
    image.onerror = () => image.remove();
    row.append(image);
  }
  for (const type of ['telegram', 'discord']) {
    if (!(community[type] || []).includes(row.dataset.user)) continue;
    const image = document.createElement('img');
    image.className = 'community-badge';
    image.src = `assets/${type}.svg`;
    image.alt = image.title = type === 'telegram' ? 'Telegram · назначено владельцем' : 'Discord · назначено владельцем';
    image.width = image.height = 22;
    row.append(image);
  }
}
function refreshBadges() {
  document.querySelectorAll('.badge-row').forEach(renderBadges);
}
async function loadBadges() {
  try {
    const response = await fetch('badges.json');
    if (!response.ok) throw new Error('badges');
    badgeCatalog = await response.json();
    refreshBadges();
  } catch { console.warn('Не удалось загрузить Twitch-значки. Откройте через start.bat.'); }
}
async function loadChannelBadges(login) {
  channelBadges = {};
  try {
    const response = await fetch(`https://api.ivr.fi/v2/twitch/badges/channel?login=${encodeURIComponent(login)}`, {signal:AbortSignal.timeout(8000)});
    if (!response.ok) return;
    const sets = await response.json();
    if (channel !== login || !Array.isArray(sets)) return;
    for (const set of sets) {
      channelBadges[set.set_id] = Object.fromEntries(set.versions.map(v => [v.id, {url:v.image_url_2x, title:v.title}]));
    }
    refreshBadges();
  } catch { /* Глобальные оригинальные значки доступны локально. */ }
}
async function loadCommunity() {
  try {
    const response = await fetch(`community.json?t=${Date.now()}`, {cache:'no-store'});
    if (!response.ok) return;
    const data = await response.json();
    for (const type of ['telegram', 'discord']) community[type] = Array.isArray(data[type]) ? data[type].filter(v => typeof v === 'string').map(v => v.toLowerCase()) : [];
    refreshBadges();
  } catch {}
}
loadBadges();
loadCommunity();
const communityTimer = setInterval(loadCommunity, 15000);
let sampleIndex = 0, socket = null, channel = '', generation = 0;
let retryTimer, joinTimer, retries = 0;
function setStatus(text, state = '') {
  statusBox.replaceChildren(document.createElement('i'), document.createTextNode(text));
  statusBox.dataset.state = state;
}
function addMessage(user, text, badges = '', id = '') {
  if (!text.trim()) return;
  const card = document.createElement('article');
  card.className = 'message';
  card.dataset.id = id;
  card.dataset.user = user.toLowerCase();
  if (nativeGlass && !textMask) {
    fetch('/api/chat', {method:'POST',headers:{'Content-Type':'application/json','X-Chat-Layout':'1'},body:JSON.stringify({user,text,badges,id})}).catch(() => {});
  }
  const content = document.createElement('div');
  content.className = 'message-content';
  const meta = document.createElement('div');
  meta.className = 'meta';
  const badgeRow = document.createElement('span');
  badgeRow.className = 'badge-row';
  badgeRow.dataset.badges = badges;
  badgeRow.dataset.user = user.toLowerCase();
  renderBadges(badgeRow);
  meta.append(badgeRow);
  const name = document.createElement('span');
  name.className = 'name';
  name.textContent = user;
  meta.append(name);
  const body = document.createElement('div');
  body.className = 'text';
  body.textContent = text;
  content.append(meta, body);
  card.append(content);
  const oldPositions = new Map([...chat.children].map(c => [c, c.getBoundingClientRect().top]));
  chat.append(card);
  if (theme === 'glass') decorateGlass(card);
  const gap = parseFloat(getComputedStyle(chat).rowGap) || 0;
  const padding = parseFloat(getComputedStyle(chat).paddingTop) + parseFloat(getComputedStyle(chat).paddingBottom);
  const usedHeight = () => [...chat.children].reduce((sum, item) => sum + item.offsetHeight, padding) + Math.max(0, chat.children.length - 1) * gap;
  while (chat.children.length > 25 || (usedHeight() > chat.clientHeight && chat.children.length > 1)) {
    chat.firstElementChild.remove();
  }
  if (theme === 'paper') window.animatePaper?.(card);
  else {
    if (!nativeGlass && !textMask && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      for (const [oldCard, top] of oldPositions) {
        if (!oldCard.isConnected) continue;
        const delta = top - oldCard.getBoundingClientRect().top;
        if (delta) oldCard.animate([{transform:`translateY(${delta}px)`},{transform:'translateY(0)'}], {duration:420,easing:'cubic-bezier(.22,.8,.25,1)'});
      }
    }
  }
}
function decorateGlass(card) {
  const pane = document.createElement('div');
  pane.className = 'glass-pane';
  pane.setAttribute('aria-hidden', 'true');
  card.prepend(pane);
  const time = document.createElement('span');
  time.className = 'notification-time';
  time.textContent = 'сейчас';
  card.querySelector('.meta').append(time);
}
document.querySelector('#theme').addEventListener('change', event => {
  theme = event.target.value;
  try { localStorage.setItem('chat-theme', theme); } catch {}
  document.body.dataset.theme = theme;
  document.querySelector('#glass-note').hidden = theme !== 'glass';
  for (const card of chat.children) {
    card.__paperAnimation?.();
    card.querySelector('.glass-pane')?.remove();
    card.querySelector('.notification-time')?.remove();
    if (theme === 'glass') decorateGlass(card);
    else window.animatePaper?.(card);
  }
  updateURL();
});
function parseIRC(line) {
  const match = line.match(/^(?:@([^ ]+) )?(?::([^ ]+) )?([^ ]+)(?: (.*))?$/);
  if (!match) return null;
  const tags = {};
  for (const part of (match[1] || '').split(';').filter(Boolean)) {
    const i = part.indexOf('=');
    const key = i < 0 ? part : part.slice(0, i);
    tags[key] = (i < 0 ? '' : part.slice(i + 1)).replace(/\\([s:n\\r])/g, (_, c) => ({s:' ',':':';',n:'\n',r:'\r','\\':'\\'}[c]));
  }
  const rest = match[4] || '';
  const split = rest.indexOf(' :');
  return {tags, prefix:match[2] || '', command:match[3], args:split < 0 ? rest : rest.slice(0, split), text:split < 0 ? '' : rest.slice(split + 2)};
}
function updateURL() {
  const base = location.protocol === 'file:' ? 'http://127.0.0.1:8765/index.html' : location.href;
  const url = new URL('overlay.html', base);
  url.search = new URLSearchParams({channel:readChannel(input.value) || channel, theme}).toString();
  url.hash = '';
  document.querySelector('#overlay-url').value = url.href;
  document.querySelector('#open-overlay').href = url.href;
  return url.href;
}
function readChannel(value) {
  const cleaned = value.trim().replace(/^https?:\/\/(?:www\.)?twitch\.tv\//i, '').replace(/^[@#]/, '').replace(/\/$/, '');
  return /^[a-zA-Z0-9_]{1,25}$/.test(cleaned) ? cleaned.toLowerCase() : '';
}
function connect() {
  const next = readChannel(input.value);
  if (!next) { setStatus('Укажите логин канала или ссылку twitch.tv/логин', 'error'); return; }
  channel = next;
  retries = 0;
  try { localStorage.setItem('paper-channel', channel); } catch {}
  updateURL();
  loadChannelBadges(channel);
  openSocket();
}
function openSocket() {
  const version = ++generation;
  clearTimeout(retryTimer);
  clearTimeout(joinTimer);
  if (socket) socket.close();
  setStatus(`Подключаемся к #${channel}…`);
  const ws = socket = new WebSocket('wss://irc-ws.chat.twitch.tv/');
  let joined = false;
  joinTimer = setTimeout(() => {
    if (version !== generation || joined) return;
    setStatus('Twitch не ответил за 15 секунд. Повторяем…', 'error');
    ws.close();
  }, 15000);
  ws.onopen = () => {
    if (version !== generation) return;
    ws.send('CAP REQ :twitch.tv/tags twitch.tv/commands twitch.tv/membership\r\n');
    ws.send(`NICK justinfan${Math.floor(Math.random() * 900000 + 100000)}\r\n`);
    ws.send(`JOIN #${channel}\r\n`);
  };
  ws.onmessage = event => {
    if (version !== generation) return;
    for (const line of event.data.split('\r\n').filter(Boolean)) {
      if (line.startsWith('PING')) { ws.send(line.replace(/^PING/, 'PONG') + '\r\n'); continue; }
      const msg = parseIRC(line);
      if (!msg) continue;
      if (msg.command === 'ROOMSTATE' || (msg.command === '366' && msg.args.includes(`#${channel}`))) {
        joined = true;
        retries = 0;
        clearTimeout(joinTimer);
        setStatus(`Читаем чат #${channel}`, 'connected');
      }
      if (msg.command === 'NOTICE') setStatus(`Twitch: ${msg.text}`, 'error');
      if (msg.command === 'RECONNECT') ws.close();
      if (msg.command === 'PRIVMSG') addMessage(msg.tags['display-name'] || msg.prefix.split('!')[0], msg.text, msg.tags.badges, msg.tags.id);
      if (msg.command === 'CLEARMSG') {
        for (const card of chat.children) if (card.dataset.id === msg.tags['target-msg-id']) card.remove();
      }
      if (msg.command === 'CLEARCHAT') {
        for (const card of [...chat.children]) if (!msg.text || card.dataset.user === msg.text.toLowerCase()) card.remove();
      }
    }
  };
  ws.onerror = () => {
    if (version === generation) setStatus('WebSocket недоступен. Откройте через start.bat; проверьте VPN/фаервол.', 'error');
  };
  ws.onclose = event => {
    if (version !== generation) return;
    clearTimeout(joinTimer);
    if (++retries > 5) { setStatus(`Соединение закрыто (${event.code}). Проверьте сеть и нажмите «Подключить».`, 'error'); return; }
    const delay = Math.min(30000, 1000 * 2 ** retries);
    setStatus(`Нет связи (${event.code}). Повтор через ${delay / 1000} с. При блокировке используйте start.bat и проверьте сеть.`, 'error');
    retryTimer = setTimeout(openSocket, delay);
  };
}
document.addEventListener('securitypolicyviolation', event => {
  if (event.blockedURI.includes('irc-ws.chat.twitch.tv')) {
    generation++;
    clearTimeout(retryTimer);
    clearTimeout(joinTimer);
    socket?.close();
    setStatus('Встроенный предпросмотр запрещает Twitch. Запустите start.bat и откройте адрес в обычном браузере или OBS.', 'error');
  }
});
document.querySelector('#sample').addEventListener('click', () => {
  const m = samples[sampleIndex++ % samples.length];
  addMessage(m.name, m.text, m.badges);
});
document.querySelector('#connect').addEventListener('click', connect);
input.addEventListener('keydown', event => { if (event.key === 'Enter') connect(); });
input.addEventListener('input', () => {
  const next = readChannel(input.value);
  if (next) {
    const url = new URL(updateURL());
    url.searchParams.set('channel', next);
    document.querySelector('#overlay-url').value = url.href;
    document.querySelector('#open-overlay').href = url.href;
  }
});
document.querySelector('#copy').addEventListener('click', async () => {
  try {
    const next = readChannel(input.value);
    if (!next) { setStatus('Сначала укажите канал, затем копируйте ссылку OBS.', 'error'); return; }
    const url = new URL(updateURL());
    url.searchParams.set('channel', next);
    document.querySelector('#overlay-url').value = url.href;
    await navigator.clipboard.writeText(url.href);
    document.querySelector('#copy').textContent = '✓';
    setTimeout(() => document.querySelector('#copy').textContent = '⧉', 1200);
  } catch { setStatus('Копирование недоступно — выделите ссылку вручную.', 'error'); }
});
let savedChannel = '';
try { savedChannel = localStorage.getItem('paper-channel') || ''; } catch {}
input.value = params.get('channel') || savedChannel;
channel = readChannel(input.value);
updateURL();
if (channel && !textMask) connect();
if (params.get('demo') === '1' && !textMask) {
  addMessage('ContrastTest', 'Проверка стекла: светлый текст на тёмном фоне и тёмный на светлом.', 'vip/1');
}
let maskRevision = '', maskBusy = false;
const maskTimer = textMask ? setInterval(async () => {
  if (maskBusy) return;
  maskBusy = true;
  try {
    const response = await fetch('/api/state', {cache:'no-store'});
    if (!response.ok) return;
    const state = await response.json();
    if (state.revision === maskRevision) return;
    chat.replaceChildren();
    for (const message of state.cards) {
      addMessage(message.user, message.text, message.badges, message.id);
      if (Number.isFinite(message.badgeWidth)) {
        const row = chat.lastElementChild?.querySelector('.badge-row');
        if (row) Object.assign(row.style, {display:message.badgeWidth > 0 ? 'inline-flex' : 'none',width:`${message.badgeWidth}px`});
      }
    }
    maskRevision = state.revision;
  } catch {} finally { maskBusy = false; }
}, 100) : null;
window.addEventListener('pagehide', () => {
  generation++;
  clearInterval(communityTimer);
  clearInterval(maskTimer);
  clearTimeout(retryTimer);
  clearTimeout(joinTimer);
  socket?.close();
});
