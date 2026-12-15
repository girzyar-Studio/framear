// The customer page: ?e=<name> -> experiences/<name>/experience.json -> tap -> the video and/or 3D model on the photo,
// or (mode 'floor', Android) the 3D model on the floor or a table, without a photo.
import * as THREE from 'three';
import { Camera, detectCapabilities, liveReporter } from '@framear/core';
import { ARRenderer, applyPose, createVideoPlane, floorARSupported, loadModel, longSideFovFromProjection, startFloorAR, type LoadedModel, type ModelPlace, type VideoFit } from '@framear/renderer-three';
import { ImageTracker, prepareTarget } from '@framear/tracking-image';

// docs/experiences.md explains the fields. A video, a model (GLB), or both.
interface Experience {
  title?: string; photo?: string; mode?: 'photo' | 'floor';
  video?: string; fit?: VideoFit; loop?: boolean;
  model?: string; place?: ModelPlace; size?: number; height?: number; animation?: string;
}

// Demo experiences are built into the page from apps/viewer/experiences/ (the repository is public: demo
// content only). Customer experiences live in a separate store whose address is set when the page is built
// (VITE_CONTENT_URL, e.g. https://media.example.com/): <store>/<name>/experience.json + its files. The store
// must allow this page's address (CORS), because the video is drawn with WebGL and models are fetched.
const CONTENT_URL: string = import.meta.env.VITE_CONTENT_URL ?? '';
const configs = import.meta.glob<Experience>('../experiences/*/experience.json', { eager: true, import: 'default' });
const files = import.meta.glob<string>('../experiences/*/*', { eager: true, query: '?url', import: 'default' });

// A far-away print is too small to recognise (real clip 2026-12-08: found 0 % at 1/3 of the width, 82 % at 2/3).
const AIM = 'Point your camera at the photo, close enough that it fills about half the screen';
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const ui = $('ui'), status = $('status'), startBtn = $<HTMLButtonElement>('start');

// Read by the Playwright test.
const state = { ready: false, tracking: false, playing: false, videoTime: 0, corners: [] as number[][], modelLoadMs: 0, modelTime: 0, engineMs: 0, surface: false, placed: 0, modelAt: [] as number[], error: '' };
(window as unknown as { __viewer: typeof state }).__viewer = state;

function show(text: string, isError = false) {
  status.textContent = text;
  status.className = isError ? 'error' : '';
  if (isError) state.error = text;
}
window.addEventListener('error', (e) => show('Something went wrong: ' + e.message, true));
window.addEventListener('unhandledrejection', (e) => show('Something went wrong: ' + (e.reason?.message ?? e.reason), true));

const name = new URLSearchParams(location.search).get('e') ?? 'demo';
let fileUrl: (file: string) => string | undefined = () => undefined;

// Built-in demo first, then the customer store. Undefined: no such experience.
async function findExperience(): Promise<Experience | undefined> {
  if (!/^[a-z0-9_-]{1,64}$/i.test(name)) return;
  const local = configs[`../experiences/${name}/experience.json`];
  if (local) {
    fileUrl = (file) => files[`../experiences/${name}/${file}`];
    return local;
  }
  if (!CONTENT_URL) return;
  const folder = new URL(`${name}/`, CONTENT_URL.replace(/\/?$/, '/'));
  const res = await fetch(new URL('experience.json', folder), { cache: 'no-cache' }).catch(() => undefined);
  if (!res?.ok) return;
  const exp = (await res.json().catch(() => undefined)) as Experience | undefined;
  fileUrl = (file) => new URL(file, folder).href;
  return exp;
}

void findExperience().then((exp) => {
  const found = (file: unknown) => typeof file === 'string' && !!fileUrl(file);
  const floor = exp?.mode === 'floor';
  if (!exp || (floor ? !found(exp.model) : !found(exp.photo) || !(exp.video || exp.model) || (exp.video && !found(exp.video)) || (exp.model && !found(exp.model)))) {
    startBtn.hidden = true;
    show('This link does not lead to an experience. Please check the link you were sent.', true);
    return;
  }
  $('title').textContent = exp.title ?? '';
  detectCapabilities().then((c) => {
    if (c.inAppBrowser) show(`Opened inside ${c.inAppBrowser}. If the camera does not start, open this link in Chrome or Safari.`, true);
  });
  void (floor ? prepareFloor(exp) : prepare(exp));
});

type Target = Awaited<ReturnType<typeof prepareTarget>>;

async function prepare(exp: Experience) {
  // Everything that needs no tap is loaded first, so the experience starts quickly after it.
  const getTarget = fetch(fileUrl(exp.photo!)!).then((r) => { if (!r.ok) throw new Error('the photo could not be loaded'); return r.blob(); }).then(prepareTarget);
  const [target, video, model] = await Promise.all([
    getTarget,
    exp.video ? prepareVideo(fileUrl(exp.video)!, exp.loop ?? true) : undefined,
    exp.model ? getTarget.then((t) => prepareModel(exp, t.photo)) : undefined,
  ]);
  startBtn.textContent = 'Tap to start';
  startBtn.disabled = false;
  state.ready = true;
  startBtn.onclick = () => void run(exp, target, video, model);
}

async function prepareModel(exp: Experience, photo: Target['photo'] | null): Promise<LoadedModel> {
  const t0 = performance.now();
  const model = await loadModel(fileUrl(exp.model!)!, photo, photo ? exp : { ...exp, place: 'floor' }).catch((err) => { throw new Error('the 3D model could not be loaded: ' + (err?.message ?? err)); });
  state.modelLoadMs = Math.round(performance.now() - t0);
  const update = model.update;
  model.update = (seconds) => { state.modelTime += seconds; update(seconds); };
  return model;
}

// Mode 'floor' (Phase 6): the browser's own AR, no photo. Android Chrome-based browsers only (ADR 0002).
async function prepareFloor(exp: Experience) {
  const [ok, model] = await Promise.all([floorARSupported(), prepareModel(exp, null)]);
  if (!ok) {
    startBtn.hidden = true;
    show(/iPhone|iPad/i.test(navigator.userAgent)
      ? 'Placing 3D models in your room works on Android phones for now. Please open this link on an Android phone.'
      : 'This phone or browser cannot place 3D models in your room. On Android, please open this link in Chrome.', true);
    return;
  }
  startBtn.textContent = 'Tap to start';
  startBtn.disabled = false;
  state.ready = true;
  startBtn.onclick = async () => {
    startBtn.disabled = true;
    ui.classList.add('running', 'floor');
    startBtn.hidden = true;
    show('Point your phone at the floor or a table and move it slowly');
    try {
      await startFloorAR(model, ui, {
        surface: () => { state.surface = true; show('Tap the screen to put it on the white ring'); },
        placed: (n, at) => { state.placed = n; state.modelAt = at.toArray(); show('Tap somewhere else to move it'); },
        ended: () => { ui.classList.remove('running', 'floor'); startBtn.hidden = false; startBtn.disabled = false; startBtn.textContent = 'Start again'; show(''); },
      });
    } catch (err) {
      ui.classList.remove('running', 'floor');
      startBtn.hidden = false;
      startBtn.disabled = false;
      show('AR could not start: ' + ((err as Error).message || err), true);
    }
  };
}

async function prepareVideo(url: string, loop: boolean): Promise<HTMLVideoElement> {
  const video = document.createElement('video');
  video.crossOrigin = 'anonymous'; // a video from the customer store may be drawn with WebGL only with CORS
  video.src = url;
  video.loop = loop;
  video.playsInline = true;
  video.setAttribute('playsinline', ''); // older iPhones
  video.preload = 'auto';
  video.muted = true;
  await new Promise((ok, fail) => { video.onloadedmetadata = ok; video.onerror = () => fail(new Error('the video could not be loaded')); });
  return video;
}

async function run(exp: Experience, target: Target, video?: HTMLVideoElement, model?: LoadedModel) {
  startBtn.disabled = true;
  // Phones allow sound only from a tap: start and pause the video now; it plays when the photo is found.
  if (video) {
    video.muted = false;
    video.play().then(() => video.pause(), () => { video.muted = true; }); // no sound allowed: play muted
  }

  const camera = new Camera();
  camera.onError = (err) => show('The camera stopped: ' + (err as Error).message, true);
  try {
    show('Opening the camera…');
    await camera.start();
  } catch (err) {
    show('The camera could not start (' + (err as Error).message + '). Please allow camera access and reload.', true);
    startBtn.disabled = false;
    return;
  }
  const ar = new ARRenderer($('stage'), camera.video);
  const tracker = new ImageTracker(camera.video, { id: 'photo', luminanceUrl: target.luminanceUrl });
  tracker.onError = (e) => show('Tracking error: ' + ((e as Error)?.message ?? e), true);
  try {
    show('Getting ready…');
    await tracker.start();
  } catch (err) {
    show('Tracking could not start: ' + (err as Error).message, true);
    return;
  }
  ar.syncBackground(tracker.latency); // camera picture shown with the pose that belongs to it

  const anchor = new THREE.Group();
  if (video) anchor.add(createVideoPlane(video, target.photo, exp.fit ?? 'fill'));
  if (model) anchor.add(model.object);
  ar.scene.add(anchor);
  if (model) {
    await ar.useRoomLight();
    await ar.renderer.compileAsync(ar.scene, ar.camera); // now, not as a freeze when the photo is first found
  }
  anchor.visible = false;
  ui.classList.add('running');
  startBtn.hidden = true;
  show(AIM);

  // One engine step per new camera frame; every second frame if the phone cannot keep up (ADR 0001).
  let lastVideoTime = -1, lastDraw = 0, frames = 0, everyOther = false;
  const engineMs: number[] = [], cameraMs: number[] = [];
  const median = (a: number[]) => { const s = a.slice(-60).sort((x, y) => x - y); return s[s.length >> 1] ?? 0; };
  const corner = new THREE.Vector3();
  const photo = new THREE.Object3D(); // the whole photo's place, for state.corners
  photo.rotation.z = target.photo.rotation;
  anchor.add(photo);
  const { width: pw, height: ph } = target.photo;
  ar.afterRender = liveReporter(() => ({ page: 'customer', experience: name, ...state, status: status.textContent, muted: video?.muted, camera: camera.settings(), screen: [innerWidth, innerHeight] }), [camera.video, ar.renderer.domElement]);
  ar.start((t) => {
    if (model && anchor.visible) { // like the video: it runs while the photo is in view
      model.update((t - lastDraw) / 1000);
      state.modelTime += (t - lastDraw) / 1000;
    }
    lastDraw = t;
    const v = camera.video;
    if (v.currentTime === lastVideoTime) return;
    if (lastVideoTime >= 0) cameraMs.push((v.currentTime - lastVideoTime) * 1000);
    lastVideoTime = v.currentTime;
    if (everyOther && ++frames % 2) return;
    const t0 = performance.now();
    ar.captureFrame(t);
    const [pose] = tracker.processFrame(t);
    engineMs.push(performance.now() - t0);
    // shortcut: once on, stays on for the session (a phone rarely speeds up).
    if (engineMs.length % 30 === 0) {
      state.engineMs = median(engineMs);
      everyOther ||= state.engineMs > 0.8 * median(cameraMs);
    }
    if (tracker.projection) ar.longSideFovDeg = longSideFovFromProjection(tracker.projection, v.videoWidth, v.videoHeight);
    applyPose(anchor, pose);

    if (!!pose !== state.tracking) show(pose ? '' : AIM);
    state.tracking = !!pose;
    // The video lives on the photo: it plays while the photo is in view.
    if (video) {
      if (pose && video.paused) void video.play().catch(() => {});
      if (!pose && !video.paused) video.pause();
      state.playing = !video.paused;
      state.videoTime = video.currentTime;
    }
    // Where the photo's corners are on screen (CSS px), for the automated check.
    anchor.updateMatrixWorld();
    state.corners = pose ? [[-pw / 2, ph / 2], [pw / 2, ph / 2], [pw / 2, -ph / 2], [-pw / 2, -ph / 2]].map(([x, y]) => {
      corner.set(x, y, 0).applyMatrix4(photo.matrixWorld).applyMatrix4(ar.camera.projectionMatrix);
      const r = ar.renderer.domElement.getBoundingClientRect();
      return [r.left + ((corner.x + 1) / 2) * r.width, r.top + ((1 - corner.y) / 2) * r.height];
    }) : [];
  });
}
