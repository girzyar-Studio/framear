# Phase 0 research tools (throwaway)

Measurement tooling for the tracking-engine decision. Not product code; Phase 2 replaces it with `apps/bench`.

Requires Python 3.11+ with `opencv-python` and `numpy` (`pip install -r requirements.txt`).

```powershell
cd tools/phase0
python synth.py --out out             # ~1 min: 10 sequences -> out/<seq>/frames/*.jpg + gt.json + target images
python score.py --all out             # table of every pred-*.json (browser engines: see tools/bench-web)
python score.py --selftest            # checks the scorer itself
python baseline_tracker.py --data out # runs the ORB+LK baseline on every sequence and prints the metrics table
python score.py out/slow/gt.json out/slow/pred-baseline.json   # score one prediction file
```

Any engine can be scored by writing `pred-<engine>.json` next to `gt.json`:
`{"engine": "...", "frames": [{"corners": [[x,y]x4] | null, "ms": 1.2}, ...]}` — corners in order TL, TR, BR, BL of the target image. See `docs/testing/metrics.md`.

`out/` is generated and git-ignored.
