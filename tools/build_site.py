"""Copy the phone test pages into site/ for upload to a static host (Netlify, Cloudflare Pages, GitHub Pages).

Only the static pages go in: no dataset, no Python servers. Relative paths are kept, so imports still resolve.
Usage: python tools/build_site.py   ->  site/
"""
import pathlib, shutil

ROOT = pathlib.Path(__file__).resolve().parent.parent
TOOLS, OUT = ROOT / "tools", ROOT / "site"
FILES = ["bench-web/live.html", "bench-web/mindar.js", "bench-web/eighthwall.js", "device-probe/index.html"]

INDEX = """<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>FrameAR phone tests</title>
<style>body{font:18px system-ui;margin:2em auto;max-width:32em;padding:0 1em}a{display:block;margin:1em 0}</style>
<h1>FrameAR phone tests</h1>
<a href="bench-web/live.html">1. Tracking test (live camera)</a>
<a href="device-probe/index.html">2. Device check</a>
<p>Each page has a download button at the end. Send the downloaded file back.</p>
"""

if OUT.exists():
    shutil.rmtree(OUT)
for f in FILES:
    (OUT / f).parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(TOOLS / f, OUT / f)
(OUT / "index.html").write_text(INDEX, encoding="utf-8")

built = sorted(p.relative_to(OUT).as_posix() for p in OUT.rglob("*") if p.is_file())
assert built == sorted(FILES + ["index.html"]), built
print("built", OUT, "\n  " + "\n  ".join(built))
