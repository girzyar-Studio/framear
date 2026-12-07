# Browser benchmark harness (Phase 0, throwaway)

Plays the synthetic sequences from `tools/phase0/out` frame by frame into browser tracking engines and saves `pred-<engine>.json` next to each `gt.json`.

Engines: `mindar-raw`, `mindar-default`, `mindar-tuned` (MindAR 1.2.5) and `8thwall` (`@8thwall/engine` 0.1.0, MIT). Both load from jsDelivr, so an internet connection is needed.

```powershell
python tools/phase0/synth.py --out tools/phase0/out          # once: generate the dataset
python tools/bench-web/run_headless.py                         # all sequences x all engines, ~3 min
python tools/bench-web/run_headless.py --sequences slow,tilt --engines 8thwall
python tools/phase0/score.py --all tools/phase0/out           # results table
```

`run_headless.py` starts the server, runs Chrome headless with a throwaway profile, waits for the run to finish and exits non-zero on error. Set `CHROME_PATH` if Chrome is not in the default place.

To watch it instead: `python tools/bench-web/server.py`, open http://localhost:8766/bench-web/ and press **Run selected**. Keep the tab visible — a hidden tab gets no animation frames and MindAR stalls.

## Live phone comparison (`live.html`)

Runs one engine at a time on the phone camera against a printed photo and measures engine FPS, ms/frame, % of frames tracked, losses and shake.

1. On the computer: `python tools/serve_lan.py` (first run: allow Python through Windows Firewall on **private** networks). It prints an `https://<ip>:8443/...` link. Phone and computer must be on the same Wi-Fi.
2. On the phone: open the link, accept the certificate warning once (self-signed): Android Chrome *Advanced → Proceed*, iPhone Safari *Show Details → visit this website*.
3. Pick the photo you printed. Landscape photos are rotated to portrait internally (both engines need the same 3:4 reference); the preview shows what the engines look for.
4. For each engine: **Start** → point at the print → rest the phone on something → **Still test 5 s** → hold it and move slowly around the print → **Moving test 10 s** → **Stop**.
5. Repeat for each engine, then **Download results** and keep the JSON (one file per phone/browser).

Read the numbers: *jitter px* in the still test = shake (lower is better); in the moving test it includes real motion, so compare *tracked* and *losses* there. *engine fps* below the camera's ~30 fps means the engine can't keep up on that phone.

Alternative to the LAN server: any HTTPS static host (e.g. GitHub Pages) serving `tools/`.

Automated check with Chrome's fake camera (no phone):
```powershell
python tools/bench-web/run_headless.py --fake-camera static.y4m --page "live.html?target=../phase0/out/static/target.png&auto=8thwall&test=still"
```
(make the `.y4m` with `ffmpeg -framerate 30 -i tools/phase0/out/static/frames/%04d.jpg -pix_fmt yuv420p static.y4m`).

## Files
- `live.html` — live phone comparison (above).
- `index.html` — harness: loads frames, steps each engine, posts predictions.
- `mindar.js` — replays MindAR's own per-frame loop using its internal methods (pinned to 1.2.5).
- `eighthwall.js` — custom frame source + manual stepping for 8th Wall; credits each pose to the frame it came from (1-frame pipeline latency, measured).
- `server.py` — static server + `POST /api/pred` (validated names, size limit) + `POST /api/log`.
- `run_headless.py` — one-command runner (optionally with a fake camera file and another page).
- `../serve_lan.py` — HTTPS static server for phones on the same Wi-Fi (read-only, fresh self-signed cert per run).

## Public test site (for testers not on your Wi-Fi)

`python tools/build_site.py` copies only the static test pages into `site/` (git-ignored, ~40 KB): `index.html`, `bench-web/live.html` + its two modules, `device-probe/index.html`. No dataset, no servers. Upload that folder to any static HTTPS host (Netlify drag-and-drop, Cloudflare Pages "upload assets", GitHub Pages). Re-run the script and re-upload after changing the pages.

Verified: the folder loads with no console errors from a plain static server (`python -m http.server`). Not yet verified on a real public host or a remote phone. The `/api/log` call in `live.html` fails harmlessly there; testers send back the downloaded JSON instead.
