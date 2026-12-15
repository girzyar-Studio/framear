import * as THREE from 'three';
import type { Pose } from '@framear/core';
import { coverProjection, DEFAULT_LONG_SIDE_FOV_DEG } from './projection';

export interface ARRendererOptions {
  longSideFovDeg?: number;
}

/**
 * The whole camera picture, as large as fits in the container (never cropped: a cropped picture looks
 * zoomed in — founder, 2026-12-08), with a transparent Three.js canvas exactly on top. Bars fill the rest.
 * The video is a plain <video> element, so camera frames are never copied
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
  private readonly light = new THREE.HemisphereLight(0xffffff, 0x444444, 2.5);
  /** Runs right after each draw, while the drawn picture can still be read (e.g. for a snapshot). */
  afterRender: (() => void) | null = null;
  /** Capture time of the picture now shown by syncBackground (NaN before the first capture). */
  backgroundTime = NaN;

  constructor(
    private readonly container: HTMLElement,
    private readonly video: HTMLVideoElement,
    options: ARRendererOptions = {},
  ) {
    this.fov = options.longSideFovDeg ?? DEFAULT_LONG_SIDE_FOV_DEG;
    const box = 'position:absolute;object-fit:fill;'; // placed and sized by fitToView
    if (getComputedStyle(container).position === 'static') container.style.position = 'relative';
    container.style.overflow = 'hidden';
    video.style.cssText = box;
    this.renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.domElement.style.cssText = box;
    container.append(video, this.renderer.domElement);
    this.scene.add(this.light);
    this.fitToView(); // now, not at start(): until then the camera picture would show at its raw size, zoomed in
  }

  /** Soft room light from all sides, for GLB models: metal and shiny materials look black without surroundings to reflect. */
  async useRoomLight(): Promise<void> {
    await useRoomLight(this.renderer, this.scene);
    this.light.removeFromParent();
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
      this.afterRender?.();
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
    // Largest box with the camera's shape, centred: video and canvas both fill it, so nothing is cropped.
    const s = Math.min(w / vw, h / vh), bw = Math.round(vw * s), bh = Math.round(vh * s);
    for (const el of [this.video, this.renderer.domElement]) {
      Object.assign(el.style, { left: `${(w - bw) / 2}px`, top: `${(h - bh) / 2}px`, width: `${bw}px`, height: `${bh}px` });
    }
    this.renderer.setSize(bw, bh, false);
    this.camera.projectionMatrix.fromArray(
      coverProjection({ videoWidth: vw, videoHeight: vh, viewWidth: bw, viewHeight: bh, longSideFovDeg: this.fov, near: 0.01, far: 100 }),
    );
    this.camera.projectionMatrixInverse.copy(this.camera.projectionMatrix).invert();
  }
}

/**
 * Puts an object on a tracked target: the object's local space becomes the target's space
 * (for image targets: photo centred at the origin, 1 unit tall, +Z towards the viewer). Hidden without a pose.
 * The scene camera sits at the origin, so the pose matrix (target -> camera) is the object's world matrix.
 */
/** Soft room light from all sides for `scene` (see ARRenderer.useRoomLight); also used by floorAR. */
export async function useRoomLight(renderer: THREE.WebGLRenderer, scene: THREE.Scene): Promise<void> {
  const { RoomEnvironment } = await import('three/addons/environments/RoomEnvironment.js');
  const maker = new THREE.PMREMGenerator(renderer);
  scene.environment = maker.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.6; // at 1 the demo cake's pink came out nearly white
  maker.dispose();
}

export function applyPose(object: THREE.Object3D, pose: Pose | undefined): void {
  object.matrixAutoUpdate = false;
  object.visible = !!pose;
  if (pose) object.matrix.fromArray(pose.matrix);
}
