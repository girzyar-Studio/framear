# AI session handover

**Last updated:** 2026-12-08

## Where we are
- **Phase 0 complete.** ADRs 0001–0004 approved by the founder on 2026-12-03 (`docs/decisions/`).
- **Phase 1 complete (2026-12-04):** verified on the founder's Android phone in Brave (camera 720x1280 @ 60 fps, cube visible, camera returns after app switch; WebXR immersive-ar supported). Workspace (pnpm via `corepack pnpm`), `packages/core`, `packages/renderer-three`, `apps/playground`. See ARCHITECTURE.md, TESTING.md, KNOWN-ISSUES.md.
- Unit tests 4/4, typecheck, build pass; e2e main test passes 12/12 with one fresh Chrome per test; the camera-reopen e2e test is `fixme` (simulated camera flaky) — check on the phone.
- **Phase 2 complete (2026-12-04):** `corepack pnpm bench` (apps/bench) reproduces Phase 0 exactly, gate proven; playground **Record 10 s** verified on the founder's Android; 4 real clips scored (`docs/testing/real-clips/README.md`): resting phone 8th Wall 0.48 px shake vs MindAR 3.0; MindAR jumps to wrong positions when moving; 8th Wall 3-frame dropout confirmed (K10); neither recovers after fast motion (K11). Real clips are local only (git-ignored). 
- **Phase 3 in progress (approved 2026-12-05):** 3.1–3.5 done on the PC: `packages/tracking-image` (own engine copy, `ImageTracker`), playground Track mode, start-flicker bridge (bench baselines updated deliberately, K10), speed line + report + every-second-frame rule. **Waiting: phone session 3.6** (`docs/testing/phase3-phone-session.md`): founder's Android + one iPhone via a hosted copy of the playground. Open: K3 lens, K9 orientation, K11 recovery, K12 one-frame lag.
- **Phase 4 in progress (2026-12-07):** customer page `apps/viewer` (`/v/?e=<name>`), video on the whole photo (`photoInTarget`, `createVideoPlane`), demo experience, e2e checks; guide `docs/experiences.md`. 2026-12-08: bundled phone guide `docs/testing/phase4-phone-session.md` (also covers the open Phase 3 checks); 4.7 proposal in ADR 0004 (GitHub Pages forbids business use → customer page + R2 on own domain); the viewer loads customer experiences from a store set by `VITE_CONTENT_URL` (e2e: stand-in store on port 5198). Hosting accepted by the founder 2026-12-08: setup steps `docs/hosting-setup.md` (Cloudflare Pages project `framear-ar` from this repo, `pnpm build:customer`, R2 bucket `framear-media`). Founder (2026-12-08): test fully on GitHub Pages now, domain + Cloudflare later. `E2E_URL=https://girzyar-studio.github.io/framear/` runs the browser tests against the published site (passed 2026-12-08). 2026-12-08 phone test (Android, own print on a wall): camera view looked zoomed → ARRenderer now shows the whole picture (no cover crop; founder asked repeatedly, do not reintroduce cropping); print too far → not found (K16), on-screen text asks to fill half the screen. Second test the same evening, held close: 97 % found on the phone, still clip 99 %, moving clip 67 % (losses = motion blur, 30 ms indoor exposure; real-clips set 4). Still to test on phones: customer page (video + sound), one iPhone. 2026-12-09: live view over Wi-Fi (`corepack pnpm phone`, pages with `?live` post state + snapshots to test-results/live/; `camtest.html` photographs every back camera); found Chrome picks a zoomed back lens on the founder's Android → `mainBackCamera` (K17). Android passed all Phase 4 checks the same day, also when opened from WhatsApp, which handed the link to Chrome (phone-results.md); left: one iPhone. A local-only test experience `apps/viewer/experiences/luffy-local/` (founder's print, third-party art) is excluded via .git/info/exclude — never commit it. iPhone Safari tracking passed 2026-12-10 (screen recording: 86–89 %, engine 31 ms, picture copy 0.0 ms); left: iPhone video page + sound. No customer content in this public repo.
- **Phase 5 started (2026-12-13, founder: skip the iPhone video + sound check and go on; that check stays open, K15):** 3D models (GLB) on the photo: `loadModel` (renderer-three), `model`/`place`/`size`/`animation` in experience.json, demo `?e=demo-3d` (our own model), tested on the PC only. Next: founder's Android over Wi-Fi (looks, load time, speed). Reads plain and Meshopt-compressed GLB (gltf-transform, see docs/experiences.md), not Draco/KTX2.
- **GitHub CLI** (`gh`, installed 2026-12-08) is signed in as `girzyar-Studio` for every session on this PC: `gh run list`, `gh pr …` work. It was not set up as Git's login (`gh auth setup-git` deliberately not run) so the work account's Git login stays untouched; pushes from this repo use its own saved login.
- **Repository:** https://github.com/girzyar-Studio/framear (public; this folder, `Documents\framear`). Commit identity is set per repository to the account's GitHub no-reply address; the PC's global Git identity is the founder's **work** email — never commit without the local identity. Push auth: device code (`credential.gitHubAuthModes device`), because the default browser is signed in to the work account. Test page: https://girzyar-studio.github.io/framear/
- **Hosting (2026-12-07, founder):** public GitHub repo + GitHub Pages via `.github/workflows/pages.yml` (ADR 0004 amendment). Never commit `apps/bench/clips/` (clips, target images with third-party artwork/people). Founder's work email must not appear in public commits: publish under the new GitHub identity.
- Finding: 8th Wall takes frame orientation from the screen (K9); the bench emulates a portrait phone for portrait clips.
- Everything under `tools/` is Phase 0 measurement tooling (`tools/phase0/score.py` is also the bench's scorer).

## Decisions to respect
- Image tracking: 8th Wall open-source engine 0.1.0 (MIT), pinned own copy, behind FrameAR's `TrackingBackend`; MindAR adapter as fallback; never the 8th Wall SLAM binary (ADR 0001).
- Markerless: `<model-viewer>` first, own Android WebXR module in Phase 6, iPhone = AR Quick Look only (ADR 0002).
- One pnpm monorepo; start with `core`, `renderer-three`, `apps/playground` (ADR 0003).
- Hosting free-first: Cloudflare R2 + static web on free plans, own domain the only paid item, no database until Phase 10 (ADR 0004). Founder wants $0/month.

## Founder preferences
- No more phone test sessions were wanted at the end of Phase 0; keep real-device asks rare and bundled. The founder has an Android phone; iPhones (17 Air, X) were a friend's, reached remotely via the Netlify test site.
- Plain language, short answers, decisions explained simply.

## Known open risks (carry into later phases)
- 8th Wall costs 22–31 ms/frame on iPhones (≈9 ms of it likely our canvas→texture upload in Safari; uploading from the video element untested). Phase 3 acceptance check.
- In-app browsers: on the founder's Android, WhatsApp opens links in Chrome (works, 2026-12-09). WhatsApp's own in-app browser, Instagram, and iPhone untested (camera and Quick Look). Check before pilot.
- Camera field of view is estimated, not read from the phone (P0-8 moved to Phase 3).
- Plain/low-texture photos cannot be tracked by any engine → Studio target-quality score.

## Phase 0 tooling (still works)
- `python tools/phase0/synth.py --out tools/phase0/out` (dataset, ~1 min, git-ignored); `python tools/bench-web/run_headless.py` (all engines, headless Chrome); `python tools/phase0/score.py --all tools/phase0/out`, `--lag GT PRED`, `--selftest`.
- Phone pages: `tools/bench-web/live.html` (engine comparison, per-step timing), `tools/device-probe/`; `python tools/build_site.py` → `site/` for upload to a static host; `python tools/serve_lan.py` for same-Wi-Fi testing. `tools/bench-web/analyze_live.py FILE.json` summarises phone results.
- All phone results: `docs/testing/phone-results.md` (sessions 1–6).

## Rules for resuming
Read `ROADMAP.md`, then the ADRs. Work phase by phase; do not claim anything works on a phone until it was run on one. Update ROADMAP.md, AI-SESSION.md (and from Phase 1: ARCHITECTURE.md, TESTING.md, KNOWN-ISSUES.md) at the end of each task.
