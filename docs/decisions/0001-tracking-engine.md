# ADR 0001 — Image-tracking engine

- **Status:** Accepted — approved by the founder on 2026-12-03
- **Date:** 2026-12-03
- **Evidence:** [phase0-synthetic-benchmark.md](../testing/phase0-synthetic-benchmark.md), [phone-results.md](../testing/phone-results.md), [8thwall-licence.md](../research/8thwall-licence.md)

## Decision

FrameAR tracks printed photos with the **8th Wall open-source engine** (`@8thwall/engine`, MIT licence, image targets only).

- It sits behind FrameAR's own tracker interface, so the rest of FrameAR never calls 8th Wall directly and the engine can be swapped later.
- The MindAR adapter from Phase 0 is kept behind the same interface as a fallback.
- FrameAR ships its own pinned copy of the engine files (no CDN at run time) and keeps the MIT notice.
- The proprietary 8th Wall SLAM binary is **never** used (licence bars competing products; see ADR evidence).
- No custom tracker is built from scratch.

## Why

| Question | 8th Wall OSS | MindAR 1.2.5 | Custom (OpenCV prototype) |
|---|---|---|---|
| Steadiness, synthetic (jitter px, 8 moving sequences) | **0.26–1.45** | 0.56–3.05 (raw/default) | 0.68–11.1 |
| Steadiness, Android 10 phone resting (shake px) | **0.31** | 1.30 (default) | — |
| Partially visible target (`exit_return` error px) | **1.1** | 5.7 | 42.9 |
| Works on Android Chrome | Yes, 26 fps | Yes, 20 fps | — |
| Works on iPhone 17 Air (Safari) | Yes, 30 fps, framed print tracked through a 10 s moving test with no loss | Yes, 30 fps | — |
| Works on iPhone X (Safari) | Yes, 30 fps, 100 % tracked still and moving | not run | — |
| Maintained | Active, MIT | No push since 2024-06 | Ours to build |
| Download (gzip) | 1.57 MB | 0.37 MB | — |

All rows are measured (one device of each kind, one session each unless noted). 8th Wall is the steadiest on every moving sequence (2.5–6× less jitter than MindAR) and on the resting Android phone; only on the motionless synthetic clip is MindAR as steady (0.00 vs 0.06 px). MindAR's own "low jitter" setting lags 12–34 px behind motion, so it cannot close the gap by tuning.

## Risks we accept, and what we do about them

1. **Speed on iPhones (biggest risk).** 8th Wall took 22–31 ms per frame on the two iPhones (MindAR: 11 ms on the iPhone 17 Air), close to the 33 ms a 30 fps camera allows. On the iPhone X, ~9 ms of that is our test page copying each frame through a canvas, which a real product does not need to do (hypothesis, not measured — testing stopped by founder decision). The iPhone 17 Air spent ~21 ms in one engine call; not explained.
   *Mitigation:* Phase 3 feeds the camera video straight to the engine and must show per-frame time on an iPhone before Phase 3 is accepted. If it still does not fit, the engine processes every second frame while the display stays at full rate.
2. **Download size 1.57 MB.** Slower first load on mobile data. *Mitigation:* start loading on the landing screen; cache; measure in Phase 4.
3. **Young package (version 0.1.0).** *Mitigation:* pinned own copy, our interface around it; MIT lets us fix it ourselves.
4. **3-frame dropout right after first detection** (seen on synthetic data). *Mitigation:* our layer holds the last pose for a few frames before hiding content.
5. **Plain, low-texture photos are not tracked** — by any engine. *Mitigation:* Studio scores each uploaded photo and warns before publishing.
6. **Not tested, and accepted untested (founder decision, 2026-12-03):** iPhone steadiness with the phone resting; more phone models; Instagram / WhatsApp in-app browsers (P0-7). The in-app browser case matters because customers often open links there; it will surface in the first real use and must be checked before the pilot.

## Status of the risks (2026-12-06, Phase 3)
- Risk 1 (iPhone speed): camera video now goes straight to the engine; every-second-frame rule built. **Not yet measured on an iPhone** — Phase 3 phone session.
- Risk 3: pinned copy in `packages/tracking-image/vendor` (sha256 recorded), MIT notice kept, no CDN.
- Risk 4 (3-frame dropout): confirmed on real footage, then bridged in `ImageTracker` (KNOWN-ISSUES K10).

## Consequences

- Phase 3 (image tracking) builds on this engine and inherits risk 1 as its acceptance check.
- MindAR stays only as a fallback adapter; no new work on it.
- Still needed before Phase 1, per the Phase 0 plan: ADRs 0002–0004 (markerless strategy, monorepo layout, hosting).
