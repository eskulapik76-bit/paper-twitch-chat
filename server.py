import json
import math
import os
import threading
import webbrowser
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parent
PORT = int(os.environ.get('CHAT_PORT', '8765'))
LAYOUT = ROOT / 'runtime' / 'layout.txt'
layout_lock = threading.Lock()
chat_lock = threading.Lock()
chat_messages = []
chat_sequence = 0
chat_state = {'revision':'', 'cards':[]}

def write_layout(rectangles, width, height):
    lines = ['1', f'{width} {height}', str(len(rectangles))]
    lines.extend(' '.join(f'{v:.7f}' for v in rectangle) for rectangle in rectangles)
    LAYOUT.parent.mkdir(exist_ok=True)
    with layout_lock:
        temporary = LAYOUT.with_suffix('.tmp')
        temporary.write_text('\n'.join(lines) + '\n', encoding='ascii')
        os.replace(temporary, LAYOUT)


class ChatHTTPServer(ThreadingHTTPServer):
    allow_reuse_address = False

class Handler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

    def do_GET(self):
        if self.path == '/health':
            self.send_json({'app': 'paper-twitch-chat', 'version': 2})
            return
        if self.path == '/api/chat':
            with chat_lock:
                messages = list(chat_messages)
            self.send_json(messages)
            return
        if self.path == '/api/state':
            with chat_lock:
                state = dict(chat_state)
            self.send_json(state)
            return
        super().do_GET()

    def do_POST(self):
        global chat_sequence, chat_state
        if self.path not in ('/api/layout', '/api/chat', '/api/state'):
            self.send_error(404)
            return
        expected = f'http://{self.headers.get("Host", "")}'
        if self.headers.get('Origin') not in (expected, None) or self.headers.get('X-Chat-Layout') != '1':
            self.send_error(403)
            return
        try:
            size = int(self.headers.get('Content-Length', '0'))
            if not 0 < size <= 100000:
                raise ValueError('size')
            data = json.loads(self.rfile.read(size))
            if self.path == '/api/state':
                cards = data['cards']
                if not isinstance(cards, list) or len(cards) > 16:
                    raise ValueError('cards')
                for card in cards:
                    for key, limit in [('user',100),('text',2000),('badges',1000),('id',200)]:
                        if not isinstance(card.get(key, ''), str) or len(card.get(key, '')) > limit:
                            raise ValueError('card')
                    badge_width = card.get('badgeWidth', 0)
                    if not isinstance(badge_width, (int, float)) or not math.isfinite(badge_width) or not 0 <= badge_width <= 16384:
                        raise ValueError('badgeWidth')
                    if len(card['rect']) != 4 or not all(isinstance(v,(int,float)) and math.isfinite(v) and 0 <= v <= 1 for v in card['rect']):
                        raise ValueError('rect')
                revision = str(data['revision'])[:100]
                with chat_lock:
                    chat_state = {'revision':revision,'cards':cards}
                self.send_json({'ok':True})
                return
            if self.path == '/api/chat':
                message = {}
                for key, limit in [('user',100),('text',2000),('badges',1000),('id',200)]:
                    value = data.get(key, '')
                    if not isinstance(value, str) or len(value) > limit:
                        raise ValueError('message')
                    message[key] = value
                with chat_lock:
                    chat_sequence += 1
                    message['seq'] = chat_sequence
                    chat_messages.append(message)
                    del chat_messages[:-16]
                self.send_json({'ok':True})
                return
            width, height = int(data['width']), int(data['height'])
            if not (1 <= width <= 16384 and 1 <= height <= 16384):
                raise ValueError('viewport')
            if not isinstance(data['rects'], list) or len(data['rects']) > 16:
                raise ValueError('rects')
            rects = []
            for rect in data['rects']:
                if len(rect) != 4:
                    raise ValueError('rectangle')
                values = [float(v) for v in rect]
                if not all(math.isfinite(v) and 0 <= v <= 1 for v in values):
                    raise ValueError('range')
                rects.append(values)
            write_layout(rects, width, height)
        except (ValueError, KeyError, TypeError, OSError):
            self.send_error(400)
            return
        self.send_json({'ok': True})

    def send_json(self, data):
        body = json.dumps(data).encode('utf-8')
        self.send_response(200)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

if __name__ == '__main__':
    address = f'http://127.0.0.1:{PORT}'
    try:
        server = ChatHTTPServer(('127.0.0.1', PORT), partial(Handler, directory=str(ROOT)))
    except OSError:
        try:
            with urlopen(address + '/health', timeout=2) as response:
                existing = json.load(response)
            if existing.get('app') == 'paper-twitch-chat':
                webbrowser.open(address + '/index.html')
                raise SystemExit(0)
        except (OSError, ValueError):
            pass
        print(f'Port {PORT} is occupied by another server. Close the old start.bat window, then retry.')
        input('Press Enter to close...')
        raise SystemExit(1)
    webbrowser.open(address + '/index.html')
    print(f'Paper chat: {address}/index.html\nKeep this window open while using OBS.')
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        server.server_close()
