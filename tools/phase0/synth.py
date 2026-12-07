"""Synthetic image-tracking sequences with exact ground-truth corners (Phase 0, stand-in for P0-1).

A printed target lies on a textured table plane; a virtual camera moves over it.
Lacks rolling shutter, lens distortion, auto-exposure and print glare, so it can
rank engines but not approve one. Deterministic: same seed -> same dataset.

    python synth.py --out out
"""
import argparse
import json
import math
from pathlib import Path

import cv2
import numpy as np

W, H, FPS, N = 640, 480, 30, 240
FX = 520.0  # ~63 deg horizontal FOV at 4:3, typical phone main camera (assumption)
K = np.array([[FX, 0, W / 2], [0, FX, H / 2], [0, 0, 1]])
TW, TH = 480, 640  # target image: portrait photo, 1.0 x 1.333 plane units
TABLE = 1500       # table texture covers plane [-1.5, 1.5]^2
S_TARGET = np.array([[1 / TW, 0, -0.5], [0, 1 / TW, -0.5 * TH / TW], [0, 0, 1]])
S_TABLE = np.array([[3 / TABLE, 0, -1.5], [0, 3 / TABLE, -1.5], [0, 0, 1]])
VISIBLE_MIN = 0.3  # must match score.py's definition of "visible"


def rand_color(rng):
    return [int(c) for c in rng.integers(0, 256, 3)]


def textured(rng, w, h, shapes=250, base=200):
    img = np.full((h, w, 3), base, np.uint8)
    for _ in range(shapes):
        if rng.random() < 0.5:
            cv2.circle(img, (int(rng.integers(0, w)), int(rng.integers(0, h))), int(rng.integers(4, 50)), rand_color(rng), -1)
        else:
            p = rng.integers(0, [w, h], size=(2, 2))
            cv2.rectangle(img, tuple(map(int, p[0])), tuple(map(int, p[1])), rand_color(rng), int(rng.choice([-1, 2, 4])))
    for _ in range(12):
        org = (int(rng.integers(0, max(1, w - 150))), int(rng.integers(20, h)))
        cv2.putText(img, "FrameAR", org, cv2.FONT_HERSHEY_SIMPLEX, float(rng.uniform(0.6, 1.6)), rand_color(rng), 2)
    return img


def make_target(kind, rng):
    if kind == "low":  # smooth gradient + soft blobs: like sky / skin / plain-background photos
        y, x = np.mgrid[0:TH, 0:TW]
        img = np.dstack([120 + 80 * x / TW, 140 + 60 * y / TH, np.full((TH, TW), 180.0)]).astype(np.uint8)
        for _ in range(3):
            cv2.circle(img, (int(rng.integers(0, TW)), int(rng.integers(0, TH))), int(rng.integers(60, 140)), rand_color(rng), -1)
        return cv2.GaussianBlur(img, (0, 0), 12)
    img = textured(rng, TW, TH)
    if kind == "medium":  # softer, lower-contrast photo
        img = cv2.addWeighted(cv2.GaussianBlur(img, (0, 0), 3), 0.5, np.full_like(img, 160), 0.5, 0)
    return img


def make_table(rng):
    table = cv2.GaussianBlur(textured(rng, TABLE, TABLE, shapes=600, base=120), (0, 0), 2)
    # Distractor: a different photo on the same table, to provoke false matches.
    table[100:500, 1100:1400] = cv2.resize(textured(rng, TW, TH), (300, 400))
    return table


def camera_h(theta, phi, d, px, py, roll):
    """Homography plane->image for a camera looking at (px, py, 0) from tilt theta, azimuth phi (deg)."""
    th, ph = math.radians(theta), math.radians(phi)
    look = np.array([px, py, 0.0])
    c = look + d * np.array([math.sin(th) * math.cos(ph), math.sin(th) * math.sin(ph), -math.cos(th)])
    f = (look - c) / np.linalg.norm(look - c)
    x = np.cross([0, 1, 0], f)
    x /= np.linalg.norm(x)
    y = np.cross(f, x)
    r = math.radians(roll)
    x, y = math.cos(r) * x + math.sin(r) * y, -math.sin(r) * x + math.cos(r) * y
    R = np.stack([x, y, f])
    t = -R @ c
    return K @ np.column_stack([R[:, 0], R[:, 1], t])


def path(kind, t):
    """Camera parameters at normalized time t in [0, 1]: (theta, phi, d, px, py, roll)."""
    s, c2 = math.sin(2 * math.pi * t), math.sin(4 * math.pi * t)
    if kind == "static":
        return 12, 30, 2.2, 0, 0, 3
    if kind == "fast":
        return 15 + 15 * math.sin(8 * math.pi * t), 180 * t, 2.2 + 0.4 * math.sin(6 * math.pi * t), 0.15 * math.sin(10 * math.pi * t), 0, 10 * math.sin(8 * math.pi * t)
    if kind == "tilt":
        return 65 * abs(s), 20, 2.4, 0, 0, 0
    if kind == "distance":
        return 10, 30, 1.6 + 5.4 * abs(s), 0, 0, 0
    if kind == "exit":
        return 10, 30, 2.2, 3.0 * max(0.0, s), 0, 0
    return 15 + 10 * s, 90 * t, 2.2 + 0.3 * c2, 0.1 * s, 0.05 * c2, 5 * s  # slow (also occlusion, lowlight)


def occluder(kind, i):
    """Moving 'hand' rectangle (x0, x1) in image px, or None."""
    if kind != "occlusion" or not 60 <= i < 180:
        return None
    x = int(-300 + (i - 60) / 120 * (W + 300))
    return max(0, x), min(W, x + 300)


def render(target, table, Hp, occ):
    frame = cv2.warpPerspective(table, Hp @ S_TABLE, (W, H), flags=cv2.INTER_LINEAR, borderValue=(90, 90, 90))
    Ht = Hp @ S_TARGET
    warped = cv2.warpPerspective(target, Ht, (W, H), flags=cv2.INTER_LINEAR)
    mask = cv2.warpPerspective(np.full((TH, TW), 255, np.uint8), Ht, (W, H), flags=cv2.INTER_NEAREST)
    frame[mask > 0] = warped[mask > 0]
    if occ:
        frame[:, occ[0]:occ[1]] = (70, 90, 120)  # skin-ish flat colour
        mask[:, occ[0]:occ[1]] = 0
    return frame, mask


def sequence(name, kind, target_kind, seed, out):
    rng = np.random.default_rng(seed)
    target, table = make_target(target_kind, rng), make_table(rng)
    seq_dir = out / name
    seq_dir.mkdir(parents=True, exist_ok=True)
    cv2.imwrite(str(seq_dir / "target.png"), target)
    cv2.imwrite(str(seq_dir / "target_luminance.png"), cv2.cvtColor(target, cv2.COLOR_BGR2GRAY))  # 8th Wall input
    # JPEG frames, not video: every engine (Python or browser) reads identical pixels by frame index,
    # with no codec colour-range or seeking ambiguity. Quality 90 adds camera-like compression.
    (seq_dir / "frames").mkdir(exist_ok=True)
    ref = np.float32([[0, 0], [TW, 0], [TW, TH], [0, TH]]).reshape(-1, 1, 2)
    frames = []
    blur = kind == "fast"
    for i in range(N):
        t = i / (N - 1)
        Hp = camera_h(*path(kind, t))
        occ = occluder(kind, i)
        frame, mask = render(target, table, Hp, occ)
        if blur:  # motion blur: average sub-frames across the exposure (~1/60 s)
            subs = [render(target, table, camera_h(*path(kind, t + dt / (N - 1))), occ)[0] for dt in (-0.25, 0.25)]
            frame = np.mean([frame, *subs], axis=0).astype(np.uint8)
        if kind == "lowlight":
            frame = (frame * 0.35).astype(np.uint8)
        noise = rng.normal(0, 8 if kind == "lowlight" else 2, frame.shape)
        frame = np.clip(frame + noise, 0, 255).astype(np.uint8)
        cv2.imwrite(str(seq_dir / "frames" / f"{i:04d}.jpg"), frame, [cv2.IMWRITE_JPEG_QUALITY, 90])
        corners = cv2.perspectiveTransform(ref, Hp @ S_TARGET).reshape(4, 2)
        area = abs(cv2.contourArea(corners.astype(np.float32)))
        vis = float(np.count_nonzero(mask) / area) if area > 0 else 0.0
        frames.append({"corners": corners.round(3).tolist(), "visibility": round(min(vis, 1.0), 3), "visible": vis >= VISIBLE_MIN})
    (seq_dir / "gt.json").write_text(json.dumps({"fps": FPS, "size": [W, H], "fx": FX, "kind": kind, "target": target_kind, "frames": frames}))
    return sum(f["visible"] for f in frames)


SEQUENCES = [  # (name, camera path, target texture)
    ("static", "static", "rich"),
    ("slow", "slow", "rich"),
    ("fast_blur", "fast", "rich"),
    ("tilt", "tilt", "rich"),
    ("distance", "distance", "rich"),
    ("exit_return", "exit", "rich"),
    ("occlusion", "occlusion", "rich"),
    ("lowlight", "lowlight", "rich"),
    ("slow_medium_texture", "slow", "medium"),
    ("slow_low_texture", "slow", "low"),
]

if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="out")
    ap.add_argument("--seed", type=int, default=7)
    a = ap.parse_args()
    for k, (name, kind, tex) in enumerate(SEQUENCES):
        vis = sequence(name, kind, tex, a.seed + k, Path(a.out))
        print(f"{name:22s} {vis:3d}/{N} frames visible")
