# P0-11 — Image-tracking benchmark metrics

Every engine (MindAR, 8th Wall open source, FrameAR custom) is scored by the same script, `tools/phase0/score.py`, from two files:

- **Ground truth** `gt.json`: per frame, the 4 true target corners in image pixels (order TL, TR, BR, BL of the reference image) and `visible` (≥ 30 % of the target's projected area is in frame and unoccluded).
- **Prediction** `pred.json`: per frame, the engine's 4 corners or `null` (not tracking), and optionally `ms` (processing time).

Corners, not poses, are compared because every engine can output them and they are exactly what the user sees (video edges). Errors are reported in pixels and as **% of the target's on-screen diagonal**, so near and far targets are comparable.

## Metrics

| Metric | Definition | Good direction | Why it matters |
|---|---|---|---|
| `tracked` | Visible frames with a prediction ÷ visible frames | ↑ | Content shown when it should be. |
| `accurate` | Visible frames with error < **3 %** of diagonal ÷ visible frames | ↑ | Content shown *in the right place*. |
| `err_mean`, `err_p95` | Mean corner distance pred↔truth, over visible predicted frames (px and %diag) | ↓ | Alignment of video to the photo. |
| `jitter` | RMS frame-to-frame change of the **error vector** (pred − truth) per corner, px, over consecutive visible predicted frames | ↓ | Shaking. Cancels true motion, so it works on moving sequences too. On a static camera it equals raw corner shake. |
| `jumps` | Frame pairs where any corner's error changes by > **5 %** of diagonal | ↓ | Corner jumping, sudden scale/rotation. |
| `wrong` | Predicted frames with error > **10 %** of diagonal ÷ predicted frames (includes predictions while the target is hidden) | ↓ | Incorrect matches / content stuck in the wrong place. |
| `drift` | In the longest continuous tracked run: mean error of the last quarter − first quarter, %diag | ↓ (≈0) | Slow creep of optical-flow tracking. |
| `losses` | Frames where the engine drops the target while it is visible in both this and the previous frame | ↓ | Unnecessary hiding. |
| `flicker` | Gaps of ≤ 3 frames without prediction, surrounded by predictions, while visible | ↓ | Flickering content. |
| `t_detect` | ms from first visible frame to first accurate prediction | ↓ | Responsiveness at start. |
| `t_recover` | Mean ms from target becoming visible again (after ≥ 5 hidden frames) to first accurate prediction | ↓ | Recovery after occlusion / leaving frame. |
| `ms_mean`, `ms_p95` | Processing time per frame, when the engine reports it | ↓ | Only meaningful when measured **on the phone**. |

Thresholds (3 %, 5 %, 10 %, 30 % visibility, 5 hidden frames, 3-frame flicker) are constants at the top of `score.py`. Change them there only, and record the change here.

## Datasets

1. **Synthetic** (`tools/phase0/synth.py`): exact ground truth, deterministic, no phone needed. Stored as JPEG frames (q90) so Python and browser engines read identical pixels by frame index. Covers static, slow, fast + motion blur, steep tilt, distance, leaving frame, occlusion, low light, low-texture target. Lacks rolling shutter, lens distortion, auto-exposure, glare, real print texture — so it can rank engines but cannot approve one.
2. **Recorded phone clips** (`tools/device-probe` capture, P0-2): real conditions. Ground truth for these needs manual corner annotation on key frames (to be built when clips exist).

A tracker is only "better" when it wins on both.
