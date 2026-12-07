"""THROWAWAY P0-6 baseline: ORB detect + RANSAC homography + Lucas-Kanade optical flow. No smoothing.

Uses native OpenCV (same algorithms as OpenCV.js) to measure *algorithm quality* only.
Timings are desktop CPU and say nothing about phones. Not product code.

    python baseline_tracker.py --data out          # run + score every sequence
"""
import argparse
import json
import time
from pathlib import Path

import cv2
import numpy as np

from score import score

MIN_INLIERS = 15      # fewer RANSAC inliers than this = reject the update
REDETECT_BELOW = 40   # re-run detection when tracked points fall below this
RANSAC_PX = 4.0
LK = dict(winSize=(21, 21), maxLevel=3, criteria=(cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT, 30, 0.01))


def plausible(c, w, h):
    """Reject impossible quads: non-convex, tiny, or absurdly large."""
    if not cv2.isContourConvex(c.astype(np.float32).reshape(-1, 1, 2)):
        return False
    area = abs(cv2.contourArea(c.astype(np.float32)))
    sides = np.linalg.norm(c - np.roll(c, 1, axis=0), axis=1)
    return 400 < area < 4 * w * h and sides.min() > 10


class Tracker:
    def __init__(self, target_gray):
        self.orb = cv2.ORB_create(1500)
        kp, self.des_ref = self.orb.detectAndCompute(target_gray, None)
        self.ref_xy = np.float32([k.pt for k in kp])
        self.matcher = cv2.BFMatcher(cv2.NORM_HAMMING)
        th, tw = target_gray.shape
        self.ref_corners = np.float32([[0, 0], [tw, 0], [tw, th], [0, th]]).reshape(-1, 1, 2)
        self.prev = self.pts = self.ref = None
        self.size = None

    def _fit(self, src, dst):
        Hm, inl = cv2.findHomography(src, dst, cv2.RANSAC, RANSAC_PX)
        if Hm is None:
            return None
        inl = inl.ravel().astype(bool)
        if inl.sum() < MIN_INLIERS:
            return None
        corners = cv2.perspectiveTransform(self.ref_corners, Hm).reshape(4, 2)
        return (corners, src[inl], dst[inl]) if plausible(corners, *self.size) else None

    def _detect(self, gray):
        kp, des = self.orb.detectAndCompute(gray, None)
        if des is None or len(kp) < MIN_INLIERS:
            return None
        good = [m for m, n in (p for p in self.matcher.knnMatch(self.des_ref, des, k=2) if len(p) == 2) if m.distance < 0.75 * n.distance]
        if len(good) < MIN_INLIERS:
            return None
        src = self.ref_xy[[m.queryIdx for m in good]]
        dst = np.float32([kp[m.trainIdx].pt for m in good])
        return self._fit(src, dst)

    def step(self, gray):
        self.size = gray.shape[::-1]
        res = None
        if self.pts is not None:
            nxt, st, _ = cv2.calcOpticalFlowPyrLK(self.prev, gray, self.pts, None, **LK)
            back, st2, _ = cv2.calcOpticalFlowPyrLK(gray, self.prev, nxt, None, **LK)
            fb = np.linalg.norm((self.pts - back).reshape(-1, 2), axis=1)
            ok = (st.ravel() == 1) & (st2.ravel() == 1) & (fb < 1.0)  # forward-backward consistency
            if ok.sum() >= MIN_INLIERS:
                res = self._fit(self.ref[ok], nxt.reshape(-1, 2)[ok])
        if res is None or len(res[1]) < REDETECT_BELOW:
            res = self._detect(gray) or res
        self.prev = gray
        if res is None:
            self.pts = None
            return None
        corners, self.ref, pts = res
        self.pts = pts.reshape(-1, 1, 2).astype(np.float32)
        return corners


def run(seq_dir):
    target = cv2.imread(str(seq_dir / "target.png"), cv2.IMREAD_GRAYSCALE)
    tracker = Tracker(target)
    frames = []
    for path in sorted((seq_dir / "frames").glob("*.jpg")):
        gray = cv2.imread(str(path), cv2.IMREAD_GRAYSCALE)
        t0 = time.perf_counter()
        c = tracker.step(gray)
        frames.append({"corners": None if c is None else c.round(3).tolist(), "ms": round((time.perf_counter() - t0) * 1000, 3)})
    pred = {"engine": "baseline-orb-lk", "frames": frames}
    (seq_dir / "pred-baseline.json").write_text(json.dumps(pred))
    return score(json.loads((seq_dir / "gt.json").read_text()), pred)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", default="out")
    a = ap.parse_args()
    cols = ["tracked", "accurate", "err_mean_px", "err_p95_pct", "jitter_px", "jumps", "wrong", "drift_pct", "losses", "flicker", "t_detect_ms", "t_recover_ms", "ms_mean"]
    print("| sequence | " + " | ".join(cols) + " |")
    print("|---" * (len(cols) + 1) + "|")
    for seq in sorted(p for p in Path(a.data).iterdir() if (p / "gt.json").exists()):
        s = run(seq)
        print(f"| {seq.name} | " + " | ".join(f"{s[c]:.2f}" if isinstance(s[c], float) else str(s[c]) for c in cols) + " |")
