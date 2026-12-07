// 8th Wall open-source engine adapter (@8thwall/engine 0.1.0, MIT, image targets only — no SLAM binary).
// Feeds frames through a custom session manager and steps the engine manually (ownRunLoop: false),
// so each prediction belongs to an exact frame.
const XR_URL = 'https://cdn.jsdelivr.net/npm/@8thwall/engine@0.1.0/dist/xr.js';

let xrPromise = null;
function loadXR8() {
  xrPromise ??= new Promise((ok, fail) => {
    window.addEventListener('xrloaded', () => ok(window.XR8), { once: true });
    const s = document.createElement('script');
    s.src = XR_URL; s.async = true; s.crossOrigin = 'anonymous';
    s.dataset.preloadChunks = 'slam';  // name kept for compatibility; in this build it holds image targets only
    s.onerror = () => fail(new Error('failed to load ' + XR_URL));
    document.head.appendChild(s);
    setTimeout(() => fail(new Error('8th Wall: script loaded but never became ready (no xrloaded event in 30 s)')), 30000);
  });
  return xrPromise;
}

// Time every call where the page waits for the GPU to hand pixels back (main thread only; a worker would not be seen).
const glWait = { ms: 0, calls: 0 };
function timeGpuReadback() {
  for (const P of [window.WebGLRenderingContext?.prototype, window.WebGL2RenderingContext?.prototype]) {
    for (const name of ['readPixels', 'getBufferSubData', 'clientWaitSync', 'finish']) {
      const f = P?.[name];
      if (!f || f.timed) continue;
      const w = function (...a) { const t = performance.now(); try { return f.apply(this, a); } finally { glWait.ms += performance.now() - t; glWait.calls++; } };
      w.timed = true;
      P[name] = w;
    }
  }
}

// Session manager that serves our frames instead of a camera (modelled on 8th Wall's getUserMedia one).
function frameSession(initial) {
  let pending = false, videoTime = 0, onStatus = null, source = initial;
  const self = {
    uploadMs: 0,  // CPU time of the last frame's texture uploads (GPU work may land later, e.g. in read-back)
    load(t, input) { pending = true; videoTime = t / 1000; source = input; },
    manager: () => ({
      initialize: async ({ runOnCameraStatusChange }) => { onStatus = runOnCameraStatusChange; },
      obtainPermissions: async () => {},
      start: () => { onStatus({ status: 'hasVideo', video: null, rendersOpaque: false }); },
      stop() {}, pause() {}, resume: async () => false, resumeIfAutoPaused() {},
      providesRunLoop: () => false,
      hasNewFrame: () => ({ repeatFrame: !pending, videoSize: { width: source.width, height: source.height } }),
      frameStartResult({ repeatFrame, computeCtx, computeTexture }) {
        if (!repeatFrame) {
          pending = false;
          const t0 = performance.now();
          // Only the compute texture: the draw texture feeds 8th Wall's own renderer, which we never use
          // (uploading it too cost ~5 ms/frame on an iPhone; tracking measured identical without it).
          computeCtx.bindTexture(computeCtx.TEXTURE_2D, computeTexture);
          computeCtx.texImage2D(computeCtx.TEXTURE_2D, 0, computeCtx.RGBA, computeCtx.RGBA, computeCtx.UNSIGNED_BYTE, source);
          self.uploadMs = performance.now() - t0;
        }
        return { textureWidth: source.width, textureHeight: source.height, videoTime };
      },
      getSessionAttributes: () => ({
        cameraLinkedToViewer: false, controlsCamera: false, fillsCameraTexture: true, providesRunLoop: false,
        supportsHtmlEmbedded: false, supportsHtmlOverlay: true, usesMediaDevices: false, usesWebXr: false,
      }),
    }),
  };
  return self;
}

const quatToMat = ({ x, y, z, w }) => [
  [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
  [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
  [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)],
];
const mv = (m, v) => m.map((r) => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]);
const mtv = (m, v) => [0, 1, 2].map((c) => m[0][c] * v[0] + m[1][c] * v[1] + m[2][c] * v[2]);

// Detected image -> pixel corners (TL, TR, BR, BL). The target is a plane in its local XY, +Y up.
function cornersOf(reality, img, width, height) {
  const P = reality.intrinsics, Rc = quatToMat(reality.rotation), Ri = quatToMat(img.rotation);
  const cp = reality.position, ip = img.position;
  const hw = (img.scaledWidth * img.scale) / 2, hh = (img.scaledHeight * img.scale) / 2;
  return [[-hw, hh], [hw, hh], [hw, -hh], [-hw, -hh]].map(([x, y]) => {
    const w = mv(Ri, [x, y, 0]).map((v, k) => v + [ip.x, ip.y, ip.z][k]);
    const c = mtv(Rc, [w[0] - cp.x, w[1] - cp.y, w[2] - cp.z]);  // world -> camera
    const clip = [0, 1, 3].map((r) => P[r] * c[0] + P[4 + r] * c[1] + P[8 + r] * c[2] + P[12 + r]);
    return [(clip[0] / clip[2] + 1) / 2 * width, (1 - clip[1] / clip[2]) / 2 * height];
  });
}

// name: target name; source: canvas giving the frame size; luminanceUrl: 480x640 grayscale target image.
// onStage(text): progress and engine errors, so a stuck phone run says where it stopped.
// ticks: engine loop passes per camera frame (2 = measured default; 1 = experiment to halve the cost).
export async function create8thWall(seq, source, luminanceUrl, onStage = () => {}, ticks = 2) {
  timeGpuReadback();
  onStage('8th Wall: loading engine script…');
  const XR8 = await loadXR8();
  onStage('8th Wall: engine loaded, starting…');
  const glCanvas = document.createElement('canvas');
  glCanvas.width = source.width; glCanvas.height = source.height;
  document.body.appendChild(glCanvas);
  const session = frameSession(source);
  let latest = null, scanning, started;
  const ready = new Promise((ok) => (scanning = ok));
  const running = new Promise((ok) => (started = ok));

  XR8.clearCameraPipelineModules();
  XR8.addCameraPipelineModules([
    XR8.XrController.pipelineModule(),
    {
      name: 'framear-bench',
      sessionManager: session.manager,
      onStart: () => started(),
      onException: (e) => onStage('8th Wall engine error: ' + (e?.message || e)),
      onUpdate: ({ processCpuResult }) => { latest = processCpuResult.reality ?? null; },
      listeners: [{ event: 'reality.imagescanning', process: () => scanning() }],
    },
  ]);
  XR8.XrController.configure({
    disableWorldTracking: true,
    imageTargetData: [{
      type: 'PLANAR', name: seq, metadata: null, resources: {}, created: 0, updated: 0,
      imagePath: luminanceUrl,
      properties: { left: 0, top: 0, width: 480, height: 640, isRotated: false, originalWidth: 480, originalHeight: 640 },
    }],
  });
  XR8.run({ canvas: glCanvas, ownRunLoop: false, allowedDevices: XR8.XrConfig.device().ANY });

  let t = 0;
  const tick = () => { t += 1000 / 60; XR8.runPreRender(t); XR8.runPostRender(); };
  const timeout = (ms, what) => new Promise((_, fail) => setTimeout(() => fail(new Error('8th Wall: timed out waiting for ' + what)), ms));
  await Promise.race([running, timeout(30000, 'engine start')]);
  // Normally a renderer module sets this; without it the projection is computed for a 0x0 canvas (NaN).
  XR8.XrController.updateCameraProjectionMatrix({
    cam: { pixelRectWidth: source.width, pixelRectHeight: source.height, nearClipPlane: 0.01, farClipPlane: 1000 },
    origin: { x: 0, y: 0, z: 0 }, facing: { w: 1, x: 0, y: 0, z: 0 },
  });
  onStage('8th Wall: started, loading target image…');
  // Pump the loop (with no new frames) until targets are loaded, like MindAR compiling before frame 0.
  const deadline = performance.now() + 30000;
  let loaded = false;
  ready.then(() => (loaded = true));
  while (!loaded) {
    if (performance.now() > deadline) throw new Error('8th Wall: image target never reached scanning state');
    tick();
    await new Promise((r) => setTimeout(r, 16));
  }

  return {
    // Measured: the pose returned while frame N is fed belongs to frame N-1 (the engine processes a
    // frame once the next one is staged; its renderer delays the camera image to match).
    // With one pass per frame the pose arrives one frame later still (lag test: best shift 1 -> latency 2).
    latency: ticks === 1 ? 2 : 1,
    timing: null,  // last step: { uploadMs, tickMs: [...] } — where an engine step's time goes
    async step(input, tMs) {
      session.load(tMs, input);
      const tickMs = [];  // per pass: [runPreRender ms, runPostRender ms]
      glWait.ms = 0; glWait.calls = 0;
      for (let k = 0; k < ticks; k++) {
        t += 1000 / 60;
        const t0 = performance.now(); XR8.runPreRender(t);
        const t1 = performance.now(); XR8.runPostRender();
        tickMs.push(+(t1 - t0).toFixed(2), +(performance.now() - t1).toFixed(2));
      }
      this.timing = { uploadMs: +session.uploadMs.toFixed(2), tickMs, gpuWaitMs: +glWait.ms.toFixed(2), gpuWaitCalls: glWait.calls };
      const img = latest?.detectedImages?.find((d) => d.name === seq);
      return img ? cornersOf(latest, img, source.width, source.height) : null;
    },
    dispose() { XR8.stop(); XR8.clearCameraPipelineModules(); glCanvas.remove(); },
  };
}
