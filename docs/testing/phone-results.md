# Phone results — live engine comparison (`tools/bench-web/live.html`)

## Session 1 — 2026-11-25, Android 10, Chrome 157 (model not reported by the browser)

Founder's own print. Camera settings were not captured (page bug, fixed after this session). One phone, one session: indicative only.

| engine | test | engine fps | tracked | losses | shake px (RMS frame-to-frame) | sway range px | usable? |
|---|---|---|---|---|---|---|---|
| 8th Wall | still (run 3) | 26.2 | 100 % | 0 | **0.31** | 14.9 | yes |
| MindAR default | still | 20.0 | 100 % | 0 | 1.30 | 52.1 | yes |
| MindAR low-jitter preset | still | 21.0 | 100 % | 0 | 0.45 | 23.7 | yes (smoothed: hides lag) |
| 8th Wall | still (runs 1, 2) | 26–29 | 63 % / 0 % | 1 / 0 | — | 150 | no: phone moved / target not in view |
| 8th Wall | moving | 26.8 | 49 % | 5 | — | — | not comparable |
| MindAR default | moving | 19.1 | 59 % | 5 | — | — | not comparable |
| MindAR low-jitter preset | moving | 19.3 | 44 % | 4 | — | — | not comparable |

Shake px is in engine pixels (frame scaled so the long side is 640 px).

### What it tells us
1. **Still shake: 8th Wall 0.31 px vs MindAR default 1.30 px (≈4×)** — the same direction and size as the synthetic benchmark (2.5–6×). First real-camera confirmation, one run each.
2. **Speed:** 8th Wall ran at ~26 fps (≈38 ms per loop); MindAR ~20 fps (≈50 ms per loop) even though its measured step was only ~8 ms → hidden cost (likely MindAR's GPU work landing in the frame copy). The page now records full per-frame work (`busyMs`) to pin this down.
3. **Moving tests are not usable yet:** every engine lost the target 4–5 times with ~50 % tracked, in long gaps (36–53 frames ≈ 2 s) — the print most likely left the screen. Protocol on the page now says to keep the whole print in view.
4. The MindAR "low-jitter" preset looks calm when still (0.45 px) but the synthetic benchmark showed it lags 12–34 px when moving — do not use it.

### Still needed
- Repeat with the updated page: still test with the phone resting, moving test keeping the print in view, all engines.
- ~~iPhone session~~ — first iPhone session done remotely (session 2 below); 8th Wall still untested on iPhone.
- Phone model name (Settings → About phone), since Chrome hides it.

## Session 2 — 2026-11-25, iPhone 17 Air (remote tester), Safari

User agent says iOS 18.7 / Safari 27.0.1 (assumption: newer iOS versions freeze the OS number in the user agent, so the real iOS may be newer). Camera: "Back Dual Wide Camera" 720×1280 @ 30 fps, engine input 360×640. Run via the public test site. **Only MindAR was run — no 8th Wall result.**

New columns from `tools/bench-web/analyze_live.py`: **shake** = RMS of corners around a 7-frame moving average (fast wobble only); **drift** = distance the smoothed outline travels during the test (slow hand motion). The file's own jitter number mixes both.

| engine | test | engine fps | step ms | busy ms | tracked | losses | jitter (file) | shake | drift px |
|---|---|---|---|---|---|---|---|---|---|
| MindAR default | still | 30.2 | 11.0 | 13.8 | 100 % | 0 | 8.02 | 4.17 | 654 |
| MindAR default | moving | 25.2 | 15.1 | 18.2 | 66 % | 3 | 9.28 | — | 629 |
| MindAR raw | still | 30.0 | 11.0 | 14.0 | 100 % | 0 | 6.58 | 4.38 | 402 |
| MindAR raw | moving | 28.7 | 13.4 | 16.3 | 65 % | 1 | 6.92 | — | 483 |
| MindAR low-jitter preset | still | 30.0 | 11.2 | 13.9 | 100 % | 0 | 1.18 | 0.48 | 92 |

Session 1 (Android) with the same new columns, still tests: 8th Wall shake 0.17, drift 20 · MindAR default 0.86, drift 59 · MindAR preset 0.12, drift 36.

### What it tells us
1. **MindAR works on iPhone Safari** (verified, one device): it found and tracked the print, 100 % on the still tests, at the camera's full 30 fps with ~11 ms per step. That is faster than the Android phone (~20 fps).
2. **The iPhone "still" tests were not still:** the outline drifted 400–650 px in 5 s (Android: 20–60 px), and one run had the print upside down. So the iPhone shake numbers include hand movement and **cannot be compared with Android**. Shake on a phone resting on something is still unknown for iPhone.
3. **8th Wall on iPhone is untested** — the most important missing number. Tester reports it was tried but no error was shown. The page could hang silently (no time limit on the engine script becoming ready; engine/loop errors went only to the console). Fixed afterwards: every stage and error now shows on screen and is saved in the results file (`log`).
4. Moving tests: ~65 % tracked, 1–3 losses — same "print left the screen" pattern as Android; not comparable.

### Still needed (iPhone)
- 8th Wall still + moving on the same iPhone; if it fails, the on-screen error text or a screenshot.
- MindAR default still test with the phone resting on something.
- Model and iOS version (Settings → General → About); `device-probe` report.

## Session 3 — 2026-11-26, same iPhone (remote tester), Safari — 8th Wall

Page with on-screen stage log. Sources: one results file, a screen recording, two screenshots. **Target was not a print:** the tester photographed a real scene (steel cup on a sill in front of patterned fabric; in a second run, a bucket on a green tarp) and pointed the phone at that scene. Phone hand-held.

Start-up log: engine script loaded, engine started and target loaded in **~0.3 s** total (20.3 → 20.6 s). No errors.

| engine | test | engine fps | step ms | p95 | busy ms | tracked | losses | shake | drift px |
|---|---|---|---|---|---|---|---|---|---|
| 8th Wall | still | 29.6 | 30.5 | 33 | 32.6 | 92 % | 1 (12-frame gap) | 5.46 | 710 |
| 8th Wall | moving | 28.1 | 31.6 | 34 | 33.9 | 79 % | 1 (60-frame gap) | — | 755 |
| 8th Wall (tarp scene, screenshot only, no file) | still / moving | 30.4 / 29.8 | 29 / 30.7 | — | — | 100 % / 100 % | 0 / 0 | — | — |

### What it tells us
1. **8th Wall works on iPhone Safari** (verified, one device, two scenes): starts in ~0.3 s, finds and tracks the target at the camera's 30 fps.
2. **But it costs ~30 ms per frame on this iPhone** — vs MindAR 11 ms on the same iPhone and 8th Wall 12.5 ms on the Android phone. 30 ms nearly fills the 33 ms frame budget, leaving almost no time to draw AR content. **Biggest new risk for choosing 8th Wall.** Cause unknown. Candidates (unverified): Safari's slower GPU upload/read-back of each frame, the harness stepping the engine twice per frame (`tick(); tick()`), or slower WebAssembly in Safari.
3. Shake numbers are not comparable: hand-held (drift 700+ px) and a 3D scene instead of a flat print — a flat-image tracker can only approximate a 3D scene.

### Still needed (iPhone)
- Same iPhone, **printed photo** (or the photo shown on a laptop screen), phone **resting on something**, both engines.
- Find where 8th Wall's 30 ms goes on Safari (see point 2) before ADR 0001 — tooling ready, see below.

### Investigation: where does 8th Wall's time go? (2026-11-26, desktop only so far)
The page now records, per frame, the CPU time of uploading the frame to the GPU (`uploadMsMean`) and of each engine call (`tickMsMean`: per pass, [before-render, after-render] ms), and offers **"8th Wall, 1 pass per frame (experiment)"**.

Desktop Chrome, simulated camera, still test (verified):

| mode | ms/frame | upload | pass 1 [pre, post] | pass 2 [pre, post] | tracked |
|---|---|---|---|---|---|
| 2 passes (default) | 13.0 | 2.0 | [2.2, 4.2] | [6.4, 0.1] | 100 % |
| 1 pass | 10.8 | 1.9 | [6.9, 3.9] | — | 100 % |

Synthetic harness (static, slow, fast_blur, tilt): 1 pass gives **identical accuracy** to 2 passes and the same time per frame (15.3–17.0 ms both), but returns each pose **one frame later** (lag test best shift 1 → harness latency set to 2; re-checked: best shift 0 on all four). So on desktop the second pass is not the cost — the work is per frame, split across passes. 1 pass only helps if Safari behaves differently. `python tools/phase0/score.py --lag GT PRED` is the alignment check.

Next: same iPhone runs "8th Wall" and "8th Wall, 1 pass" still tests; the file's `uploadMsMean` / `tickMsMean` show whether the 30 ms is upload, engine processing, or the extra pass.

## Session 4 — 2026-11-27, same iPhone (remote tester), Safari — 8th Wall timing breakdown

**First test on the real use case:** a printed photo in a frame on a wall. Phone hand-held (drift 460–830 px), so shake not comparable. Only the default 2-pass mode was run.

| test | tracked | losses | step ms | upload | pass 1 [pre, post] | pass 2 [pre, post] |
|---|---|---|---|---|---|---|
| still | 40 % (searched for the first 81 frames, then tracked to the end) | 1 | 26.1 | 3.5 | [3.7, **20.9**] | [1.5, 0.0] |
| moving | **100 %** | 0 | 27.7 | 3.7 | [3.8, **22.0**] | [1.8, 0.0] |

Desktop Chrome for comparison: upload 2.0, pass 1 [2.2, 4.2], pass 2 [6.4, 0.1].

### What it tells us
1. 8th Wall tracked a framed print on a wall through a 10 s hand-held moving test with no loss (one run).
2. **~21 of the ~26 ms is inside pass 1's after-render call** (`XR8.runPostRender`), the same whether searching (20.5 ms) or tracking (21.6 ms) — a fixed per-frame cost. On desktop that call takes ~4 ms.
3. Pass 2 costs only ~1.5 ms, so the 1-pass mode cannot fix this (1-pass not run on iPhone; not needed).
4. Frame upload is 3.5 ms — not the problem.

### Next measurement (built, verified on desktop only)
The page now times every call where the page waits for the GPU to return pixels (`readPixels`, `getBufferSubData`, `clientWaitSync`, `finish`): `gpuWaitMsMean`, `gpuWaitCallsMean`. Desktop: 3 calls, 2.7 ms per frame. On the iPhone: if most of the 21 ms is GPU wait → Safari read-back stall (possibly avoidable); if not → the engine's own computation is slow in Safari (a real cost of 8th Wall on iPhone). Limit: calls made inside a Web Worker would not be counted.

## Session 5 — 2026-12-03, iPhone (remote tester), Safari — GPU read-back timing

**iPhone X (about 8 years old) — sessions 2–4 were an iPhone 17 Air (models from the founder):** user agent says Safari 18.7.9 (before: 27.0.1) and the camera is "Back Camera" (before: "Back Dual Wide Camera"). To confirm with the tester. Phone hand-held but steadier (still-test drift 218 px).

Reading note: the frame upload happens *inside* pass 1's before-render call, so pass-1 "pre" includes the upload (true in every session).

| test | tracked | losses | step ms | upload | pass 1 pre (incl. upload) | pass 1 post | pass 2 pre | GPU read-back wait | shake |
|---|---|---|---|---|---|---|---|---|---|
| still | 100 % | 0 | 23.3 | **10.6** | 11.0 | 5.2 | 7.2 | **4.8 ms, 1 call** | 1.34 |
| moving | 94 % | 1 | 23.5 | 10.6 | 11.0 | 5.2 | 7.2 | 4.8 ms, 1 call | — |

Start-up: engine script 2.1 s, start 1.2 s (first load on this phone; session 3 was 0.3 s in total).

### What it tells us (this phone)
1. 23 ms per frame splits into: **frame upload ~10.6 ms**, **GPU read-back ~4.8 ms**, **engine work ~7–8 ms**. No single culprit.
2. The upload is our own code: each frame is uploaded twice (to the engine's compute texture and its draw texture). We never use 8th Wall's renderer, so the second upload may be removable — **possible ~5 ms saving, unverified**.
3. The GPU read-back (one call per frame) is Safari waiting for the GPU; only reducible by changing what the engine reads back (inside the engine).
4. Sessions 2–4's iPhone spent 21 ms in pass 1's after-render; on this phone that call takes 5.2 ms. If these are two different iPhones, the cost varies a lot between models — we cannot say which is typical without more devices.

### Change after session 5: single frame upload (2026-12-03, verified on desktop only)
`eighthwall.js` now uploads each frame only to the engine's compute texture, not also to the draw texture used by 8th Wall's own renderer (which we never use).
- Accuracy: all 10 synthetic sequences score **identically** before and after (every metric except ms/frame); alignment unchanged (lag test best shift 0 on slow, fast_blur, tilt).
- Desktop Chrome, simulated camera, 2 runs each: upload **1.45 → 0.75 ms**, step 9.45 → 8.85 ms, tracked 100 %.
- Harness ms/frame across the full synthetic run went *up* (e.g. 12.0 → 14.2 on slow) in a run made right after the "before" run; the per-part timing above shows the upload itself halved, so this is read as machine-load noise. Unverified on phones: next iPhone run should show upload ≈ half of 10.6 ms.

## Session 6 — 2026-12-03, same iPhone as session 5 — single frame upload

| test | tracked | losses | step ms | upload | pass 1 pre (incl. upload) | pass 1 post | pass 2 pre | GPU wait | shake |
|---|---|---|---|---|---|---|---|---|---|
| still | 100 % | 0 | 22.1 | 9.2 | 9.7 | 5.1 | 7.3 | 4.6 | 3.07 |
| moving | 100 % | 0 | 22.6 | 9.3 | 9.7 | 5.0 | 7.8 | 4.6 | — |

### What it tells us
1. Dropping the second upload saved only **~1.4 ms** (upload 10.6 → 9.2; step 23.3 → 22.1). Tracking unchanged (100 %, 0 losses in both tests).
2. So on Safari the **one remaining upload itself costs ~9 ms** — vs 0.75 ms on desktop Chrome. Hypothesis (unverified): uploading from a 2D canvas is slow in Safari (the canvas has to be copied back from the GPU first). The test page copies each camera frame into a canvas before the engine sees it; a real product would upload straight from the camera's video element, as 8th Wall's own camera module does. If true, ~9 ms of the iPhone cost is a test-page artefact, not an 8th Wall cost.
3. The engine's own share on this iPhone: GPU read-back ~4.6 ms + work ~7–8 ms ≈ 12–13 ms per frame.

## Devices and end of phone testing (2026-12-03)
- Sessions 2–4: **iPhone 17 Air** (Safari reports 27.0.1). Sessions 5–6: **iPhone X** (Safari 18.7.9). Session 1: Android 10 phone, model unknown.
- **Founder decision: no more phone tests in Phase 0.** Untested and accepted: iPhone steadiness with the phone resting, uploading straight from the video element, more models, in-app browsers. Carried as risks in [ADR 0001](../decisions/0001-tracking-engine.md).

## Session 2026-12-09 — founder's Android (Chrome 158, Android 10), live view over Wi-Fi

First session with the live view (`corepack pnpm phone`, pages with `?live`): the PC received the page state and a screen snapshot every second, so results were read during the test, not from files afterwards.

| check | result |
|---|---|
| Camera view zoomed? | Three causes found and fixed (K17): cropped display (2026-12-08), 16:9 request, and Chrome picking a zoomed lens ("camera 4" of back cameras 0/2/3/4, found with `camtest.html`). After the fix camera 0 opens at 960x1280; founder: **"looks normal"** |
| Tracking, own print, test page | found **83–86 %** over ~2 min of free handling; drops of 1–3 s when blurred or the print at the edge, always found again; engine 17–25 ms/frame (camera 4 had been 30–38 ms), camera 48–60 fps, every-2nd-frame mode |
| Video on the print (customer page, local-only experience from the founder's print + demo video, not committed) | plays on the print, covering the picture; founder: **hears the beep**; not muted after the tap |
| Point away and back | video pauses when the print is lost, continues within ~2 s when it is found again |
| Errors | none reported by either page |

| WhatsApp (link tapped in WhatsApp, Android) | WhatsApp handed the link to the phone's default browser (Chrome), so this was Chrome again: camera opens, print found within ~3 s, video plays, not muted. **WhatsApp's own in-app browser was not tested.** (A first try with the demo link showed "nothing": it was pointed at the founder's print, not the demo photo — expected.) |

Still open: one iPhone; WhatsApp's and Instagram's in-app browsers.

## Session 2026-12-10 — iPhone, Safari (model not reported), test page on GitHub Pages

Source: a 13 s screen recording sent by the founder (WhatsApp, 384x848). Target: the founder's picture shown on a laptop screen (not paper).

| check | result |
|---|---|
| Tracking (Track mode) | outline on the picture's edges in every checked frame (by eye, 3 frames), cube standing on it; found **86–89 %** |
| Speed (speed line) | engine 30–31 ms/frame, picture copy 0.0 ms, camera 31–32 fps, every-2nd-frame mode → ~15 pose updates a second |
| Camera view | whole 4:3 picture with bars above and below (no crop) |

What it shows: tracking works on an iPhone through FrameAR's own engine copy (first time; Phase 0 had only MindAR on iPhone). The feared iPhone picture-copy cost (~9 ms in Phase 0) does not appear (0.0 ms as measured on the main thread). Not checked: the video page and sound on the iPhone, sideways, paper instead of a screen.

## Session 2026-12-13 — founder's Android (Brave), 3D model: **started, not finished**

- Founder: the 3D model "looks good" on the phone. Which page and which photo were used is not known (asked, not answered), and **nothing was measured**: no load time, speed or tracking numbers.
- The live view did not work: the phone got ERR_ADDRESS_UNREACHABLE for the PC (192.168.31.51, Wi-Fi "GIRI"). The PC side was fine (server answering, firewall rule allows Node on this network type), but the PC did not see the phone on that Wi-Fi. Cause not confirmed: phone on another Wi-Fi, or the router keeping devices apart.
- Next time: check the phone's Wi-Fi name first; if it still fails, connect the PC to the phone's hotspot. The PC's address changes with the network.

## Session 2026-12-14 — iPhone, Safari (model not reported), customer page with video and sound: **passed**

Source: a 38 s screen recording with sound from the founder (kept local). Published page `/v/?e=demo`, mobile data (5G). Target: the demo photo on another phone's screen, in a dark room. The recording's sound was compared with the demo video's own tone (440 Hz).

| check | result |
|---|---|
| Opening | link tapped in WhatsApp opened in **Safari** (so WhatsApp's own browser is still untested); "Tap to start" ready about 2 s later |
| Video on the photo | plays, covering the photo, in every checked frame |
| Sound | the 440 Hz beep is in the recording whenever the video plays, silence otherwise: sound works on the iPhone |
| Point away and back (twice) | video and beep stop, then continue; about 0.5 s after the photo was fully in view again |
| Bright screen in a dark room | the photo is overexposed for a moment at first; found all the same |
| Bug found | during "Getting ready…" the camera picture showed at its raw size (zoomed in) for under half a second. Fixed the same day: the picture is fitted from its first moment (K17), e2e test added |

Not checked on the iPhone: the 3D model, a paper print, sideways. Never recorded on any real phone: sideways.

## Session 2026-12-14 (evening) — founder's Android, 3D models (step 5.5): **passed**, live view over Wi-Fi

Target: the founder's own print on a wall; local-only experiences (not committed), `place: wall`. Wi-Fi "Tenda_589F40". "Found" counts all samples, one a second, including those with the print out of view.

| | cake (the demo model) | heavy model at the guide's limits |
|---|---|---|
| Model | 340 KB, vertex colours only | 4.2 MB, 100,000 triangles, three 2048 px textures |
| Load + prepare, over Wi-Fi | **0.2 s** | **1.2 s** |
| Tracker, median (90 % below) | 27 ms/frame (38 ms) | 25 ms/frame (26 ms) |
| Found | 63 % upright (two long stretches with the print out of view), 79 % sideways | 79 % |
| Founder | — | "smooth" |
| Freeze when it first appears | — | none in the data (the page reported every second without a gap) |
| Errors | none | none |

- A heavy model does not slow the tracker down.
- **Phone held sideways, first time on a real phone (K9):** works with rotation locked (page stays upright) and with auto-rotate on (page 751x267, camera 1280x960); in the checked snapshots the cake sits on the print.
- Seen from below, the model shows its underside: right for something standing out from a wall.
- What a customer downloads besides the model, compressed: page 0.15 MB + tracking engine 1.6 MB.
- Not measured: loading over mobile data, a 3D model on an iPhone, drawing speed in frames per second (only the founder's eye).

## Session 2026-12-14 (night) — AR without a photo (WebXR), first check for Phase 6

Page: `/framear/archeck.html`. Source: a 25 s screen recording from the founder (kept local). **Phone: Samsung SM-S938B (Galaxy S25 Ultra), Android 17, Samsung Internet 31 (Chromium 148)**. By its screen shape not the Android phone of the earlier sessions (364x793 CSS px there).

| check | result |
|---|---|
| Browser says AR works / AR really starts | YES / YES; features: local, viewer, hit-test, dom-overlay, anchors |
| Speed | 81 frames a second (a first 2 s try) |
| Finds a surface | yes: light floor tiles and a dark desk mat; the ring lies flat on both and follows the phone |
| Tapping places a box | first try **no**: no box and no AR tap seen, while the Stop button's ordinary tap worked. Page changed to place boxes on ordinary taps. Second try (same phone, 2026-12-14, 28 s recording): **5 boxes placed**, surface found after **3.0 s**, **89 frames a second**; this time 14 ordinary taps and 15 AR taps (`select`) arrived, so why the first try failed is not known |
| Box stays in its place | **yes** (founder, walking around it) |

Open: Chrome and Brave; why the founder's other Android said yes on 2026-12-04 (Brave) and no on 2026-12-08 (browser not known: Brave calls itself Chrome).
