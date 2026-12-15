# FrameAR architecture

Decisions behind this: [docs/decisions/](docs/decisions/). Long version: [feasibility report §5](docs/research/phase-0-feasibility.md).

## Principle
Tracking produces **poses**; rendering consumes **poses**; neither knows about the other. Only `packages/tracking-image` (Phase 3) will know about 8th Wall.

## Packages (Phases 1–3)

```
packages/core             contracts + browser basics, no 3D, no tracking engine
  tracking.ts             Pose, TrackingState, TrackingBackend (the contract every tracker implements)
  camera.ts               Camera: rear camera into a <video>; reopens after app switch; releases on page close
  capabilities.ts         detectCapabilities(): camera, WebGL2, WASM SIMD, WebXR AR, Quick Look, in-app browser
packages/renderer-three   Three.js drawing
  floor.ts                startFloorAR(): AR without a photo on the browser's own WebXR loop (ring, tap to place, model faces the viewer)
  model.ts                loadModel(): a GLB sized to the photo (table or wall), with animation; the loader is fetched only when used
  projection.ts           coverProjection(): 3D camera that matches the CSS-cropped video exactly
  video-plane.ts          createVideoPlane / videoFit: a video laid over the whole photo (fill or fit)
  renderer.ts             ARRenderer: <video> behind a transparent WebGL canvas, render loop, resize/rotation
packages/tracking-image   image tracking: FrameAR's pinned copy of the 8th Wall engine 0.1.0 (vendor/, MIT, 2 files)
  image-tracker.ts        ImageTracker (TrackingBackend): frames in → Pose (target → camera); bridges the engine's start dropout
  target.ts               photo → 480x640 grayscale target
  pose.ts                 pose maths; target space = tracked 3:4 crop centred, 1 unit tall, 0.75 wide
                          (photoInTarget: where the whole photo lies, incl. turning back landscape photos)
apps/playground           test page for phones: Start → camera + spinning cube + capability list; Record 10 s (benchmark clips);
                          optional photo → Track mode (outline + cube on the photo, speed line, report download)
apps/viewer               the customer page (Phase 4): ?e=<name> → built-in experiences/<name>/ or the customer store (VITE_CONTENT_URL) → tap → video and/or 3D model on the photo;
                          published at /v/ next to the test page. How to make one: docs/experiences.md
apps/bench                tracking benchmark + regression gate (corepack pnpm bench); see apps/bench/README.md
tools/                    Phase 0 measurement tooling (Python + browser), unchanged
```

## How a frame is drawn
1. `Camera` plays the rear camera in a `<video>` element.
2. `ARRenderer` shows the **whole** camera picture, as large as fits and centred (bars fill the rest; never cropped, because a cropped picture looks zoomed in — founder, 2026-12-08), and puts a transparent Three.js canvas exactly on top. Camera frames are **not** copied into WebGL just to draw the background (that copy cost ~9 ms/frame on an iPhone in Phase 0).
3. Every frame, `ARRenderer` checks the screen size and video size; when either changes (rotation, resize) it re-places video and canvas and rebuilds the projection with `coverProjection` (view = the picture's box, so no crop), so 3D content lines up with the picture.
4. The loop runs through `renderer.setAnimationLoop`, the same mechanism Three.js uses for WebXR — so Android markerless (Phase 6) can reuse the scene with the browser's XR loop.

## How tracking reaches the screen (Phase 3)
1. The app calls `ImageTracker.processFrame()` once per **new camera frame** (the screen may refresh faster). The camera `<video>` goes straight into the engine's GPU texture — no canvas copy.
2. The engine answers one frame later (latency 1); poses carry the timestamp of their own frame. Right after detection the tracker bridges the engine's short dropout by continuing the last motion (state `limited`).
3. The renderer draws the camera picture from frames captured together with each tracked frame, shown one frame late (`syncBackground` / `captureFrame`), so picture and content always come from the same camera frame; the `<video>` stays playing but invisible. `applyPose()` gives a Three.js object the photo's space; the renderer uses the tracker's lens (`longSideFovFromProjection`) so drawing matches tracking.
4. If the engine takes more than 80 % of a camera frame, the playground processes every second frame (ADR 0001); drawing stays at full rate.
5. Engine files are served untouched from `packages/tracking-image/vendor` (Vite `publicDir` in each app): Vite's dev server rewrites scripts it processes, which breaks `xr.js`.

## Camera field of view
Browsers do not report the lens. Without tracking, `coverProjection` uses an estimate: 65° across the video's long side (`DEFAULT_LONG_SIDE_FOV_DEG`). In Track mode the tracker's own lens model is used. Whether either matches a real phone is checked in the Phase 3 phone session (KNOWN-ISSUES K3).

## Not built yet
WebXR markerless (Phase 6), packaging as an SDK (Phase 8), Studio (Phase 9+).
