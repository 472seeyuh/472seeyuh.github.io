#!/usr/bin/env python3
"""Preview the site on this computer:  python3 tools/serve.py [port]

Like python's own http.server, but it can take a page's worth of requests at
once without dropping any, and it tells the browser not to keep copies, so a
reload always shows the latest files.
"""
import functools, http.server, pathlib, sys

class Handler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

class Server(http.server.ThreadingHTTPServer):
    request_queue_size = 128

port = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
root = pathlib.Path(__file__).resolve().parent.parent
print(f'http://localhost:{port}', flush=True)
try:
    Server(('127.0.0.1', port), functools.partial(Handler, directory=str(root))).serve_forever()
except KeyboardInterrupt:
    pass
