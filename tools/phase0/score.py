"""Score any tracker's corner predictions against ground truth. Definitions: docs/testing/metrics.md.

    python score.py out/slow/gt.json out/slow/pred-baseline.json
    python score.py --selftest
"""
import argparse
import json
from pathlib import Path

import numpy as np

ACCURATE = 0.03   # error < 3 % of on-screen diagonal counts as accurate
JUMP = 0.05       # error change > 5 % of diagonal between frames is a jump
WRONG = 0.10      # error > 10 % of diagonal is a wrong pose
FLICKER_MAX = 3   # gaps up to this many frames count as flicker
HIDDEN_MIN = 5    # target must be hidden this many frames for a "recovery"


def score(gt, pred):
    g, p = gt["frames"], pred["frames"]
    assert len(g) == len(p), f"frame count mismatch: gt {len(g)} vs pred {len(p)}"
    dt = 1000 / gt["fps"]
    n = len(g)
    vis = np.array([f["visible"] for f in g])
    has = np.array([f["corners"] is not None for f in p])
    G = np.array([f["corners"] for f in g], float)
    P = np.array([f["corners"] if f["corners"] is not None else [[np.nan] * 2] * 4 for f in p], float)
    diag = (np.linalg.norm(G[:, 2] - G[:, 0], axis=1) + np.linalg.norm(G[:, 3] - G[:, 1], axis=1)) / 2
    E = P - G                                    # per-corner error vectors
    err_px = np.linalg.norm(E, axis=2).mean(1)   # mean corner error per frame
    err = err_px / diag
    ok = vis & has
    accurate = ok & (err < ACCURATE)

    pair = ok[1:] & ok[:-1]
    dE = np.linalg.norm(E[1:] - E[:-1], axis=2)  # per-corner error change
    jitter = float(np.sqrt((dE[pair] ** 2).mean())) if pair.any() else float("nan")
    jumps = int((dE.max(1)[pair] / diag[1:][pair] > JUMP).sum())

    losses = int((vis[1:] & vis[:-1] & has[:-1] & ~has[1:]).sum())
    flicker, i = 0, 0
    while i < n:
        if not has[i] and i > 0 and has[i - 1]:
            j = i
            while j < n and not has[j]:
                j += 1
            if j < n and j - i <= FLICKER_MAX and vis[i:j].all():
                flicker += 1
            i = j
        else:
            i += 1

    first_vis = int(np.argmax(vis)) if vis.any() else None
    first_acc = int(np.argmax(accurate)) if accurate.any() else None
    t_detect = (first_acc - first_vis) * dt if first_vis is not None and first_acc is not None else float("nan")

    recover, hidden, seen = [], 0, False
    for k in range(n):
        if not vis[k]:
            hidden += 1
            continue
        if seen and hidden >= HIDDEN_MIN:  # visible again after a gap; first appearance is t_detect
            later = np.nonzero(accurate[k:])[0]
            recover.append(later[0] * dt if len(later) else float("nan"))
        hidden, seen = 0, True

    # Drift: longest continuous tracked run, last quarter vs first quarter.
    best, start = (0, 0), None
    for k in range(n + 1):
        if k < n and ok[k]:
            start = k if start is None else start
        elif start is not None:
            best = max(best, (k - start, start))
            start = None
    drift = float("nan")
    if best[0] >= 8:
        q, s = best[0] // 4, best[1]
        drift = float(err[s + best[0] - q: s + best[0]].mean() - err[s: s + q].mean()) * 100

    ms = [f["ms"] for f in p if f.get("ms") is not None]
    nv = max(int(vis.sum()), 1)
    return {
        "tracked": float(ok.sum() / nv),
        "accurate": float(accurate.sum() / nv),
        "err_mean_px": float(np.nanmean(err_px[ok])) if ok.any() else float("nan"),
        "err_p95_pct": float(np.nanpercentile(err[ok] * 100, 95)) if ok.any() else float("nan"),
        "jitter_px": jitter,
        "jumps": jumps,
        "wrong": float((has & (np.nan_to_num(err, nan=1.0) > WRONG)).sum() / max(int(has.sum()), 1)),
        "drift_pct": drift,
        "losses": losses,
        "flicker": flicker,
        "t_detect_ms": t_detect,
        "t_recover_ms": float(np.mean(recover)) if recover else float("nan"),
        "ms_mean": float(np.mean(ms)) if ms else float("nan"),
        "ms_p95": float(np.percentile(ms, 95)) if ms else float("nan"),
    }


SHAKE_WINDOW = 7  # frames; same smoothing as the Phase 0 phone analysis (tools/bench-web/analyze_live.py)


def score_real(clip, pred):
    """Real footage has no exact answers: how often and how steadily the target is held.
    shake_px = RMS distance of the corners from their centred 7-frame moving average, over every
    continuous tracked run of at least 7 frames (slow hand motion is averaged out, fast wobble is not)."""
    p = pred["frames"]
    assert len(p) == clip["frames"], f"frame count mismatch: clip {clip['frames']} vs pred {len(p)}"
    has = np.array([f["corners"] is not None for f in p])
    resid, k = [], 0
    while k < len(p):
        if not has[k]:
            k += 1
            continue
        j = k
        while j < len(p) and has[j]:
            j += 1
        if j - k >= SHAKE_WINDOW:
            c = np.array([f["corners"] for f in p[k:j]], float).reshape(j - k, 8)
            smooth = np.stack([np.convolve(c[:, i], np.ones(SHAKE_WINDOW) / SHAKE_WINDOW, "valid") for i in range(8)], 1)
            h = SHAKE_WINDOW // 2
            resid.append((c[h:len(c) - h] - smooth).reshape(-1, 4, 2))
        k = j
    ms = [f["ms"] for f in p if f.get("ms") is not None]
    return {
        "tracked": float(has.mean()),
        "losses": int((has[:-1] & ~has[1:]).sum()),
        "t_first_ms": float(np.argmax(has) * 1000 / clip["fps"]) if has.any() else float("nan"),
        "shake_px": float(np.sqrt((np.concatenate(resid) ** 2).sum(2).mean())) if resid else float("nan"),
        "ms_mean": float(np.mean(ms)) if ms else float("nan"),
    }


def lag(gt, pred, max_shift=3):
    """Median corner error of pred[i + s] vs gt[i] for each shift s. Correct frame alignment: best s == 0."""
    G = [f["corners"] for f in gt["frames"]]
    P = [f["corners"] for f in pred["frames"]]
    out = {}
    for s in range(-max_shift, max_shift + 1):
        e = [np.linalg.norm(np.subtract(P[i + s], G[i]), axis=1).mean()
             for i in range(len(G)) if 0 <= i + s < len(P) and P[i + s] is not None and G[i] is not None]
        out[s] = float(np.median(e)) if e else float("nan")
    return out


def selftest():
    rng = np.random.default_rng(0)
    base = np.array([[100, 100], [300, 100], [300, 400], [100, 400]], float)
    frames = [{"corners": (base + [k, 0]).tolist(), "visible": 10 <= k < 50 or k >= 60} for k in range(80)]
    gt = {"fps": 30, "frames": frames}
    perfect = score(gt, {"frames": [{"corners": f["corners"]} for f in frames]})
    assert perfect["accurate"] == 1 and perfect["err_mean_px"] == 0 and perfect["jitter_px"] == 0, perfect
    assert perfect["t_detect_ms"] == 0 and perfect["losses"] == 0 and perfect["t_recover_ms"] == 0, perfect
    shaky = score(gt, {"frames": [{"corners": (np.array(f["corners"]) + rng.normal(0, 2, (4, 2))).tolist()} for f in frames]})
    assert 2 < shaky["jitter_px"] < 5 and shaky["jumps"] == 0, shaky  # sqrt(2)*2*sqrt(2) ~= 2.8 px expected
    empty = score(gt, {"frames": [{"corners": None}] * 80})
    assert empty["tracked"] == 0 and empty["losses"] == 0, empty
    gappy = [{"corners": f["corners"] if k not in (20, 21, 30) else None} for k, f in enumerate(frames)]
    g = score(gt, {"frames": gappy})
    assert g["flicker"] == 2 and g["losses"] == 2, g
    late = [{"corners": f["corners"] if k >= 66 else None} for k, f in enumerate(frames)]
    assert abs(score(gt, {"frames": late})["t_recover_ms"] - 200) < 1e-6  # visible again at 60, found at 66
    behind = [{"corners": frames[max(k - 1, 0)]["corners"]} for k in range(80)]  # each pose one frame late
    lg = lag(gt, {"frames": behind})
    assert min(lg, key=lg.get) == 1 and lg[1] == 0, lg
    clip = {"fps": 30, "frames": 80}
    moving = [{"corners": (base + [k * 0.5, 0]).tolist() if k not in (40, 41) else None} for k in range(80)]
    r = score_real(clip, {"frames": moving})  # smooth motion, one 2-frame gap: no shake, one loss
    assert r["tracked"] == 78 / 80 and r["losses"] == 1 and r["t_first_ms"] == 0 and r["shake_px"] < 1e-9, r
    wobble = [{"corners": (base + [k % 2, 0]).tolist() if k >= 3 else None} for k in range(80)]
    r = score_real(clip, {"frames": wobble})  # 1 px back-and-forth: residual 3/7 or 4/7 px
    assert r["t_first_ms"] == 100 and 0.4 < r["shake_px"] < 0.6, r
    print("score.py selftest passed")


COLS = ["tracked", "accurate", "err_mean_px", "err_p95_pct", "jitter_px", "jumps", "wrong", "drift_pct", "losses", "flicker", "t_detect_ms", "t_recover_ms", "ms_mean"]


def all_scores(data_dir):
    """{clip: {engine: metrics}} for every pred-<engine>.json; NaN -> None so the output is strict JSON.
    Folders with gt.json are scored against it; real recordings (clip.json, no answers) with score_real."""
    out = {}
    for seq in sorted(p for p in Path(data_dir).iterdir() if (p / "gt.json").exists() or (p / "clip.json").exists()):
        real = not (seq / "gt.json").exists()
        ref = json.loads((seq / ("clip.json" if real else "gt.json")).read_text())
        for pred_file in sorted(seq.glob("pred-*.json")):
            s = (score_real if real else score)(ref, json.loads(pred_file.read_text()))
            out.setdefault(seq.name, {})[pred_file.stem[5:]] = {k: None if v != v else v for k, v in s.items()}
    return out


def table(data_dir):
    """Markdown table: every pred-<engine>.json in every sequence folder."""
    lines = ["| sequence | engine | " + " | ".join(COLS) + " |", "|---" * (len(COLS) + 2) + "|"]
    for seq in sorted(p for p in Path(data_dir).iterdir() if (p / "gt.json").exists()):
        gt = json.loads((seq / "gt.json").read_text())
        for pred_file in sorted(seq.glob("pred-*.json")):
            s = score(gt, json.loads(pred_file.read_text()))
            cells = [f"{s[c]:.2f}" if isinstance(s[c], float) else str(s[c]) for c in COLS]
            lines.append(f"| {seq.name} | {pred_file.stem[5:]} | " + " | ".join(cells) + " |")
    return "\n".join(lines)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("gt", nargs="?")
    ap.add_argument("pred", nargs="?")
    ap.add_argument("--selftest", action="store_true")
    ap.add_argument("--all", metavar="DATA_DIR", help="score every pred-*.json under DATA_DIR")
    ap.add_argument("--json", metavar="DATA_DIR", help="like --all, as JSON (used by apps/bench)")
    ap.add_argument("--lag", action="store_true", help="print median error per frame shift (alignment check)")
    a = ap.parse_args()
    if a.selftest:
        selftest()
    elif a.lag:
        print(json.dumps(lag(json.load(open(a.gt)), json.load(open(a.pred))), indent=1))
    elif a.json:
        print(json.dumps(all_scores(a.json)))
    elif a.all:
        print(table(a.all))
    else:
        print(json.dumps(score(json.load(open(a.gt)), json.load(open(a.pred))), indent=2))
