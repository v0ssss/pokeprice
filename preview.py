#!/usr/bin/env python3
"""Preview the site with accounts switched on, using a test database on this computer.

    python3 preview.py

Needs Docker and Node, both already in this codespace. It says which port to open from the Ports tab.
Emails aren't really sent: read them at /_mail on the same address.
Stop the preview with Ctrl+C, and the database with: npx supabase@3.8.0 stop
"""
import html, json, socket, subprocess, sys, time, urllib.error, urllib.request
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

HERE = Path(__file__).parent
CLI = ["npx", "--yes", "supabase@3.8.0"]
PASS_ON = {"authorization", "apikey", "content-type", "accept", "prefer", "x-client-info", "x-supabase-api-version", "content-profile", "accept-profile", "range"}


def database():
    ask = lambda: subprocess.run([*CLI, "status", "-o", "json"], cwd=HERE, capture_output=True, text=True)
    found = ask()
    if found.returncode:
        print("Starting the test database. The first time takes a few minutes.", flush=True)
        subprocess.run([*CLI, "start", "-x", "studio,storage-api,imgproxy,realtime,edge-runtime,logflare,vector,postgres-meta,supavisor"], cwd=HERE, check=True, stdout=subprocess.DEVNULL)
        time.sleep(15)  # the login service only picks up our email wording about 10 seconds after it starts
        found = ask()
    if found.returncode:
        sys.exit(found.stderr)
    return json.loads(found.stdout[found.stdout.index("{"):])


class Preview(SimpleHTTPRequestHandler):
    def __init__(self, *args, db, **more):
        self.db = db
        super().__init__(*args, directory=str(HERE / "docs"), **more)

    def answer(self, body, kind="text/html; charset=utf-8", status=200, extra=()):
        self.send_response(status)
        self.send_header("Content-Type", kind)
        for name, value in extra:
            self.send_header(name, value)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def pass_on(self):
        """/_api goes to the database, so the browser only ever talks to this one address."""
        size = int(self.headers.get("Content-Length") or 0)
        request = urllib.request.Request(self.db["API_URL"] + self.path.removeprefix("/_api"), method=self.command, data=self.rfile.read(size) if size else None,
                                         headers={k: v for k, v in self.headers.items() if k.lower() in PASS_ON})
        try:
            reply = urllib.request.urlopen(request, timeout=30)
        except urllib.error.HTTPError as error:
            reply = error
        except OSError:
            return self.answer(b'{"message": "The test database is not running"}', "application/json", 503)
        self.answer(reply.read(), reply.headers.get("Content-Type", "application/json"), reply.status,
                    [(k, v) for k, v in reply.headers.items() if k.lower() in ("x-supabase-api-version", "content-range", "retry-after")])  # the login library reads these

    def mail(self):
        get = lambda path: json.load(urllib.request.urlopen(self.db["MAILPIT_URL"] + "/api/v1/" + path, timeout=10))
        chosen = self.path.removeprefix("/_mail").strip("/")
        if chosen.isalnum() and chosen:
            return self.answer(get("message/" + chosen)["HTML"].encode())
        rows = "".join(f'<li><a href="/_mail/{m["ID"]}">{html.escape(m["Subject"])}</a> to {html.escape(m["To"][0]["Address"])}, {m["Created"][11:16]} UTC</li>' for m in get("messages?limit=50")["messages"])
        self.answer(f'<!doctype html><meta name="viewport" content="width=device-width"><title>Test emails</title><body style="font:18px/2 system-ui;margin:24px"><h1>Test emails</h1><p>Newest first. Refresh to see new ones.</p><ul>{rows or "<li>None yet</li>"}</ul>'.encode())

    def do_GET(self):
        if self.path.startswith("/_api/"):
            return self.pass_on()
        if self.path.startswith("/_mail"):
            return self.mail()
        if self.path.split("?")[0] == "/config.js":
            return self.answer(f"export const API = location.origin + '/_api';\nexport const KEY = {json.dumps(self.db['PUBLISHABLE_KEY'])};\n".encode(), "text/javascript")
        super().do_GET()

    def do_POST(self):
        self.pass_on() if self.path.startswith("/_api/") else self.answer(b"", status=404)

    do_PATCH = do_PUT = do_DELETE = do_POST

    def log_message(self, *args):
        pass


def free_port(first):
    """The plain preview may already be using the first one."""
    for port in range(first, first + 20):
        with socket.socket() as test:
            if test.connect_ex(("127.0.0.1", port)):  # nobody answered, so it's free
                return port
    sys.exit(f"Ports {first} to {first + 19} are all in use.")


if __name__ == "__main__":
    port = free_port(int(sys.argv[1]) if len(sys.argv) > 1 else 8000)
    server = ThreadingHTTPServer(("127.0.0.1", port), partial(Preview, db=database()))
    print(f"\nReady. Open port {port} from the Ports tab, or http://localhost:{port}\nTest emails: http://localhost:{port}/_mail\nCtrl+C stops it.", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
