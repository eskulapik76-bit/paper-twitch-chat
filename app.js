const chat = document.querySelector('#chat');
const statusBox = document.querySelector('.status');
const input = document.querySelector('#channel');
const params = new URLSearchParams(location.search);
const overlay = params.get('overlay') === '1';
if (overlay) document.body.classList.add('overlay');
const samples = [
  {name:'paper_moon',text:'Какой уютный чат получился ✨',badges:'vip/1'},
  {name:'mossyfox',text:'Всем привет! Как вам новый стрим?',badges:''},
  {name:'nightowl',text:'Разворачиваем новый лист!',badges:'moderator/1'},
  {name:'littlefern',text:'🍵 уже с чаем, можно начинать',badges:'subscriber/1'},
  {name:'streamkeeper',text:'Добро пожаловать на стрим!',badges:'broadcaster/1'}
];
const marks = {
  broadcaster:['♛','Владелец канала'], moderator:['⚔','Модератор'],
  admin:['◆','Администратор Twitch'], staff:['⚙','Сотрудник Twitch'],
  vip:['♦','VIP'], subscriber:['★','Подписчик'], founder:['★','Основатель']
};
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
  const content = document.createElement('div');
  content.className = 'message-content';
  const meta = document.createElement('div');
  meta.className = 'meta';
  for (const entry of badges.split(',')) {
    const type = entry.split('/')[0];
    if (!marks[type]) continue;
    const badge = document.createElement('span');
    badge.className = `badge ${type}`;
    badge.textContent = marks[type][0];
    badge.title = marks[type][1];
    meta.append(badge);
  }
  const name = document.createElement('span');
  name.className = 'name';
  name.textContent = user;
  meta.append(name);
  const body = document.createElement('div');
  body.className = 'text';
  body.textContent = text;
  content.append(meta, body);
  card.append(content);
  chat.append(card);
  while (chat.children.length > 25 || (chat.scrollHeight > chat.clientHeight && chat.children.length > 1)) {
    chat.firstElementChild.remove();
  }
  window.animatePaper?.(card);
}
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
  const url = new URL(location.href);
  url.search = new URLSearchParams({overlay:'1', channel}).toString();
  document.querySelector('#overlay-url').textContent = url.href;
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
document.querySelector('#copy').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(updateURL());
    document.querySelector('#copy').textContent = '✓';
    setTimeout(() => document.querySelector('#copy').textContent = '⧉', 1200);
  } catch { setStatus('Копирование недоступно — выделите ссылку вручную.', 'error'); }
});
let savedChannel = '';
try { savedChannel = localStorage.getItem('paper-channel') || ''; } catch {}
input.value = params.get('channel') || savedChannel;
channel = readChannel(input.value);
updateURL();
if (channel) connect();
window.addEventListener('pagehide', () => {
  generation++;
  clearTimeout(retryTimer);
  clearTimeout(joinTimer);
  socket?.close();
});
