# FrameAR roadmap

Full plan and reasoning: [docs/research/phase-0-feasibility.md](docs/research/phase-0-feasibility.md). Decisions: [docs/decisions/](docs/decisions/).

## Phase 0 — Research and feasibility: **complete (2026-12-03)**

All four ADRs approved by the founder on 2026-12-03:
[0001 tracking engine](docs/decisions/0001-tracking-engine.md) ·
[0002 markerless](docs/decisions/0002-markerless-strategy.md) ·
[0003 code layout](docs/decisions/0003-code-layout.md) ·
[0004 hosting](docs/decisions/0004-hosting.md)

| Task | Outcome |
|---|---|
| P0-1 Real target photos | Not provided. Exit gate "numbers on your own problem photos" **waived** — evidence instead: synthetic set + founder's own print (Android) + framed print (iPhone 17 Air). |
| P0-2 Phone capture tool | Built (`tools/device-probe/`); clips not recorded. |
| P0-3 8th Wall licence | Done — `docs/research/8thwall-licence.md` |
| P0-4 / P0-5 MindAR vs 8th Wall | Done: synthetic, Android 10, iPhone 17 Air, iPhone X — `docs/testing/` |
| P0-6 OpenCV prototype | Done (synthetic): far behind both libraries. |
| P0-7 Device / in-app browser survey | Dropped (founder: no more tests). **Instagram/WhatsApp check required before the pilot.** 2026-12-09: on the founder's Android, WhatsApp opened the link in Chrome (works); WhatsApp's own in-app browser still untested. |
| P0-8 Intrinsics experiment | Not done → moved into Phase 3. |
| P0-9 `<model-viewer>` smoke test | Dropped → first check when markerless is built (ADR 0002). |
| P0-10 Cost sheet | Hosting done (ADR 0004: $0/month + domain). Razorpay fees: check at Phase 4. |
| P0-11 Metrics | Done — `docs/testing/metrics.md` |
| P0-12 ADRs | Done — 0001–0004 approved. |

## Phase 1 — Codebase foundation, camera and 3D scene: **complete (2026-12-04)**

Goal: a phone opens a test page, sees its rear camera full-screen with a 3D object drawn on top, and a panel listing what the phone supports. No tracking yet.

| Step | What | Done when |
|---|---|---|
| 1.1 | Workspace (ADR 0003): pnpm via Corepack, TypeScript, Vite, Vitest, Playwright, `.nvmrc` | `pnpm install`, `pnpm test`, `pnpm build` run clean |
| 1.2 | `packages/core`: `Pose` / `TrackingBackend` contracts; camera start/stop/restart (rear camera, recovers after app switch); device checks ported from `tools/device-probe` (camera, WebGL, WebXR, Quick Look, in-app browser) | Unit tests pass |
| 1.3 | `packages/renderer-three`: Three.js scene, camera video as background, projection from an estimated field of view, resize/rotation handling; designed for both drawing loops (ADR 0002) | Unit tests on projection maths pass |
| 1.4 | `apps/playground`: Start button → camera + 3D cube + capability panel; HTTPS for phones | Playwright with Chrome's fake camera sees frames drawn |
| 1.5 | Docs: create `ARCHITECTURE.md`, `TESTING.md`, `KNOWN-ISSUES.md`; update this file and `AI-SESSION.md` | Written |
| Exit | **Runs on one real phone** (founder's Android) | Founder confirms camera + cube visible — **done**: Android, Brave browser, camera 720×1280 @ 60 fps, cube visible, camera came back after app switch |

## Phase 2 — Benchmark harness: **complete (2026-12-04)**

Goal: one command scores tracking quality on fixed test footage — synthetic (exact answers known) and real phone recordings — and fails if quality gets worse. Phase 3 uses it as its safety net.

| Step | What | Done when |
|---|---|---|
| 2.1 | `apps/bench`: the Phase 0 browser harness moved into the monorepo (8th Wall + MindAR adapters, frame-exact stepping, one fresh headless Chrome per run). Scoring keeps the tested Python scorer (`tools/phase0/score.py`). | `corepack pnpm bench` reproduces the Phase 0 synthetic scores — **done**: 352/352 values identical |
| 2.2 | Baseline + regression gate: current scores saved in `docs/testing/bench-baseline.json`; `bench` fails if accuracy drops or shake grows beyond a set tolerance | Gate passes on unchanged code **and fails** on a deliberately worse setting (MindAR's lagging preset) — **done**: failed on 8 of 9 trackable clips |
| 2.3 | Recording: a "Record 10 s" button in the playground saves the camera video; `corepack pnpm bench:import FILE` turns it into frames | A recorded clip replays through both engines — **done** (simulated-camera recording); recording on the founder's Android gave full 10 s clips |
| 2.4 | Real-clip metrics (no exact answers exist for real footage): tracked %, losses, time to first detection, shake (Phase 0 method), ms/frame | Report written for each clip — **done** for stand-in clips; real ones in 2.5 |
| 2.5 | **Founder (≈5 min, Android):** record 4 clips of a printed photo — phone resting still, slow move, fast move, photo partly covered by a hand | Clips sent; baselines stored in `docs/testing/` — **done**: second set (design shown on the PC monitor), report [docs/testing/real-clips/](docs/testing/real-clips/README.md) |
| Exit | Synthetic + 4 real-clip baselines stored; gate proven to catch a regression | **done** — caveats: monitor instead of paper, target cut from the footage (no original file) |

## Phase 3 — Image tracking: **complete (2026-12-14)**

Goal: a phone opens a page, the user points it at their photo, and a 3D object sits on the photo and stays there — through FrameAR's own tracking package, steady enough to sell (ADR 0001). Phase 2's `corepack pnpm bench` is the safety net for every step.

| Step | What | Done when |
|---|---|---|
| 3.1 | `packages/tracking-image`: the 8th Wall engine 0.1.0 as FrameAR's own pinned copy (only the 2 image-tracking files, MIT notice kept, served with the app — no CDN), wrapped in `ImageTracker` implementing `TrackingBackend`. Camera video goes straight to the engine (no canvas copy — the suspected ~9 ms on iPhone). Target preparation (photo → 480x640 portrait) moves here from the Phase 0 page. | Unit tests pass; the bench runs `ImageTracker` and passes the gate against the Phase 2 baselines; works with no internet — **done**: 136/136 values identical, internet blocked |
| 3.2 | Content on the photo: `renderer-three` places a 3D anchor from each `Pose`, using the engine's own camera lens values so tracker and drawing agree. Playground "Track" mode: choose the photo → camera → a frame outline + cube on the photo | Automated: with Chrome's simulated camera playing a synthetic clip, the drawn outline lands within a few px of the true photo corners — **done**: within 4 px |
| 3.3 | Steadiness layer (FrameAR's, not the engine's): hide the 3-frame flicker after first detection (K10) by holding the last pose briefly; measure recovery after fast movement (K11) and improve it if the engine allows | Bench: no flicker on any clip; error and lag not worse (gate passes); recovery time reported — **done** with trade-offs: start flicker gone on 12 of 14 clips, tilt jitter +0.13 px and resting-phone shake +0.12 px accepted (baselines updated, K10); lag unchanged; recovery after slowing needs a new clip (K11) |
| 3.4 | Phone orientation (K9): content stays right when the phone is turned sideways | Automated (emulated Android held sideways: outline within 4 px) — **done**; real phone in 3.6 |
| 3.5 | Speed: on-screen and downloadable per-frame timing. Rule from ADR 0001: if the engine cannot keep up with a 30 fps camera, it processes every second frame while drawing stays at full rate | Speed line + report + every-second-frame rule built and tested on the PC; phone numbers in 3.6 |
| 3.6 | **One bundled phone session:** founder's Android (≈10 min) + one iPhone via a hosted test link (friend). Track the photo still, moving, sideways; check the outline sits on the photo edges (camera field of view, K3) | Results in `docs/testing/`; outline visibly on the photo edges on both phones |
| 3.7 | Docs: ARCHITECTURE, TESTING, KNOWN-ISSUES, ADR 0001 risks updated | Written |
| Exit | Bench: passes the gate and removes the start flicker. Android + one iPhone: tracks the photo, keeps up with the camera, outline on the photo edges | — |

Not in Phase 3: MindAR as a shipped fallback (stays in the bench only, per ADR 0001 "no new work"), video content (Phase 4), in-app browsers (before the pilot). Optional during 3.1: one bench run of engine `0.1.1-alpha.1` (published 2026-11-23) — adopt only if better and no longer alpha.

## Phase 4 — Video AR, first sellable offer: **in progress — 4.1–4.5 done on the PC (2026-12-07); 4.6 guide ready, 4.7 accepted + page support ready (2026-12-08); published site passes the browser tests; **phone checks passed on Android and iPhone (2026-12-14)**; open: Cloudflare + domain later, before the first paying customer ([docs/hosting-setup.md](docs/hosting-setup.md))**

Goal: a customer scans a link, points the phone at their printed photo, and a video plays exactly on the photo, with sound. The founder builds each experience by hand ("concierge") — no upload site yet (Phase 10).

| Step | What | Done when |
|---|---|---|
| 4.1 | The whole printed photo, not only the 3:4 area the engine tracks: `prepareTarget` also reports where the full photo lies in the tracker's coordinates | Unit tests: square, landscape, portrait photos — **done** |
| 4.2 | Video on the photo: a video plane fitted to the photo (fill or fit), plays while the photo is in view, keeps its place briefly when lost | Unit test on the fitting maths — **done** (video pauses while the photo is out of view) |
| 4.3 | `apps/viewer`: the customer page. `?e=<name>` loads `experience.json` (photo, video, fill/fit, loop) → Start → tracking + video, sound after the tap (phone autoplay rules), loading progress, clear messages | Works with a demo experience — **done** (generated demo photo + video) |
| 4.4 | Automated check: Chrome's simulated camera shows the synthetic photo; the video plays and sits on the photo | Playwright: video time advances, video corners within a few px of the photo — **done** (within 4 px) |
| 4.5 | Published with the test page (`/framear/v/?e=demo`); how to make a new experience written down | Founder can make one by following the doc — doc: [docs/experiences.md](docs/experiences.md); demo live at `/framear/v/?e=demo` |
| 4.6 | **One bundled phone session** (Android + iPhone): Phase 3 checks (lag fix, speed, iPhone picture copy) + a video experience on a print | Results in `docs/testing/` — guide ready: [phase4-phone-session.md](docs/testing/phase4-phone-session.md). **Android passed 2026-12-09** (tracking 83–86 %, video + sound, pause/continue; camera zoom fixed, K17) — [phone-results.md](docs/testing/phone-results.md). A link tapped in WhatsApp opened in Chrome on this phone (works); WhatsApp's own browser untested. **iPhone Safari tracking passed 2026-12-10** (86–89 %, outline on the edges, engine 31 ms). **iPhone video + sound passed 2026-12-14** — **done** |
| 4.7 | Hosting customer videos: they must **not** go into the public repository. Decide with the founder: Cloudflare R2 (ADR 0004, free tier) or another private store | Decision recorded — **accepted** in ADR 0004 (amendment 2026-12-08): customer page + R2 on own domain (GitHub Pages forbids business use); page loads from the store (`VITE_CONTENT_URL`, e2e tested) |
| Exit | A demo experience stable on Android + one iPhone; founder can build one for a customer | — |

## Phase 5 — 3D models on the photo: **complete (2026-12-14)**; 3D on an iPhone and loading over mobile data not tested

Started by the founder's decision before the iPhone check of video + sound (Phase 4); that check passed the next day, 2026-12-14.

Goal: the same customer page shows an animated 3D model (GLB file) on the printed photo, with or without a video.

| Step | What | Done when |
|---|---|---|
| 5.1 | `renderer-three`: load a GLB (plain or Meshopt-compressed), size it to the photo, stand it on a photo lying on a table or face the viewer from a photo on a wall, neutral room light, play its animation | Unit tests on the size maths — **done** |
| 5.2 | `apps/viewer`: `model` in `experience.json`, alone or with `video`; the loader is downloaded only when an experience has a model | A demo with our own model works — **done** (`?e=demo-3d`) |
| 5.3 | Automated check: the model is on the photo, visible, and its animation runs | Playwright — **done** (both placements; photo corners within 4 px) |
| 5.4 | Model limits and how to prepare a model written down (Google's limits for phone AR: 10 MB, 100,000 triangles, 2048 px textures) | **done** — [docs/experiences.md](docs/experiences.md) |
| 5.5 | Founder's Android over Wi-Fi (live view): looks right, load time, speed | Results in [phone-results.md](docs/testing/phone-results.md) — **done 2026-12-14**: 4.2 MB / 100,000 triangles loads in 1.2 s over Wi-Fi, tracker 25 ms/frame, smooth |
| Exit | Models load within the agreed time on a mid-range phone and tracking keeps up | **Agreed by the founder 2026-12-14:** "Tap to start" within 5 s on 4G (10 Mbit/s) for a model up to 5 MB (calculated, about 4–5 s; not measured on mobile data) |

Not in Phase 5: models without a photo (Phases 6 and 7, including iPhone USDZ files), tapping or turning models, an upload site (Phase 10).

## Phase 6 — AR without a photo, Android: **in progress — 6.0–6.3 done on the PC (2026-12-15); next: phone test 6.4**

Goal (ADR 0002): on Android, the customer points the phone at the floor or a table, taps, and the 3D model stands there, the same model file as in Phase 5. iPhones keep Apple's own viewer (Phase 7).

| Step | What | Done when |
|---|---|---|
| 6.0 | Check page `archeck.html`: can this phone and browser start AR, find a surface, keep a placed box in place | **done** on a Galaxy S25 Ultra, Samsung Internet: surface in 3 s, 89 frames/s, box stays (phone-results.md). Not yet: Chrome, Brave, the founder's other Android |
| 6.1 | `renderer-three`: an AR mode on the browser's own drawing loop (WebXR): surface ring, tap to place, model at its real size, room light | Placement maths unit-tested — **done** (`startFloorAR`, `faceViewer`) |
| 6.2 | `apps/viewer`: `"mode": "floor"` in `experience.json` with a model; a clear screen when the phone cannot do it (and on iPhones until Phase 7) | Demo `?e=demo-floor` — **done** |
| 6.3 | Automated check with a WebXR emulator in Chrome on the PC (a test-only dev tool, to choose) | Playwright: surface found, tap places the model where the ring was — **done** with Meta's IWER (MIT, test-only): the model stands on the floor in front, its animation runs; phones without AR get the message |
| 6.4 | Phones: the Samsung (Samsung Internet + Chrome), the founder's other Android (Chrome + Brave) | Results in phone-results.md |

Not in Phase 6: moving, turning or resizing a placed model with fingers; several models; saving where it was placed.

## Later phases
6 Android WebXR markerless · 7 iOS markerless re-check · 8 SDK packaging · 9 Studio site · 10 Uploads/publishing/QR/accounts (database decision) · 11 Payments/dashboard · 12 Pilot (in-app browser check first).

### Asked for by the founder, to build in Phase 10 (added 2026-12-15, not started)
**Order form: the customer gives their video in one of two ways** (example seen by the founder in a photo-gift shop's order form):
1. **Upload a file:** MP4 or MOV, up to 200 MB.
2. **Or paste a link:** Google Drive, YouTube or Instagram.

To settle when it is built [all A, not researched yet]:
- The AR page needs the video as a **file** it can draw on the photo. A link alone is not enough: the video behind it has to be fetched and stored first.
- **Google Drive:** probably workable if the customer shares the file with "anyone with the link"; check large files.
- **YouTube and Instagram:** check whether their terms allow fetching a video at all, also for the customer's own video. If not: accept the link only as a note for the founder and ask the customer for the original file.
- Every video has to be converted to the page's format (H.264, up to 1080 px, at most 20 MB: docs/experiences.md), so 200 MB uploads and MOV files need a conversion step and somewhere to run it.
- Customers must confirm that the photo and video are theirs to use.
