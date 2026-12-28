const chat=document.querySelector('#chat');
const colors=['#bc704b','#66816a','#8972a5','#b17b47','#577d91'];
const samples=[
  {name:'paper_moon',text:'Какой уютный чат получился ✨',role:'vip'},
  {name:'mossyfox',text:'Всем привет! Как вам новый стрим?',role:''},
  {name:'nightowl',text:'Бумажная анимация — просто супер',role:'mod'},
  {name:'littlefern',text:'🍵 уже с чаем, можно начинать',role:''},
  {name:'streamkeeper',text:'Добро пожаловать на стрим!',role:'admin'}
];
let sampleIndex=0,socket=null,channel='';
function addMessage(user,text,role=''){
  if(!text.trim())return;
  const card=document.createElement('article');card.className='message';card.style.setProperty('--accent',colors[Math.abs(hash(user))%colors.length]);
  const meta=document.createElement('div');meta.className='meta';
  const marks={mod:['◆','mod'],admin:['✦','admin'],vip:['♥','vip']};
  if(marks[role]){const badge=document.createElement('span');badge.className=`badge ${marks[role][1]}`;badge.textContent=marks[role][0];badge.title=role==='mod'?'Модератор':role==='admin'?'Администратор':'VIP';meta.append(badge)}
  const name=document.createElement('span');name.className='name';name.textContent=user;meta.append(name);
  const time=document.createElement('time');time.className='time';time.textContent=new Date().toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'});meta.append(time);
  const body=document.createElement('div');body.className='text';body.textContent=text;
  card.append(meta,body);chat.append(card);
  while(chat.children.length>12)chat.firstElementChild.remove();
}
function hash(s){let h=0;for(const c of s)h=(h*31+c.charCodeAt(0))|0;return h}
document.querySelector('#sample').addEventListener('click',()=>{const m=samples[sampleIndex++%samples.length];addMessage(m.name,m.text,m.role)});
function connect(){
  const input=document.querySelector('#channel');const next=input.value.trim().replace(/^@/,'').toLowerCase();if(!next)return;
  if(socket)socket.close();channel=next;const status=document.querySelector('.status');status.innerHTML='<i></i> Подключаемся…';
  socket=new WebSocket('wss://irc-ws.chat.twitch.tv:443');
  socket.onopen=()=>{socket.send('CAP REQ :twitch.tv/tags twitch.tv/commands');socket.send('PASS SCHMOOPIIE');socket.send('NICK justinfan'+Math.floor(Math.random()*900000+100000));socket.send(`JOIN #${channel}`)};
  socket.onmessage=e=>{for(const line of e.data.split('\r\n')){if(line.startsWith('PING')){socket.send('PONG :tmi.twitch.tv');continue}if(!line.includes('PRIVMSG'))continue;const match=line.match(/^(?:@([^ ]+) )?:([^! ]+)!.* PRIVMSG #[^ ]+ :(.*)$/);if(!match)continue;const tags=Object.fromEntries((match[1]||'').split(';').filter(Boolean).map(t=>{const i=t.indexOf('=');return i<0?[t,'']:[t.slice(0,i),t.slice(i+1)]}));const badges=tags.badges||'';let role=badges.includes('broadcaster/')?'admin':badges.includes('moderator/')?'mod':badges.includes('vip/')?'vip':'';addMessage(match[2],match[3],role)} };
  socket.onclose=()=>{status.innerHTML='<i></i> Отключено'};socket.onerror=()=>{status.innerHTML='<i></i> Ошибка соединения'};status.innerHTML=`<i></i> Подключаемся к #${channel}`;
}
document.querySelector('#connect').addEventListener('click',connect);document.querySelector('#channel').addEventListener('keydown',e=>{if(e.key==='Enter')connect()});
document.querySelector('#copy').addEventListener('click',async()=>{try{await navigator.clipboard.writeText(location.href);document.querySelector('#copy').textContent='✓';setTimeout(()=>document.querySelector('#copy').textContent='⧉',1200)}catch{}});
document.querySelector('#overlay-url').textContent=location.href;
