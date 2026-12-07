// Image tracking with FrameAR's pinned copy of the 8th Wall engine 0.1.0 (MIT, ADR 0001).
// Ported from the benchmark adapter that produced the Phase 0 / Phase 2 numbers (apps/bench).
import type { Pose, TrackingBackend } from '@framear/core';
import { poseMatrix, type Quat, type Vec3 } from './pose';
import { TARGET_HEIGHT, TARGET_WIDTH } from './target';

type XR8 = any; // the engine has no type definitions
type Frame = HTMLVideoElement | HTMLCanvasElement | ImageBitmap;
type Reality = { position: Vec3; rotation: Quat; intrinsics: ArrayLike<number>; detectedImages?: { name: string; position: Vec3; rotation: Quat; scaledHeight: number; scale: number }[] };

export interface ImageTarget {
  id: string;
  /** 480x640 grayscale image (prepareTarget().luminanceUrl, or a file URL). */
  luminanceUrl: string;
}

const TIMEOUT_MS = 30_000;
const BRIDGE_WINDOW = 6; // frames after detection in which gaps are bridged (the dropout starts 2 frames in)
let engine: Promise<XR8> | undefined;

/**
 * Loads the engine once per page from the app's own files (no CDN): `8thwall-engine-0.1.0/` next to the page.
 * Apps serve packages/tracking-image/vendor as static files untouched (Vite: `publicDir`), because Vite's
 * dev server rewrites scripts it processes and that breaks xr.js.
 * shortcut: every app needs that publicDir line; Phase 8 (SDK packaging) decides how customers host these files.
 */
function loadEngine(): Promise<XR8> {
  engine ??= (async () => {
    const dir = new URL('8thwall-engine-0.1.0/', document.baseURI);
    const w = window as any;
    const xr = w.XR8 ?? await new Promise((ok, fail) => {
      addEventListener('xrloaded', () => ok(w.XR8), { once: true });
      const s = document.createElement('script');
      s.src = new URL('xr.js', dir).href;
      s.onerror = () => fail(new Error('could not load the tracking engine (xr.js)'));
      document.head.appendChild(s);
      setTimeout(() => fail(new Error('tracking engine did not start within 30 s')), TIMEOUT_MS);
    });
    // 'slam' is the engine's name for this chunk; the 0.1.0 build holds image targets only.
    await xr.loadChunk({ name: 'slam', url: new URL('xr-tracking.js', dir).href });
    return xr;
  })();
  engine.catch(() => (engine = undefined)); // allow a retry after a failed load
  return engine;
}

const sizeOf = (f: Frame) => (f instanceof HTMLVideoElement ? { width: f.videoWidth, height: f.videoHeight } : { width: f.width, height: f.height });

/**
 * Tracks one photo in frames from `source` (the camera <video>, or a canvas in the benchmark).
 * Call processFrame() once per new camera frame. One tracker per page at a time (the engine is global).
 */
export class ImageTracker implements TrackingBackend {
  /** Engine loop passes per camera frame. 2 = how the engine behaves on a 60 Hz screen with a 30 fps camera (measured default). */
  readonly ticks: 1 | 2;
  /**
   * Frames between a frame going in and its pose coming out (measured, Phase 0 lag test).
   * Poses are reported with the timestamp of the frame they belong to.
   */
  readonly latency: number;
  /**
   * Right after the engine finds the photo it repeats one pose unchanged and then reports nothing for
   * 3 frames (KNOWN-ISSUES K10). Up to this many frames are bridged there by continuing the last motion
   * (state 'limited'), so content does not flicker. Only within the first frames of a detection: bridging
   * later losses (hand over the photo) made real clips shakier (Phase 3 sweep, docs/testing/real-clips).
   * Unchanged repeats are always dropped. 0 = no bridging.
   */
  readonly holdFrames: number;
  /** The engine's camera projection (OpenGL, column-major) for the current frame size; null before the first result. */
  projection: Float32Array | null = null;
  onError: (err: unknown) => void = (err) => console.error('ImageTracker:', err);

  private xr: XR8;
  private canvas?: HTMLCanvasElement;
  private listeners = new Set<(poses: Pose[]) => void>();
  private latest: Reality | null = null;
  private pending = false;
  private clock = 0;
  private videoTime = 0;
  private size = { width: 0, height: 0 };
  private frameTimes: number[] = [];
  private frame = 0;
  private last: { pose: Pose; frame: number } | null = null; // last new pose from the engine
  private prev: { pose: Pose; frame: number } | null = null; // the one before it, for the motion per frame
  private runStart = 0; // frame the current detection began

  constructor(private source: Frame, private target: ImageTarget, options: { ticks?: 1 | 2; holdFrames?: number } = {}) {
    this.ticks = options.ticks ?? 2;
    this.holdFrames = options.holdFrames ?? 5; // 6 would also cover fast_blur/lowlight's 6-frame gap, but doubled their jitter (Phase 3 sweep)
    this.latency = this.ticks === 1 ? 2 : 1;
  }

  onPose(cb: (poses: Pose[]) => void) {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  async start() {
    const xr = (this.xr = await loadEngine());
    this.size = sizeOf(this.source);
    if (!this.size.width) throw new Error('ImageTracker: source has no frame yet (start the camera first)');
    const canvas = (this.canvas = document.createElement('canvas')); // the engine's own GL context
    canvas.width = this.size.width; canvas.height = this.size.height;
    canvas.style.display = 'none';
    document.body.appendChild(canvas);

    let started!: () => void, scanning!: () => void;
    const running = new Promise<void>((ok) => (started = ok));
    const ready = new Promise<void>((ok) => (scanning = ok));
    xr.clearCameraPipelineModules();
    xr.addCameraPipelineModules([
      xr.XrController.pipelineModule(),
      {
        name: 'framear-image-tracker',
        sessionManager: this.sessionManager,
        onStart: () => started(),
        onException: (e: unknown) => this.onError(e),
        onUpdate: ({ processCpuResult }: any) => { this.latest = processCpuResult.reality ?? null; },
        listeners: [{ event: 'reality.imagescanning', process: () => scanning() }],
      },
    ]);
    xr.XrController.configure({
      disableWorldTracking: true,
      imageTargetData: [{
        type: 'PLANAR', name: this.target.id, metadata: null, resources: {}, created: 0, updated: 0,
        imagePath: new URL(this.target.luminanceUrl, location.href).href, // the engine may resolve relative paths elsewhere
        properties: { left: 0, top: 0, width: TARGET_WIDTH, height: TARGET_HEIGHT, isRotated: false, originalWidth: TARGET_WIDTH, originalHeight: TARGET_HEIGHT },
      }],
    });
    xr.run({ canvas, ownRunLoop: false, allowedDevices: xr.XrConfig.device().ANY });
    await withTimeout(running, 'engine start');
    this.updateProjection();
    // Pump the loop without new frames until the target is loaded.
    let loaded = false;
    ready.then(() => (loaded = true));
    const deadline = performance.now() + TIMEOUT_MS;
    while (!loaded) {
      if (performance.now() > deadline) throw new Error('ImageTracker: the target image never finished loading');
      this.tick();
      await new Promise((r) => setTimeout(r, 16));
    }
  }

  /** Feed the source's current frame (timeMs = its capture time) and report poses to listeners. */
  processFrame(timeMs: number) {
    const size = sizeOf(this.source);
    if (size.width !== this.size.width || size.height !== this.size.height) { // phone rotated
      this.size = size;
      this.canvas!.width = size.width; this.canvas!.height = size.height;
      this.updateProjection();
    }
    this.pending = true;
    this.videoTime = timeMs / 1000;
    this.frameTimes.push(timeMs);
    for (let k = 0; k < this.ticks; k++) this.tick();
    const frameTime = this.frameTimes.length > this.latency ? this.frameTimes.shift()! : NaN;
    const reality = this.latest;
    const img = reality?.detectedImages?.find((d) => d.name === this.target.id);
    if (reality?.intrinsics) this.projection = Float32Array.from(reality.intrinsics);
    const n = ++this.frame;
    const matrix = img && reality ? poseMatrix(reality, { position: img.position, rotation: img.rotation, height: img.scaledHeight * img.scale }) : null;
    let poses: Pose[] = [];
    if (matrix && !(this.last && matrix.every((v, i) => v === this.last!.pose.matrix[i]))) {
      const pose: Pose = { targetId: this.target.id, state: 'tracking', confidence: 1, timestamp: frameTime, matrix };
      this.prev = this.last && n - this.last.frame <= this.holdFrames + 1 ? this.last : null;
      if (!this.prev) this.runStart = n;
      this.last = { pose, frame: n };
      poses = [pose];
    } else if (this.last && n - this.last.frame <= this.holdFrames && this.last.frame - this.runStart < BRIDGE_WINDOW) {
      // Keep moving at the last motion per frame: a frozen pose jumps when tracking returns.
      // shortcut: element-wise extrapolation is not an exact rotation; fine for a few frames of small motion.
      const a = this.last.pose.matrix, b = this.prev?.pose.matrix ?? a;
      const k = this.prev ? (n - this.last.frame) / (this.last.frame - this.prev.frame) : 0;
      poses = [{ ...this.last.pose, state: 'limited', confidence: 0.5, timestamp: frameTime, matrix: a.map((v, i) => v + (v - b[i]) * k) }];
    }
    this.listeners.forEach((cb) => cb(poses));
    return poses;
  }

  stop() {
    this.xr?.stop();
    this.xr?.clearCameraPipelineModules();
    this.canvas?.remove();
    this.listeners.clear();
  }

  private tick() {
    this.clock += 1000 / 60;
    this.xr.runPreRender(this.clock);
    this.xr.runPostRender();
  }

  private updateProjection() {
    // Normally a renderer module sets this; without it the projection is computed for a 0x0 canvas (NaN).
    this.xr.XrController.updateCameraProjectionMatrix({
      cam: { pixelRectWidth: this.size.width, pixelRectHeight: this.size.height, nearClipPlane: 0.01, farClipPlane: 1000 },
      origin: { x: 0, y: 0, z: 0 }, facing: { w: 1, x: 0, y: 0, z: 0 },
    });
  }

  // Serves our frames to the engine instead of letting it open the camera itself.
  private sessionManager = () => {
    let onStatus: (s: object) => void = () => {};
    return {
      initialize: async ({ runOnCameraStatusChange }: any) => { onStatus = runOnCameraStatusChange; },
      obtainPermissions: async () => {},
      start: () => onStatus({ status: 'hasVideo', video: null, rendersOpaque: false }),
      stop() {}, pause() {}, resume: async () => false, resumeIfAutoPaused() {},
      providesRunLoop: () => false,
      hasNewFrame: () => ({ repeatFrame: !this.pending, videoSize: this.size }),
      frameStartResult: ({ repeatFrame, computeCtx: gl, computeTexture }: any) => {
        if (!repeatFrame) {
          this.pending = false;
          // Only the engine's compute texture, straight from the source (no canvas copy). Its draw
          // texture feeds 8th Wall's own renderer, which FrameAR does not use.
          gl.bindTexture(gl.TEXTURE_2D, computeTexture);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.source);
        }
        return { textureWidth: this.size.width, textureHeight: this.size.height, videoTime: this.videoTime };
      },
      getSessionAttributes: () => ({
        cameraLinkedToViewer: false, controlsCamera: false, fillsCameraTexture: true, providesRunLoop: false,
        supportsHtmlEmbedded: false, supportsHtmlOverlay: true, usesMediaDevices: false, usesWebXr: false,
      }),
    };
  };
}

const withTimeout = <T>(p: Promise<T>, what: string) =>
  Promise.race([p, new Promise<never>((_, fail) => setTimeout(() => fail(new Error(`ImageTracker: timed out waiting for ${what}`)), TIMEOUT_MS))]);
