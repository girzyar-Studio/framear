"""Summarise live.html result files, separating fast shake from slow hand drift.

jitterPx in the file is RMS frame-to-frame corner motion, so a phone held in the hand inflates it.
Here 'shake' = RMS of corners minus a centred 7-frame moving average (fast wobble only);
'drift' = how far that smoothed path travels (slow hand motion). Units: engine pixels.
Usage: python tools/bench-web/analyze_live.py FILE.json [...]
"""
import json, sys
import numpy as np

W = 7  # frames in the smoothing window (~0.23 s at 30 fps)

def split(corners):
    c = np.asarray(corners, float).reshape(len(corners), 8)
    k = np.ones(W) / W
    smooth = np.stack([np.convolve(c[:, i], k, mode="valid") for i in range(8)], 1)
    h = W // 2
    resid = c[h:len(c) - h] - smooth
    shake = float(np.sqrt((resid.reshape(-1, 4, 2) ** 2).sum(2).mean()))
    path = np.linalg.norm(np.diff(smooth.reshape(-1, 4, 2).mean(1), axis=0), axis=1).sum()
    return shake, float(path)

def selftest():
    t = np.arange(150)
    base = np.array([[0, 0], [100, 0], [100, 100], [0, 100]], float)
    still = [base + np.random.default_rng(0).normal(0, 1, (4, 2)) * 0 for _ in t]
    assert split(still)[0] < 1e-9 and split(still)[1] < 1e-9
    drift = [base + [i * 0.5, 0] for i in t]  # pure slow motion: no shake, path ~ 0.5 px/frame
    s, p = split(drift)
    assert s < 1e-6 and abs(p - 0.5 * (150 - W)) < 1e-6, (s, p)

if __name__ == "__main__":
    selftest()
    print(f"{'file':28} {'engine':15} {'test':7} {'fps':>5} {'ms':>5} {'busy':>5} {'trk%':>5} {'loss':>4} {'jit(file)':>9} {'shake':>6} {'drift':>6}")
    for f in sys.argv[1:]:
        d = json.load(open(f, encoding="utf-8"))
        for r in d["results"]:
            fr = [x["corners"] for x in r.get("frames", []) if x.get("corners")]
            s, p = split(fr) if len(fr) > W else (float("nan"),) * 2
            print(f"{f.split(chr(92))[-1][-28:]:28} {r['engine']:15} {r['test']:7} {r['engineFps']:5} {r['msMean']:5} "
                  f"{r.get('busyMsMean', '-'):>5} {r['trackedPct']:5} {r['losses']:4} {str(r.get('jitterPx')):>9} {s:6.2f} {p:6.0f}")
