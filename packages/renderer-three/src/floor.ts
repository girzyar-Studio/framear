import * as THREE from 'three';
import type { LoadedModel } from './model';
import { useRoomLight } from './renderer';

/** Turn (about the vertical axis) that points a model's front (+z) from where it stands towards the viewer. */
export function faceViewer(model: { x: number; z: number }, viewer: { x: number; z: number }): number {
  return Math.atan2(viewer.x - model.x, viewer.z - model.z);
}

/** True if this phone and browser can do AR without a photo (WebXR immersive-ar; Android Chrome-based browsers). */
export async function floorARSupported(): Promise<boolean> {
  return (await navigator.xr?.isSessionSupported('immersive-ar').catch(() => false)) ?? false;
}

export interface FloorAREvents {
  /** The phone found a floor or table for the first time. */
  surface?(): void;
  /** The model was put down (again) at `at` (metres, from where the phone was when AR started); count = how often. */
  placed?(count: number, at: THREE.Vector3): void;
  ended?(): void;
}

/**
 * AR without a photo (ADR 0002, Phase 6): the browser's own AR shows the camera, a ring marks the floor or table the
 * phone points at, and a tap puts the model there, facing the viewer; another tap moves it. Must be called from a
 * tap. `overlay` is the page element shown over the camera picture (buttons, messages). Resolves to a stop function.
 */
export async function startFloorAR(model: LoadedModel, overlay: HTMLElement, on: FloorAREvents = {}): Promise<() => Promise<void>> {
  const session = await navigator.xr!.requestSession('immersive-ar', { requiredFeatures: ['hit-test'], optionalFeatures: ['dom-overlay'], domOverlay: { root: overlay } });
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.06, 0.08, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  ring.matrixAutoUpdate = ring.visible = model.object.visible = false;
  scene.add(ring, model.object);
  let placed = 0, last = 0, lastHit = -1e9, surface = false;
  const place = () => {
    if (!ring.visible) return;
    ring.matrix.decompose(model.object.position, new THREE.Quaternion(), new THREE.Vector3());
    model.object.rotation.set(0, faceViewer(model.object.position, renderer.xr.getCamera().position), 0);
    model.object.visible = true;
    on.placed?.(++placed, model.object.position);
  };
  // Phones show the page over the camera picture and send its taps as ordinary clicks; the AR tap ('select') did not
  // arrive there in one test (Samsung Internet, 2026-12-14). Without the page shown (e.g. headsets) 'select' is used.
  const onClick = (e: MouseEvent) => { if (!(e.target as HTMLElement).closest('button')) place(); };
  const shown = !!session.domOverlayState;
  if (shown) overlay.addEventListener('click', onClick);
  else session.addEventListener('select', place);
  session.addEventListener('end', () => {
    overlay.removeEventListener('click', onClick);
    renderer.setAnimationLoop(null);
    renderer.dispose();
    scene.remove(model.object);
    on.ended?.();
  });
  try {
    renderer.xr.enabled = true;
    renderer.xr.setReferenceSpaceType('local');
    await useRoomLight(renderer, scene);
    await renderer.xr.setSession(session);
    const hits = await session.requestHitTestSource!({ space: await session.requestReferenceSpace('viewer') });
    renderer.setAnimationLoop((t, frame) => {
      if (model.object.visible) model.update(last ? (t - last) / 1000 : 0);
      last = t;
      const space = renderer.xr.getReferenceSpace();
      const pose = space && hits && frame?.getHitTestResults(hits)[0]?.getPose(space);
      // A frame without a result keeps the last spot briefly: the emulator reports one every second frame, and a tap
      // in a gap was lost. Longer than 250 ms without a surface: the ring goes.
      if (pose) lastHit = t;
      ring.visible = t - lastHit < 250;
      if (pose) {
        ring.matrix.fromArray(pose.transform.matrix);
        if (!surface) { surface = true; on.surface?.(); }
      }
      renderer.render(scene, camera);
    });
  } catch (err) {
    await session.end().catch(() => {});
    throw err;
  }
  return () => session.end();
}
