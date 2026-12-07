# Tracking benchmark (`apps/bench`)

Scores tracking quality on fixed footage and **fails if it got worse** than the stored baseline. Grown from the Phase 0 harness (`tools/bench-web`, which stays as the Phase 0 record and for the phone page `live.html`).

```powershell
corepack pnpm bench                       # synthetic set + any imported phone clips, checked against the baselines (~1.5 min)
corepack pnpm bench -g synthetic          # only the synthetic set
corepack pnpm bench:import VIDEO PHOTO    # phone recording + the photo that was printed -> apps/bench/clips/<name>/
```

Options are environment variables: `BENCH_ENGINES` (default `8thwall,mindar-default`; also `mindar-raw`, `mindar-tuned`, `8thwall-1tick`), `BENCH_CLIPS` (comma list), `BENCH_UPDATE=1` (store the scores as the new baseline instead of checking). In PowerShell: `$env:BENCH_UPDATE=1; corepack pnpm bench; Remove-Item env:BENCH_UPDATE`.

Needs: Chrome installed, Python 3.11 with `numpy` + `opencv-python`, `ffmpeg` for imports. Engine `8thwall` is FrameAR's shipped tracker (`packages/tracking-image`, own copy of the engine): runs with internet blocked. MindAR engines still load from jsDelivr.

## How it works
1. Playwright starts a Vite server for `index.html` and a fresh headless Chrome.
2. Each clip's JPEG frames are fed one at a time to each engine (frame-exact; each pose is credited to the frame it came from — `8thwall` returns frame N's pose one step later).
3. Predictions are saved as `pred-<engine>.json` next to the clip, scored by `tools/phase0/score.py --json`, and compared with the baseline by `src/gate.ts` (rules and tolerances at the top of that file; unit tests in `src/gate.test.ts`).

| Footage | Folder | Baseline | Scored on |
|---|---|---|---|
| Synthetic (exact answers known), 10 clips × 240 frames, `synth.py --seed 7`, generated if missing | `tools/phase0/out` (git-ignored) | `docs/testing/bench-baseline.json` | tracked, accurate, error px, jitter px, losses |
| Phone recordings (no exact answers exist) | `apps/bench/clips` (git-ignored) | `docs/testing/bench-baseline-real.json` | tracked, losses, shake px (corners vs their 7-frame moving average, as in Phase 0); time to first detection and ms/frame are reported, not gated |

**Portrait clips run as a portrait Android phone** (mobile emulation). 8th Wall takes the frame orientation from the screen: portrait frames on a landscape desktop screen tracked 14–73 % instead of 97 % (2026-12-04, see below).

## Verified (2026-12-04, this PC, Chrome headless)
- **Reproduces Phase 0 exactly:** all 10 clips × 5 browser engines, all 352 compared metric values identical to the Phase 0 results.
- **Repeatable:** repeated runs gave identical scores. Tolerances still allow small changes (other PCs, Chrome updates).
- **Gate catches a regression:** MindAR's default setting temporarily replaced by its docs' "low jitter" values → gate failed on 8 of 9 trackable clips (e.g. `slow` accurate 0.98 → 0.39, error 1.3 → 12.6 px). Unchanged code passes.
- **Import + real-clip path**, with stand-in clips made from the synthetic `slow` clip (VP8-compressed, portrait). As a portrait phone: 8th Wall 95–97 % tracked, shake 0.15–0.30 px; MindAR 98 %, shake 0.6–0.85 px. Landscape after compression: 8th Wall shake 0.21 px (no compression damage).
- A 10 s recording from the playground's **Record** button (Chrome's simulated camera) imported to 300 frames and replayed through both engines.

## Not shown / limits
- Real phone clips: 4 from the founder's Android, results in `docs/testing/real-clips/README.md`. The clips are local (git-ignored); re-import instructions there.
- 8th Wall assumes a lens of ~65° across the long side when emulating a phone here; whether it uses the same on the real phone is unknown (Phase 3, camera field of view).
- Desktop timings (ms/frame) say nothing about phone speed.
- jsDelivr outage or slowness fails the run (seen once: 8th Wall script not ready within 30 s; next run fine). Phase 3 vendors 8th Wall.
