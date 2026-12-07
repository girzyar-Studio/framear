import * as THREE from 'three';

export type VideoFit = 'fill' | 'fit';

/**
 * Size of a video plane on a photo of photoWidth x photoHeight, and the part of the video shown.
 * fill: covers the whole photo, video cropped (centred) if the shapes differ.
 * fit: whole video visible, centred, plane smaller than the photo on one side.
 */
export function videoFit(videoAspect: number, photoWidth: number, photoHeight: number, mode: VideoFit) {
  const photoAspect = photoWidth / photoHeight;
  if (mode === 'fit') {
    return videoAspect > photoAspect
      ? { width: photoWidth, height: photoWidth / videoAspect, repeat: [1, 1], offset: [0, 0] }
      : { width: photoHeight * videoAspect, height: photoHeight, repeat: [1, 1], offset: [0, 0] };
  }
  const rx = Math.min(1, photoAspect / videoAspect), ry = Math.min(1, videoAspect / photoAspect);
  return { width: photoWidth, height: photoHeight, repeat: [rx, ry], offset: [(1 - rx) / 2, (1 - ry) / 2] };
}

/**
 * A video shown on a tracked photo. Add it to an object placed with applyPose(); `photo` is where the
 * whole photo lies in that space (photoInTarget / prepareTarget().photo). Needs the video's size: call
 * after 'loadedmetadata'.
 */
export function createVideoPlane(video: HTMLVideoElement, photo: { width: number; height: number; rotation: number }, mode: VideoFit = 'fill'): THREE.Object3D {
  const fit = videoFit(video.videoWidth / video.videoHeight, photo.width, photo.height, mode);
  const texture = new THREE.VideoTexture(video);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.repeat.set(fit.repeat[0], fit.repeat[1]);
  texture.offset.set(fit.offset[0], fit.offset[1]);
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(fit.width, fit.height), new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }));
  mesh.rotation.z = photo.rotation;
  mesh.position.z = 0.001; // just above the photo
  return mesh;
}
