"""Local server for the browser benchmark harness (Phase 0, throwaway).

Serves tools/ statically and saves engine predictions next to the ground truth:
    POST /api/pred?seq=<sequence>&engine=<engine>  ->  tools/phase0/out/<sequence>/pred-<engine>.json

    python tools/bench-web/server.py        # then open http://localhost:8766/bench-web/
"""
import json
import re
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

TOOLS = Path(__file__).resolve().parent.parent
OUT = TOOLS / "phase0" / "out"
SAFE = re.compile(r"^[A-Za-z0-9_-]{1,64}$")  # sequence/engine names become file names
MAX_BODY = 20_000_000
PORT = 8766
log_hook = lambda msg: print("[harness]", msg, flush=True)  # run_headless.py replaces this


class Handler(SimpleHTTPRequestHandler):
    # Windows may map .js to text/plain via the registry, which breaks ES modules.
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript", ".mp4": "video/mp4", ".json": "application/json"}

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(TOOLS), **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def do_GET(self):
        if self.path == "/api/sequences":
            seqs = sorted(p.name for p in OUT.iterdir() if (p / "gt.json").exists()) if OUT.exists() else []
            return self._json(seqs)
        super().do_GET()

    def do_POST(self):
        url = urlparse(self.path)
        if url.path == "/api/log":  # progress/errors from headless runs
            n = min(int(self.headers.get("Content-Length", 0)), 100_000)
            log_hook(self.rfile.read(n).decode(errors="replace"))
            return self._json({"ok": True})
        q = parse_qs(url.query)
        seq, engine = q.get("seq", [""])[0], q.get("engine", [""])[0]
        if url.path != "/api/pred" or not SAFE.match(seq) or not SAFE.match(engine) or not (OUT / seq / "gt.json").exists():
            return self.send_error(400, "bad seq/engine")
        n = int(self.headers.get("Content-Length", 0))
        if not 0 < n <= MAX_BODY:
            return self.send_error(413)
        try:
            data = json.loads(self.rfile.read(n))
            assert isinstance(data.get("frames"), list)
        except (ValueError, AssertionError):
            return self.send_error(400, "body must be JSON with a frames list")
        (OUT / seq / f"pred-{engine}.json").write_text(json.dumps(data))
        self._json({"ok": True})

    def _json(self, obj):
        body = json.dumps(obj).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


if __name__ == "__main__":
    print(f"Serving {TOOLS} on http://localhost:{PORT}/bench-web/")
    ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()
