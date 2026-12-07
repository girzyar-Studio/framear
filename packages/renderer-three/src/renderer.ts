import * as THREE from 'three';
import type { Pose } from '@framear/core';
import { coverProjection, DEFAULT_LONG_SIDE_FOV_DEG } from './projection';

export interface ARRendererOptions {
  longSideFovDeg?: number;
}

/**
 * Camera video full-screen with a transparent Three.js canvas on top.
 * The video is a plain <video> element (CSS object-fit: cover), so camera frames are never copied
 * into WebGL just to draw the background — on an iPhone that copy cost ~9 ms/frame in Phase 0.
 * The loop runs through renderer.setAnimationLoop, which Three.js also uses for WebXR sessions,
 * so the same scene can later be driven by the browser's XR loop (ADR 0002).
 */
export class ARRenderer {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera();
  readonly renderer: THREE.WebGLRenderer;
  private fov: number;
  private sizeKey = '';
  private slots?: THREE.VideoFrameTexture[];
  private captured = 0;
  /** Capture time of the picture now shown by syncBackground (NaN before the first capture). */
  backgroundTime = NaN;

  constructor(
    private readonly container: HTMLElement,
    private readonly video: HTMLVideoElement,
    options: ARRendererOptions = {},
  ) {
    this.fov = options.longSideFovDeg ?? DEFAULT_LONG_SIDE_FOV_DEG;
    const fill = 'position:absolute;inset:0;width:100%;height:100%;';
    if (getComputedStyle(container).position === 'static') container.style.position = 'relative';
    container.style.overflow = 'hidden';
    video.style.cssText = fill + 'object-fit:cover;';
    this.renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.domElement.style.cssText = fill;
    container.append(video, this.renderer.domElement);
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x444444, 2.5));
  }

  /** Lens used to draw, across the video's long side. Set it from the tracker so content lines up (longSideFovFromProjection). */
  get longSideFovDeg(): number { return this.fov; }
  set longSideFovDeg(deg: number) {
    if (deg === this.fov) return;
    this.fov = deg;
    this.sizeKey = ''; // rebuild the projection on the next frame
  }

  /**
   * Draw the camera picture from frames handed over with captureFrame(), shown `delay` captures late,
   * instead of the live <video>. With a tracker whose poses arrive `delay` frames late, picture and
   * content then match while moving (KNOWN-ISSUES K12) — as 8th Wall's own renderer does.
   * Costs one video upload to the GPU per captured frame.
   */
  syncBackground(delay: number): void {
    // VideoFrameTexture: a video texture that changes only when given a frame (a plain Texture sizes itself
    // from <video width/height> = 0 and draws black; a VideoTexture follows the live video).
    this.slots = Array.from({ length: delay + 1 }, () => {
      const t = new THREE.VideoFrameTexture();
      t.colorSpace = THREE.SRGBColorSpace;
      return t;
    });
    this.video.style.opacity = '0'; // still playing: browsers may pause a hidden video
    this.sizeKey = ''; // apply the cover crop to the new textures
  }

  /** Copies the camera's current frame (the one the tracker gets now, at timeMs) and shows the one `delay` captures older. */
  captureFrame(timeMs: number): void {
    if (!this.slots) return;
    const n = this.slots.length, slot = this.slots[this.captured++ % n];
    slot.userData.time = timeMs;
    slot.setFrame(this.video);
    this.renderer.initTexture(slot); // upload now: the video moves on before the next draw
    const shown = this.slots[this.captured >= n ? this.captured % n : (this.captured - 1) % n];
    this.scene.background = shown;
    this.backgroundTime = shown.userData.time;
  }

  /** Starts drawing; onFrame runs before each draw with the frame time in ms. */
  start(onFrame?: (timeMs: number) => void): void {
    this.renderer.setAnimationLoop((t) => {
      this.fitToView();
      onFrame?.(t);
      this.renderer.render(this.scene, this.camera);
    });
  }

  stop(): void {
    this.renderer.setAnimationLoop(null);
  }

  dispose(): void {
    this.stop();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  // Phones rotate and resize freely, and the camera may change its frame size, so check every frame (cheap).
  private fitToView(): void {
    const w = this.container.clientWidth, h = this.container.clientHeight;
    const vw = this.video.videoWidth, vh = this.video.videoHeight;
    const key = `${w}x${h}/${vw}x${vh}`;
    if (key === this.sizeKey || !w || !h || !vw || !vh) return;
    this.sizeKey = key;
    this.renderer.setSize(w, h, false);
    this.camera.projectionMatrix.fromArray(
      coverProjection({ videoWidth: vw, videoHeight: vh, viewWidth: w, viewHeight: h, longSideFovDeg: this.fov, near: 0.01, far: 100 }),
    );
    this.camera.projectionMatrixInverse.copy(this.camera.projectionMatrix).invert();
    // Same crop as the <video>'s CSS object-fit: cover, for the synced background.
    const sx = Math.min(1, (w / h) / (vw / vh)), sy = Math.min(1, (vw / vh) / (w / h));
    this.slots?.forEach((t) => { t.repeat.set(sx, sy); t.offset.set((1 - sx) / 2, (1 - sy) / 2); });
  }
}

/**
 * Puts an object on a tracked target: the object's local space becomes the target's space
 * (for image targets: photo centred at the origin, 1 unit tall, +Z towards the viewer). Hidden without a pose.
 * The scene camera sits at the origin, so the pose matrix (target -> camera) is the object's world matrix.
 */
export function applyPose(object: THREE.Object3D, pose: Pose | undefined): void {
  object.matrixAutoUpdate = false;
  object.visible = !!pose;
  if (pose) object.matrix.fromArray(pose.matrix);
}
