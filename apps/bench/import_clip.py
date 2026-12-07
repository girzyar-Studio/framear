"""Turn a phone recording + the printed photo into a benchmark clip folder.

    corepack pnpm bench:import VIDEO PHOTO [--name NAME]
    -> apps/bench/clips/<NAME>/frames/0000.jpg..., target.png, target_luminance.png, clip.json

Frames: 30 fps, long side 640 px (the size the engines got on phones in Phase 0, tools/bench-web/live.html).
Target: same preparation as live.html: landscape photos turned to portrait, centre-cropped to 3:4, 480x640.
Needs ffmpeg on PATH, Python with opencv-python + numpy (tools/phase0/requirements.txt).
"""
import argparse
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path

import cv2

CLIPS = Path(__file__).resolve().parent / "clips"
FPS = 30


def prepare_target(photo):
    img = cv2.imread(str(photo))  # applies the photo's EXIF orientation
    if img is None:
        sys.exit(f"cannot read photo {photo}")
    if img.shape[1] > img.shape[0]:
        img = cv2.rotate(img, cv2.ROTATE_90_CLOCKWISE)
    h, w = img.shape[:2]
    s = min(w / 3, h / 4)
    cw, ch = round(3 * s), round(4 * s)
    x, y = (w - cw) // 2, (h - ch) // 2
    color = cv2.resize(img[y:y + ch, x:x + cw], (480, 640), interpolation=cv2.INTER_AREA)
    return color, cv2.cvtColor(color, cv2.COLOR_BGR2GRAY)  # 0.299 R + 0.587 G + 0.114 B, as live.html


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("video")
    ap.add_argument("photo", help="the photo file that was printed")
    ap.add_argument("--name", help="clip folder name (default: video file name)")
    a = ap.parse_args()
    name = a.name or Path(a.video).stem
    if not re.fullmatch(r"[A-Za-z0-9_-]{1,64}", name):
        sys.exit(f"clip name {name!r}: use letters, digits, - and _ only (or pass --name)")
    if not shutil.which("ffmpeg"):
        sys.exit("ffmpeg not found on PATH")

    out = CLIPS / name
    if out.exists():
        shutil.rmtree(out)
    (out / "frames").mkdir(parents=True)
    color, gray = prepare_target(a.photo)
    cv2.imwrite(str(out / "target.png"), color)
    cv2.imwrite(str(out / "target_luminance.png"), gray)

    # Phone recordings have variable frame timing; fps=30 resamples to a fixed step. Long side -> 640, even sizes.
    scale = "scale='if(gt(iw,ih),640,-2)':'if(gt(iw,ih),-2,640)'"
    subprocess.run(["ffmpeg", "-v", "error", "-i", a.video, "-vf", f"fps={FPS},{scale}", "-q:v", "2",
                    "-start_number", "0", str(out / "frames" / "%04d.jpg")], check=True)
    frames = sorted((out / "frames").glob("*.jpg"))
    if len(frames) < 2:
        sys.exit("no frames extracted")
    h, w = cv2.imread(str(frames[0])).shape[:2]
    clip = {"fps": FPS, "frames": len(frames), "width": w, "height": h, "source": Path(a.video).name, "photo": Path(a.photo).name}
    (out / "clip.json").write_text(json.dumps(clip, indent=1))
    print(f"{out}: {len(frames)} frames {w}x{h}")


if __name__ == "__main__":
    main()
