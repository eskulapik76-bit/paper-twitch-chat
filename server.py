import json
import webbrowser
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parent
PORT = 8765

class Handler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

    def do_GET(self):
        if self.path == '/health':
            self.send_json({'app': 'paper-twitch-chat', 'version': 2})
            return
        super().do_GET()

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
        server = ThreadingHTTPServer(('127.0.0.1', PORT), partial(Handler, directory=str(ROOT)))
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
