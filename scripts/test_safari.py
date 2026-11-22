"""Serve the production build and run the flow in macOS Safari."""
import json
import subprocess
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Event, Thread
from urllib.parse import unquote, urlsplit

ROOT = Path(__file__).resolve().parents[1]
BUILD = ROOT / "build"
BASE = "/minesweeper-game/"
HARNESS = b"""<!doctype html>
<meta charset="utf-8"><title>Minesweeper Safari regression test</title>
<style>
body { font: 16px system-ui; margin: 16px; }
iframe { display: block; width: 100%; height: 780px; border: 1px solid #999; }
</style>
<h1>Minesweeper Safari regression test</h1><p role="status">Running...</p>
<div id="test-frame"></div><script type="module" src="/safari_flow.js"></script>
"""
CAPTURE = b"""<script>
window.addEventListener('error', event => parent.recordGameError(
  event.message || event.target.src || event.target.href || 'Resource failed to load'
), true);
window.addEventListener('unhandledrejection', event => parent.recordGameError(String(event.reason)));
</script>"""


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *_args):
        pass

    def respond(self, data, content_type, status=200):
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        path = unquote(urlsplit(self.path).path)
        if path == "/":
            self.respond(HARNESS, "text/html; charset=utf-8")
        elif path == "/safari_flow.js":
            self.respond((ROOT / "scripts" / "safari_flow.js").read_bytes(), "text/javascript")
        elif path == BASE:
            page = (BUILD / "index.html").read_bytes().replace(b"<head>", b"<head>" + CAPTURE, 1)
            self.respond(page, "text/html; charset=utf-8")
        elif path.startswith(BASE + "assets/"):
            asset = BUILD / "assets" / Path(path).name
            if asset.is_file() and asset.suffix in {".js", ".css"}:
                self.respond(asset.read_bytes(), "text/javascript" if asset.suffix == ".js" else "text/css")
            else:
                self.server.missing.append(path)
                self.send_error(404)
        else:
            self.send_error(404)

    def do_POST(self):
        if self.path != "/result" or self.headers.get("Origin") != self.server.origin:
            self.send_error(403)
            return
        data = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        print(data["message"], flush=True)
        self.respond(b"", "text/plain", 204)
        if "passed" in data:
            self.server.passed = data["passed"]
            self.server.done.set()


def main():
    if sys.platform != "darwin":
        sys.exit("This test requires macOS Safari.")
    if not (BUILD / "index.html").is_file():
        sys.exit("Run npm run build first.")

    with ThreadingHTTPServer(("127.0.0.1", 0), Handler) as server:
        server.origin = f"http://127.0.0.1:{server.server_port}"
        server.done = Event()
        server.passed = False
        server.missing = []
        Thread(target=server.serve_forever, daemon=True).start()
        try:
            subprocess.run(["open", "-a", "Safari", server.origin], check=True)
            print("Running the production build in Safari", flush=True)
            if not server.done.wait(75):
                print("Safari test timed out. Keep the test tab visible.", file=sys.stderr)
        finally:
            server.shutdown()
        if server.missing:
            print("Missing build assets:", ", ".join(server.missing), file=sys.stderr)
        return 0 if server.passed and not server.missing else 1


if __name__ == "__main__":
    sys.exit(main())
