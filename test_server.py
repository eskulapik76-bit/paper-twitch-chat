import json
import threading
import tempfile
from pathlib import Path
import unittest
from functools import partial
from http.server import ThreadingHTTPServer
from urllib.error import HTTPError
from urllib.request import Request, urlopen

import server

class LayoutTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.temporary = tempfile.TemporaryDirectory()
        cls.old_layout = server.LAYOUT
        server.LAYOUT = Path(cls.temporary.name) / 'layout.txt'
        cls.http = ThreadingHTTPServer(('127.0.0.1', 0), partial(server.Handler, directory=str(server.ROOT)))
        cls.address = f'http://127.0.0.1:{cls.http.server_port}'
        threading.Thread(target=cls.http.serve_forever, daemon=True).start()

    @classmethod
    def tearDownClass(cls):
        cls.http.shutdown()
        cls.http.server_close()
        server.LAYOUT = cls.old_layout
        cls.temporary.cleanup()

    def request(self, data, origin=None):
        headers = {'Content-Type':'application/json', 'X-Chat-Layout':'1', 'Origin':origin or self.address}
        return urlopen(Request(self.address + '/api/layout', data=json.dumps(data).encode(), headers=headers))

    def test_valid_layout(self):
        with self.request({'width':500, 'height':700, 'rects':[[0.1,0.7,0.8,0.2]]}) as response:
            self.assertEqual(response.status, 200)
        lines = server.LAYOUT.read_text().splitlines()
        self.assertEqual(lines[:3], ['1', '500 700', '1'])

    def test_reject_external_origin(self):
        with self.assertRaises(HTTPError) as error:
            self.request({'width':500,'height':700,'rects':[]}, 'https://example.com')
        self.assertEqual(error.exception.code, 403)

    def test_chat_bridge(self):
        message = {'user':'tester','text':'White on black','badges':'vip/1','id':'test'}
        request = Request(self.address + '/api/chat', data=json.dumps(message).encode(), headers={
            'Content-Type':'application/json','X-Chat-Layout':'1','Origin':self.address,
        })
        with urlopen(request) as response:
            self.assertEqual(response.status, 200)
        with urlopen(self.address + '/api/chat') as response:
            messages = json.load(response)
        self.assertEqual(messages[-1]['text'], message['text'])
        self.assertGreater(messages[-1]['seq'], 0)

    def post_state(self, cards, revision='test-state'):
        return urlopen(Request(self.address + '/api/state', data=json.dumps({'revision':revision,'cards':cards}).encode(), headers={
            'Content-Type':'application/json','X-Chat-Layout':'1','Origin':self.address,
        }))

    def test_state_snapshot_and_clear(self):
        cards = [{'user':'tester','text':'Adaptive text','badges':'vip/1','id':'one','rect':[0.1,0.7,0.8,0.2]}]
        with self.post_state(cards):
            pass
        with urlopen(self.address + '/api/state') as response:
            self.assertEqual(json.load(response), {'revision':'test-state','cards':cards})
        with self.post_state([], 'cleared'):
            pass
        with urlopen(self.address + '/api/state') as response:
            self.assertEqual(json.load(response), {'revision':'cleared','cards':[]})

    def test_state_rejects_invalid_coordinates(self):
        with self.assertRaises(HTTPError) as error:
            self.post_state([{'user':'tester','text':'bad','rect':[0,0,float('nan'),1]}])
        self.assertEqual(error.exception.code, 400)

    def test_state_rejects_too_many_cards(self):
        with self.assertRaises(HTTPError) as error:
            self.post_state([{'rect':[0,0,1,1]}] * 17)
        self.assertEqual(error.exception.code, 400)

    def test_reject_invalid_rectangle(self):
        with self.assertRaises(HTTPError) as error:
            self.request({'width':500,'height':700,'rects':[[0,0,float('nan'),1]]})
        self.assertEqual(error.exception.code, 400)

if __name__ == '__main__':
    unittest.main()
