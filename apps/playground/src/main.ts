import * as THREE from 'three';
import { Camera, detectCapabilities, liveReporter, type Capabilities } from '@framear/core';
import { ARRenderer, applyPose, longSideFovFromProjection } from '@framear/renderer-three';
import { ImageTracker, prepareTarget, TARGET_ASPECT, TARGET_CORNERS } from '@framear/tracking-image';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const status = $('status'), caps = $('caps'), startBtn = $<HTMLButtonElement>('start');

// Read by the Playwright test; also handy when debugging on a phone.
const state = { frames: 0, video: [0, 0], error: '', tracking: false, corners: [] as number[][], trackMs: 0, poseTime: NaN, pictureTime: NaN };
(window as unknown as { __playground: typeof state }).__playground = state;

function show(text: string, isError = false) {
  status.textContent = text;
  status.className = isError ? 'error' : '';
  if (isError) state.error = text;
}
const addRow = (k: string, v: unknown) => caps.insertAdjacentHTML('beforeend', `<tr><td>${k}</td><td>${String(v)}</td></tr>`);
window.addEventListener('error', (e) => show('Error: ' + e.message, true));
window.addEventListener('unhandledrejection', (e) => show('Error: ' + (e.reason?.message ?? e.reason), true));

// Filled in the background: the check can be slow, and Start must work at once (a tap before it finished used to do nothing).
let c: Capabilities | undefined;
detectCapabilities().then((caps) => {
  c = caps;
  Object.entries(caps).forEach(([k, v]) => addRow(k, v ?? 'none'));
  if (caps.inAppBrowser) show(`Opened inside ${caps.inAppBrowser}. If the camera does not start, open this link in Chrome or Safari.`, true);
});

startBtn.onclick = async () => {
  startBtn.disabled = true;
  const camera = new Camera();
  camera.onError = (err) => show('Camera could not restart: ' + (err as Error).message, true);
  try {
    show('Opening camera…');
    await camera.start();
  } catch (err) {
    show('Camera failed: ' + (err as Error).message, true);
    startBtn.disabled = false;
    return;
  }
  const s = camera.settings();
  addRow('camera', `${s?.width}x${s?.height} @ ${s?.frameRate} fps`);

  const ar = new ARRenderer($('stage'), camera.video);
  const cube = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), new THREE.MeshStandardMaterial({ color: 0x22c55e }));
  cube.position.set(0, 0, -0.5); // 50 cm in front of the camera
  ar.scene.add(cube);

  // Track mode: with a photo chosen, the cube sits on the photo inside a frame outline.
  const photo = $<HTMLInputElement>('photo').files?.[0];
  $('photoLabel').hidden = true;
  let tracker: ImageTracker | undefined;
  const anchor = new THREE.Group();
  if (photo) {
    show('Preparing photo and tracking engine…');
    try {
      const target = await prepareTarget(photo);
      tracker = new ImageTracker(camera.video, { id: 'photo', luminanceUrl: target.luminanceUrl });
      tracker.onError = (e) => show('Tracking error: ' + ((e as Error)?.message ?? e), true);
      await tracker.start();
      ar.syncBackground(tracker.latency); // picture shown with the pose that belongs to it (K12)
    } catch (err) {
      show('Tracking failed to start: ' + (err as Error).message, true);
      tracker = undefined;
    }
  }
  if (tracker) {
    const outline = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(TARGET_CORNERS.map(([x, y]) => new THREE.Vector3(x, y, 0))), new THREE.LineBasicMaterial({ color: 0x22c55e }));
    cube.geometry = new THREE.BoxGeometry(TARGET_ASPECT / 2, TARGET_ASPECT / 2, TARGET_ASPECT / 2);
    cube.position.set(0, 0, TARGET_ASPECT / 4); // standing on the photo
    anchor.add(outline, cube);
    ar.scene.add(anchor);
    anchor.visible = false;
  }
  let lastVideoTime = -1;
  const corner = new THREE.Vector3();
  // Speed (Phase 3.5): engine time per camera frame, camera frame interval, frames skipped.
  const perf = { copyMs: [] as number[], trackMs: [] as number[], cameraMs: [] as number[], cameraFrames: 0, processed: 0, tracked: 0, skipped: 0, everyOther: false };
  const median = (a: number[]) => { const s = a.slice(-60).sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0; };
  ar.afterRender = liveReporter(() => ({ page: 'test', ...state, status: status.textContent, stats: $('stats').textContent, camera: camera.settings(), screen: [innerWidth, innerHeight] }), [camera.video, ar.renderer.domElement]);
  ar.start((t) => {
    cube.rotation.z = t / 1000;
    if (!tracker) cube.rotation.set(t / 1500, t / 1000, 0);
    state.frames++;
    state.video = [camera.video.videoWidth, camera.video.videoHeight];
    // One engine step per new camera frame (the screen may refresh faster than the camera).
    if (tracker && camera.video.currentTime !== lastVideoTime) {
      if (lastVideoTime >= 0) perf.cameraMs.push((camera.video.currentTime - lastVideoTime) * 1000);
      lastVideoTime = camera.video.currentTime;
      // ADR 0001: if the engine cannot keep up with the camera, it works on every second frame (drawing stays at full rate).
      perf.cameraFrames++;
      if (perf.everyOther && perf.cameraFrames % 2) { perf.skipped++; return; }
      const c0 = performance.now();
      ar.captureFrame(t); // the same camera frame the tracker gets now
      perf.copyMs.push(performance.now() - c0);
      const t0 = performance.now();
      const [pose] = tracker.processFrame(t);
      state.trackMs = performance.now() - t0;
      perf.trackMs.push(state.trackMs);
      perf.tracked += pose ? 1 : 0;
      if (++perf.processed % 30 === 0) {
        const engine = median(perf.trackMs) + median(perf.copyMs), cam = median(perf.cameraMs);
        // shortcut: once on, stays on for the session (a phone rarely speeds up); revisit if phones flip between modes.
        perf.everyOther ||= cam > 0 && engine > 0.8 * cam;
        $('stats').textContent = `engine ${median(perf.trackMs).toFixed(1)} ms/frame · picture copy ${median(perf.copyMs).toFixed(1)} ms · camera ${cam ? (1000 / cam).toFixed(0) : '?'} fps · ${perf.everyOther ? 'every 2nd frame' : 'every frame'} · found ${Math.round((100 * perf.tracked) / perf.processed)} %`;
      }
      if (tracker.projection) ar.longSideFovDeg = longSideFovFromProjection(tracker.projection, state.video[0], state.video[1]);
      applyPose(anchor, pose);
      state.tracking = !!pose;
      state.poseTime = pose?.timestamp ?? NaN;
      state.pictureTime = ar.backgroundTime;
      // Where the outline's corners are on screen (CSS px), for the automated check.
      anchor.updateMatrixWorld();
      state.corners = pose ? TARGET_CORNERS.map(([x, y]) => {
        corner.set(x, y, 0).applyMatrix4(anchor.matrixWorld).applyMatrix4(ar.camera.projectionMatrix);
        const r = ar.renderer.domElement.getBoundingClientRect();
        return [r.left + (corner.x + 1) / 2 * r.width, r.top + (1 - corner.y) / 2 * r.height];
      }) : [];
    }
  });
  startBtn.hidden = true;
  recordBtn.hidden = false;
  const reportBtn = $<HTMLButtonElement>('report');
  reportBtn.hidden = !tracker;
  reportBtn.onclick = () => {
    const report = {
      page: 'FrameAR playground (Phase 3)', date: new Date().toISOString(), userAgent: navigator.userAgent,
      screen: { width: screen.width, height: screen.height, orientation: screen.orientation?.type, pixelRatio: devicePixelRatio },
      capabilities: c, camera: camera.settings(), video: state.video,
      lensDeg: ar.longSideFovDeg, engineProjection: tracker?.projection && Array.from(tracker.projection),
      frames: { camera: perf.cameraFrames, processed: perf.processed, skipped: perf.skipped, tracked: perf.tracked },
      engineMs: perf.trackMs.slice(-900).map((v) => +v.toFixed(2)), copyMs: perf.copyMs.slice(-900).map((v) => +v.toFixed(2)), cameraMs: perf.cameraMs.slice(-900).map((v) => +v.toFixed(1)),
      everyOther: perf.everyOther, error: state.error,
    };
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(report, null, 1)], { type: 'application/json' }));
    a.download = `framear-report-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
  };
  recordBtn.onclick = () => record(camera.video.srcObject as MediaStream);
  if (!state.error) show(tracker ? 'Tracking. Point the camera at the photo, close enough that it fills about half the screen: the cube stands on it inside a green outline.' : 'Running. You should see the camera with a spinning green cube.');
};

// Benchmark clips (apps/bench): saves 10 s of the raw camera picture, without the 3D cube.
// Import on the PC with: corepack pnpm bench:import FILE PHOTO
const recordBtn = $<HTMLButtonElement>('record');
function record(stream: MediaStream) {
  if (typeof MediaRecorder === 'undefined') return show('This browser cannot record video.', true);
  recordBtn.disabled = true;
  const rec = new MediaRecorder(stream, { videoBitsPerSecond: 8_000_000 }); // high bitrate: compression blur would hurt tracking
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => chunks.push(e.data);
  rec.onerror = () => show('Recording failed.', true);
  rec.onstop = () => {
    clearInterval(timer);
    const seconds = (performance.now() - t0) / 1000;
    const ext = rec.mimeType.includes('mp4') ? 'mp4' : 'webm';
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(chunks, { type: rec.mimeType }));
    a.download = `framear-clip-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.${ext}`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
    recordBtn.disabled = false;
    // The browser ends a recording by itself when the camera stops (e.g. app switch): say so, keep the file.
    if (seconds < 9.5) show(`Recording stopped after ${seconds.toFixed(1)} s (camera stopped). Saved ${a.download}; please record again.`, true);
    else show(`Saved ${a.download}. Send it with the photo you printed.`);
  };
  try {
    rec.start();
  } catch (err) { // e.g. the camera stopped since Start
    recordBtn.disabled = false;
    return show('Recording could not start: ' + (err as Error).message + ' Reload the page and try again.', true);
  }
  const t0 = performance.now();
  let left = 10;
  show(`Recording… ${left} s`);
  const timer = setInterval(() => {
    if (--left > 0) return show(`Recording… ${left} s`);
    if (rec.state === 'recording') rec.stop();
  }, 1000);
}
