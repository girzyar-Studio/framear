import * as THREE from 'three';

/** table: the photo lies flat and the model stands up out of it. wall: the photo hangs and the model faces the viewer. */
export type ModelPlace = 'table' | 'wall';

/**
 * Scale that makes a model of the given size (GLB axes: x wide, y up, z towards its front) fit on the photo.
 * 1 = as large as fits: its footprint (table) or front (wall) inside the photo, and its remaining side no
 * longer than the photo's long side. `size` is the share of that to use.
 */
export function modelScale(model: { x: number; y: number; z: number }, photo: { width: number; height: number }, place: ModelPlace, size = 0.8): number {
  const long = Math.max(photo.width, photo.height);
  const [up, deep] = place === 'table' ? [long, photo.height] : [photo.height, long];
  const fit = Math.min(photo.width / model.x, up / model.y, deep / model.z);
  if (!Number.isFinite(fit) || fit <= 0) throw new Error('the 3D model is empty');
  return fit * size;
}

export interface LoadedModel {
  /** Add it to an object placed with applyPose(). */
  object: THREE.Object3D;
  /** Moves the animation on by this many seconds. */
  update(seconds: number): void;
  /** Names of the animations in the file. */
  animations: string[];
}

/**
 * Loads a GLB (plain or Meshopt-compressed) and places it on a tracked photo; `photo` is where the whole photo lies (prepareTarget().photo).
 * Plays the named animation, or the file's first one. The GLB loader is fetched only when this is called.
 */
export async function loadModel(
  url: string,
  photo: { width: number; height: number; rotation: number },
  options: { place?: ModelPlace; size?: number; animation?: string } = {},
): Promise<LoadedModel> {
  const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([import('three/addons/loaders/GLTFLoader.js'), import('three/addons/libs/meshopt_decoder.module.js')]);
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url);
  const place = options.place ?? 'table';
  const box = new THREE.Box3().setFromObject(gltf.scene);
  const size = box.getSize(new THREE.Vector3()), centre = box.getCenter(new THREE.Vector3());
  // Table: middle of its underside at the photo's centre. Wall: its back against the photo, centred.
  gltf.scene.position.set(-centre.x, place === 'table' ? -box.min.y : -centre.y, place === 'table' ? -centre.z : -box.min.z);
  const stand = new THREE.Group().add(gltf.scene);
  stand.scale.setScalar(modelScale(size, photo, place, options.size));
  if (place === 'table') stand.rotation.x = Math.PI / 2; // the model's "up" points out of the photo, its front to the photo's bottom edge
  const object = new THREE.Group().add(stand);
  object.rotation.z = photo.rotation;

  const animations = gltf.animations.map((a) => a.name);
  const clip = options.animation ? gltf.animations.find((a) => a.name === options.animation) : gltf.animations[0];
  if (options.animation && !clip) throw new Error(`the 3D model has no animation "${options.animation}" (it has: ${animations.join(', ') || 'none'})`);
  const mixer = new THREE.AnimationMixer(gltf.scene);
  if (clip) mixer.clipAction(clip).play();
  return { object, animations, update: (seconds) => { mixer.update(seconds); } };
}
