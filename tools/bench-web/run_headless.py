"""Run the browser harness in headless Chrome and wait for it to finish (Phase 0, throwaway).

    python tools/bench-web/run_headless.py                                  # all sequences, all engines
    python tools/bench-web/run_headless.py --sequences static,slow --engines 8thwall

Headless, because a hidden/background tab gets no animation frames and MindAR's tfjs waits on them.
"""
import argparse
import os
import queue
import shutil
import subprocess
import sys
import tempfile
import threading
from http.server import ThreadingHTTPServer
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import server  # noqa: E402

CHROME_CANDIDATES = [
    os.environ.get("CHROME_PATH", ""),
    r"C:\Program Files\Google\Chrome\Application\chrome.exe",
    r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "google-chrome", "chromium",
]


def find_chrome():
    for c in CHROME_CANDIDATES:
        if c and (Path(c).exists() or shutil.which(c)):
            return c
    sys.exit("Chrome not found; set CHROME_PATH")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--sequences", default="")
    ap.add_argument("--engines", default="")
    ap.add_argument("--timeout", type=int, default=3600, help="seconds")
    ap.add_argument("--port", type=int, default=8767)
    ap.add_argument("--page", help="other page + query to run instead, e.g. 'live.html?target=...&auto=8thwall'")
    ap.add_argument("--fake-camera", help=".y4m/.mjpeg file Chrome plays as the camera")
    a = ap.parse_args()

    events = queue.Queue()

    def on_log(msg):
        print("[harness]", msg[:2000], flush=True)
        if msg.startswith(("DONE", "ERROR")):
            events.put(msg)

    server.log_hook = on_log
    server.Handler.log_message = lambda *args: None  # keep output to harness lines only
    httpd = ThreadingHTTPServer(("127.0.0.1", a.port), server.Handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()

    page = a.page or f"?auto&sequences={a.sequences}&engines={a.engines}"
    url = f"http://localhost:{a.port}/bench-web/{page}"
    camera = ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream",
              f"--use-file-for-fake-video-capture={a.fake_camera}"] if a.fake_camera else []
    with tempfile.TemporaryDirectory() as profile:  # fresh profile: never attaches to a running Chrome
        chrome = subprocess.Popen(
            [find_chrome(), "--headless=new", f"--user-data-dir={profile}", "--no-first-run",
             "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "--enable-unsafe-swiftshader",
             *camera, url],
            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        try:
            result = events.get(timeout=a.timeout)
        except queue.Empty:
            result = "ERROR timeout"
        finally:
            chrome.kill()
            chrome.wait()
    httpd.shutdown()
    sys.exit(0 if result.startswith("DONE") else 1)
