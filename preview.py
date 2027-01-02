#!/usr/bin/env python3
"""Preview the site on this computer, the way Cloudflare shows it, with today's live prices.

    python3 preview.py              with accounts switched on, using a test database. Needs Docker and Node
    python3 preview.py --simple     without accounts. Needs Node or VS Code, nothing else

A codespace has all of them already. It says which address to open, or which port in the Ports tab.
Emails aren't really sent: read them at /_mail on the same address, where you can also pretend prices changed. Phone notifications are: turn them on
under Alerts and emails, and that page's buttons make one pop up on this computer.
Stop the preview with Ctrl+C, and the database with: npx supabase@3.8.0 stop
"""
import atexit, html, http.client, json, os, pathlib, shutil, socket, subprocess, sys, tempfile, threading, time, urllib.error, urllib.parse, urllib.request
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

HERE = Path(__file__).parent
CLI = ["npx", "--yes", "supabase@3.8.0"]
PRETEND = {"real": "Check today's real prices", "fell": "Prices fell 15%", "rose": "Prices rose 15%", "sold": "Everything sold out", "back": "Everything is back in stock", "summary": "It's Sunday, 7 am"}
PASS_ON = {"authorization", "apikey", "content-type", "accept", "prefer", "x-client-info", "x-supabase-api-version", "content-profile", "accept-profile", "range"}


def node():
    """Node itself, or the one inside VS Code, with the settings it needs."""
    windows = pathlib.Path(os.environ.get("LOCALAPPDATA", "")) / "Programs/Microsoft VS Code/Code.exe"
    found = shutil.which("node") or (str(windows) if windows.exists() else None)
    return (found, {**os.environ, "ELECTRON_RUN_AS_NODE": "1"}) if found else sys.exit("This needs Node. Get it from https://nodejs.org, or run this in a codespace.")


def show(lines):
    for line in lines:
        print(line, end="", flush=True)


def site(port, db=None):
    """Starts cloudflare/preview.mjs, which makes the pages, and waits until it's ready. After that it prints what the visitor counts add."""
    program, env = node()
    if db:
        env = {**env, "TEST_API": db["API_URL"], "TEST_KEY": db["PUBLISHABLE_KEY"]}
    started = subprocess.Popen([program, "cloudflare/preview.mjs", str(port)], cwd=HERE, env=env, stdout=subprocess.PIPE, text=True, encoding="utf8")
    atexit.register(started.terminate)
    for line in started.stdout:
        if line.startswith("Ready"):
            threading.Thread(target=show, args=[started.stdout], daemon=True).start()
            return started
    sys.exit("The site didn't start. The reason is above.")


def phone_keys():
    """A pair of keys for phone notifications, only for previews on this computer. Kept outside the project, so a browser that turned them on still gets them next time."""
    kept = Path(tempfile.gettempdir()) / "pokeprice-preview-keys.json"
    if not kept.exists():
        program, env = node()
        made = subprocess.run([program, "alerts/keys.mjs"], cwd=HERE, env=env, capture_output=True, text=True, check=True)
        kept.write_text(json.dumps({"PUSH_PRIVATE_KEY": made.stdout, "PUSH_KEY": made.stderr.strip().rpartition("=")[2]}))
    return json.loads(kept.read_text())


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
    subprocess.run([*CLI, "migration", "up"], cwd=HERE, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)  # adds any new tables, and keeps what's there
    return {**json.loads(found.stdout[found.stdout.index("{"):]), **phone_keys()}


class Server(ThreadingHTTPServer):
    request_queue_size = 64  # a page asks for a dozen files at once, and with the usual 5 some are refused


class Preview(SimpleHTTPRequestHandler):
    def __init__(self, *args, db, pages, **more):
        self.db, self.pages = db, pages
        super().__init__(*args, **more)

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
        buttons = "".join(f'<button name="what" value="{k}" style="font:inherit;min-height:44px;padding:0 16px;margin:0 8px 8px 0">{v}</button>' for k, v in PRETEND.items())
        self.answer(f"""<!doctype html><meta name="viewport" content="width=device-width"><title>Test emails</title><body style="font:18px/1.6 system-ui;margin:24px;max-width:44em">
<h1>Test emails</h1><p>Newest first. Refresh to see new ones. <a href="/">Back to the site</a></p><ul style="line-height:2.4">{rows or "<li>None yet</li>"}</ul>
<h2>Pretend something changed</h2><p>Runs the alert emails on the test database with made-up prices. Watch something first, then press "Check today's real prices" once so there's something to compare with. The site itself keeps showing real prices.</p>
<form method="post" action="/_mail/pretend"><input type="hidden" name="site">{buttons}</form><p id="wait" hidden>One moment...</p>
<script>const f = document.forms[0]; f.site.value = location.origin + "/"; f.onsubmit = () => {{ document.getElementById("wait").hidden = false; }};</script>""".encode())

    def pretend(self):
        form = urllib.parse.parse_qs(self.rfile.read(int(self.headers.get("Content-Length") or 0)).decode())
        what, site = form.get("what", [""])[0], form.get("site", [""])[0]
        if what not in PRETEND:
            return self.answer(b"", status=400)
        program, env = node()
        done = subprocess.run([program, "alerts/pretend.mjs", what], cwd=HERE, capture_output=True, text=True, encoding="utf8", timeout=120, env={
            **env, "SUPABASE_URL": self.db["API_URL"], "SUPABASE_SECRET_KEY": self.db["SECRET_KEY"], "TEST_MAILBOX": self.db["MAILPIT_URL"], "ALERTS_SITE": site, "PUSH_PRIVATE_KEY": self.db["PUSH_PRIVATE_KEY"]})
        self.answer(f"""<!doctype html><meta name="viewport" content="width=device-width"><title>Done</title><body style="font:18px/1.6 system-ui;margin:24px"><h1>{PRETEND[what]}</h1>
<pre style="white-space:pre-wrap">{html.escape(done.stdout + done.stderr)}</pre><p><a href="/_mail">See the emails</a></p>""".encode())

    def do_GET(self):
        if self.path.startswith("/_api/"):
            return self.pass_on()
        if self.path.startswith("/_mail"):
            return self.mail()
        if self.path.split("?")[0] == "/config.js":
            return self.answer(f"export const API = location.origin + '/_api';\nexport const KEY = {json.dumps(self.db['PUBLISHABLE_KEY'])};\nexport const ALERTS = 'on';\nexport const COUNTS = 'on';\nexport const PUSH_KEY = {json.dumps(self.db['PUSH_KEY'])};\nexport const PRICES = '/prices/';\nexport const FILES = {{}};\n".encode(), "text/javascript")
        self.page()

    def page(self, sent=None):
        """Everything else comes from cloudflare/preview.mjs."""
        ask = http.client.HTTPConnection("127.0.0.1", self.pages, timeout=30)
        ask.request(self.command, self.path, sent, {k: self.headers[k] for k in ("Host", "Origin", "User-Agent") if self.headers[k]})
        reply = ask.getresponse()
        self.answer(reply.read(), reply.headers.get("Content-Type", "text/html"), reply.status, [("Location", reply.headers["Location"])] if reply.headers["Location"] else [])

    def do_POST(self):
        if self.path == "/_mail/pretend":
            return self.pretend()
        if self.path in ("/count", "/wrong-match"):
            return self.page(self.rfile.read(int(self.headers.get("Content-Length") or 0)))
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
    simple, numbers = "--simple" in sys.argv, [a for a in sys.argv[1:] if a.isdigit()]
    port = free_port(int(numbers[0]) if numbers else 8000)
    print("Loading today's prices...", flush=True)
    if simple:
        running = site(port)
        print(f"\nReady. Open http://localhost:{port}, or port {port} from the Ports tab.\nCtrl+C stops it.", flush=True)
        try:
            sys.exit(running.wait())
        except KeyboardInterrupt:
            sys.exit()
    pages, db = free_port(port + 1), database()
    site(pages, db)
    server = Server(("127.0.0.1", port), partial(Preview, db=db, pages=pages))
    print(f"\nReady. Open port {port} from the Ports tab, or http://localhost:{port}\nTest emails: http://localhost:{port}/_mail\nCtrl+C stops it.", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
