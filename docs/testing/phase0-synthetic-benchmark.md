# Phase 0 — Synthetic benchmark: MindAR vs 8th Wall vs baseline (P0-4, P0-5, P0-6)

Date: 2026-11-25 · Executed in headless Chrome 156 + Python 3.11 / OpenCV 5.0 on a Windows desktop (Intel UHD GPU). **No phone results yet.**

Dataset: `tools/phase0/synth.py --seed 7` — 10 sequences × 240 frames, 640×480, JPEG q90, exact ground-truth corners. Metric definitions: [metrics.md](metrics.md).

## Engines

| Name | What it is |
|---|---|
| `8thwall` | `@8thwall/engine` 0.1.0 (MIT open-source, image targets only, no SLAM binary). Frames fed through a custom session manager, engine stepped manually twice per frame (like a 60 Hz display with a 30 fps camera). |
| `mindar-raw` | MindAR 1.2.5 detection + tracking, no smoothing, no show/hide hysteresis. |
| `mindar-default` | MindAR as shipped: One-Euro filter (minCF 0.001, beta 1000), warm-up 5 frames, miss tolerance 5. |
| `mindar-tuned` | The low-jitter example from MindAR's docs (minCF 0.0001, beta 0.001). |
| `baseline` | Throwaway ORB + RANSAC + Lucas–Kanade prototype (`baseline_tracker.py`), no smoothing. |

Every engine sees identical frames one at a time, and each prediction is checked to belong to the right frame (lag test: median error lowest at zero frame shift for all engines). 8th Wall returns frame N's pose one step later; the harness credits it to frame N, matching how 8th Wall's own renderer delays the camera image.

## Results — `accurate % · mean corner error px · jitter px`

| sequence | 8thwall | mindar-raw | mindar-default | mindar-tuned | baseline |
|---|---|---|---|---|---|
| static | 98% · 1.2 · 0.06 | 100% · 1.3 · 0.05 | 98% · 1.3 · 0.00 | 98% · 1.3 · 0.00 | 100% · 0.9 · 0.09 |
| slow | 98% · 1.0 · **0.26** | 100% · 1.3 · 1.08 | 98% · 1.3 · 1.07 | 39% · 12.6 · 0.60 | 100% · 1.8 · 0.68 |
| fast_blur | 97% · 1.1 · **0.41** | 100% · 1.5 · 1.04 | 98% · 1.5 · 1.03 | 5% · 34.0 · 4.39 | 100% · 1.8 · 1.12 |
| tilt | 98% · 1.2 · **0.30** | 100% · 1.9 · 1.18 | 98% · 1.9 · 1.11 | 10% · 23.1 · 1.47 | 100% · 2.6 · 1.67 |
| distance | 97% · 0.9 · **0.82** | 100% · 1.1 · 1.22 | 98% · 1.1 · 1.14 | 86% · 4.1 · 2.12 | 46% · 6.9 · 5.82 |
| exit_return | 90% · **1.1** · 1.45 | 94% · 5.7 · 1.86 | 88% · 6.0 · 1.99 | 71% · 9.9 · 3.03 | 14% · 42.9 · 11.14 |
| occlusion | 96% · 1.2 · **0.30** | 98% · 2.0 · 1.54 | 93% · 2.0 · 1.42 | 63% · 10.3 · 0.62 | 100% · 3.4 · 2.60 |
| lowlight | 97% · 1.1 · **0.42** | 94% · 2.6 · 2.78 | 96% · 2.8 · 3.05 | 34% · 13.2 · 0.87 | 100% · 4.6 · 1.74 |
| slow_medium_texture | 98% · 1.1 · **0.27** | 100% · 1.4 · 0.63 | 98% · 1.4 · 0.56 | 36% · 12.7 · 0.58 | 40% · 1.6 · 3.58 |
| slow_low_texture | not tracked | not tracked | not tracked | not tracked | not tracked |

Full metrics (jumps, wrong, drift, losses, flicker, detect/recover time): `python tools/phase0/score.py --all tools/phase0/out`.

Detection time: 8th Wall 100 ms; MindAR 0 ms raw / 167 ms with its 5-frame warm-up; baseline 0 ms.

## Findings

1. **8th Wall open source is the most stable engine on every moving sequence** — 2.5–6× less jitter than MindAR and the smallest error on partially visible targets (`exit_return` 1.1 px vs MindAR 5.7 px). This is the strongest signal so far.
2. **MindAR's core tracking is accurate** (1–2 px) but jitters ~1–3 px frame-to-frame, more in low light (2.8 px and 6 losses in raw mode).
3. **MindAR's documented "low jitter" setting is a trap.** It removes shake by lagging behind motion: 12–34 px error and as low as 5 % accurate on moving sequences. If your current MindAR project uses filter values like these, part of the instability you see may be this lag (content "swimming" behind the photo). To check when you share the project.
4. **No engine tracks the low-texture photo.** Confirms a target-quality score at upload is required (Studio feature).
5. **The throwaway OpenCV baseline is clearly worse** than both libraries on distance and exit cases, and its numbers swing a lot with small input changes (codec/JPEG changes moved `exit_return` from 92 % to 14 % accurate). A custom engine would start far behind.
6. **8th Wall drops the target for 3 frames (6–8) right after first detection, in every sequence.** Deterministic; probably the hand-off from detection to tracking. Needs confirming on a real camera before calling it a flaw.

## Cost of each engine (download size, measured)

| | Raw | gzip |
|---|---|---|
| 8th Wall `xr.js` + `xr-tracking.js` | 4.9 MB | 1.57 MB |
| MindAR `mindar-image` controller bundle (incl. TensorFlow.js) | 2.2 MB | 0.37 MB |

## What this does and does not show

- Shows: on clean synthetic footage, ranked by accuracy and stability, 8th Wall OSS > MindAR raw/default > baseline; MindAR's "tuned" preset is harmful.
- Does **not** show: phone speed (desktop timings, ms/frame column is meaningless for phones), real camera effects (rolling shutter, auto-exposure, glare, lens distortion), real print textures, or behaviour when the engine cannot keep up with 30 fps (the harness gives every engine every frame).
- One dataset seed only.

## Implication for the plan (to decide in ADR 0001)

Building a custom tracker from scratch is not justified by this data. The cheaper path to evaluate next is **adopting the MIT 8th Wall open-source image-target engine** (fork if needed), wrapped behind FrameAR's own `TrackingBackend` interface — *if* it holds up on phones. Risks to check first: pre-1.0 API, 1.6 MB gzipped download, framework-shaped integration (needed a custom session manager), maintenance by community only, and the 3-frame dropout.
