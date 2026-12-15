# Testing

Setup once: Node 24, then `corepack pnpm install` (pnpm runs through Node's built-in Corepack; no global install needed).

| Command | What it checks | Status (2026-12-04) |
|---|---|---|
| `corepack pnpm test` | Unit tests (Vitest), next to the code: in-app browser detection, projection maths vs an independent pinhole + CSS-cover model, lens from a projection, tracker pose maths vs the Phase 0 formula, target crop, main back camera, 3D model size, model facing the viewer, benchmark regression gate | 30/30 pass (2026-12-15) |
| `corepack pnpm typecheck` | TypeScript across all packages and apps | passes |
| `corepack pnpm build` | Production build of the playground | passes (Three.js makes the page ~132 KB gzip) |
| `corepack pnpm phone` | Phone sessions on the same Wi-Fi: both pages from this PC at `https://<PC address>:5173/` (accept the certificate warning once). Add `?live` to a page and it sends its state and a screen snapshot about once a second to `test-results/live/` (log.jsonl, frame-NNNN.jpg). `camtest.html`: one picture per back camera and size, to compare lenses | Used 2026-12-09 (founder's Android) |
| `corepack pnpm e2e` | **Customer page** (`/v/?e=demo`): the demo video plays and its corners sit within 4 px of the photo; the same experience loaded from a stand-in customer store on another address (`localhost:5198`, cross-origin) does too; the 3D demo stands on the photo, is visible and its animation runs (plain file on a table; Meshopt-compressed file on a wall, from the stand-in store); floor AR in Meta's WebXR emulator (IWER, a headset in a synthetic room: the model lands on the floor in front and animates) and its message where AR is missing; a missing model and a wrong link shows a clear message. Plus the test page: Playwright + the Chrome installed on this PC, with Chrome's simulated camera: camera starts, scene draws, video and canvas fill the screen, **Record 10 s** saves a full-length video, **Track mode** (synthetic `static` clip as the camera): outline within 4 px of the true photo corners on desktop and as an Android phone held sideways, picture and outline from the same camera frame, camera picture visibly drawn (a black picture once passed the other checks), speed line and report download; camera reopen (fixme) | 15 pass, 1 fixme (2026-12-15). Against the published site: set `E2E_URL=https://girzyar-studio.github.io/framear/` (PowerShell: `$env:E2E_URL=...`) — 5 pass, store test skipped (local only), 2026-12-08. Tests run one at a time with up to 2 retries for the simulated-camera problem below; retried tests show as "flaky" |
| `corepack pnpm bench` | Tracking benchmark + regression gate (`apps/bench/README.md`): synthetic set with exact answers plus imported phone clips. Engine `8thwall` is the shipped `ImageTracker` | passes; baselines updated in Phase 3.3 for the start-flicker fix (reasons in KNOWN-ISSUES K10) |
| `corepack pnpm bench:import VIDEO PHOTO` | Turns a phone recording into a benchmark clip | verified on a simulated-camera recording |
| GitHub Actions (`.github/workflows/pages.yml`) | On every push to `main`: type check, unit tests, build, then publish the test page on GitHub Pages. Browser tests and the bench run locally only (simulated camera / Python) | passes (first run 2026-12-07); test page https://girzyar-studio.github.io/framear/ |
| `corepack pnpm phone` | Builds the playground and serves it over HTTPS on the LAN (port 5173) for phone testing; self-signed certificate, so the phone shows a warning once. Preferred over `dev` for phones (no live-reload connection) | — |
| `corepack pnpm dev` | Dev server with live reload (also on the LAN) | — |

## Real-device results
| Date | Phone / browser | Result |
|---|---|---|
| 2026-12-04 | Founder's Android, Brave | Playground: camera 720x1280 @ 60 fps, cube drawn, camera returns after app switch; capabilities: WebGL2, WASM SIMD, WebXR AR yes; Quick Look no |
| 2026-12-04 | Founder's Android | **Record 10 s**: 4 clips of 9.97–10.02 s, ~33 fps, full length (received via WhatsApp, which shrank them to 478x850 H.264). Clips showed the PC screen, not a printed photo, so they could not be scored |
| 2026-12-04 | Founder's Android, Brave | 4 benchmark clips (720x1280, ~60 fps) of the design on the PC monitor → real-clip baseline; results in `docs/testing/real-clips/README.md` |

## What the simulated camera does and does not prove
It proves the page works end to end in Chrome. It does **not** prove anything about phone cameras, Safari, speed or tracking. Phase exit checks are done on a real phone.

## Known test-rig problem (2026-12-04)
Chrome's simulated camera intermittently refuses a page with "Requested device not found" (seen in 2–6 of 12 suite runs, depending on setup). Investigated:
- Plain camera requests in fresh pages: 40/40 OK, so not FrameAR code in general.
- A page closed with the camera still open blocked the next page 19/20 times → FrameAR now releases the camera on `pagehide` (real fix, kept): 20/20 OK after.
- A retry after 500 ms did not help (removed). Testing the built page instead of the dev server did not help (kept: it matches what phones get).
- Last step: one fresh Chrome per test. Founder decided to verify on a real phone instead of spending more time here.
- Recording test (2026-12-04): with tests running in parallel, two Chromes' simulated cameras cut each other off (a recording stopped after 1.3 s; a recorder could not start). The playground tests now run one at a time (`workers: 1`), the recording test checks the camera is live first and may retry twice. After that: 3/3 suite runs clean, recordings 9.95 s.
- That run also found a real page gap, now fixed: when the camera stops, the browser ends a recording by itself; the page used to say "Saved" anyway and now reports the early stop.

## Visual check
`test-results/playground.png` (written by the e2e test) must show the camera picture with the green cube. A blank screen once passed every other check (container size bug, fixed; the test now checks element sizes).

## Phase 0 tooling
See `AI-SESSION.md` and `tools/bench-web/README.md`.
