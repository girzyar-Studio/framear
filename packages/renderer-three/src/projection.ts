// Projection for a camera video shown with CSS `object-fit: cover` (scaled to fill the view, centre-cropped).

export interface CoverProjectionInput {
  videoWidth: number;
  videoHeight: number;
  viewWidth: number;
  viewHeight: number;
  /**
   * Field of view across the video's long side, degrees. Browsers do not report the lens,
   * so this is an estimate. shortcut: one default for all phones, replace with per-model calibration in Phase 3.
   */
  longSideFovDeg: number;
  near: number;
  far: number;
}

/** Column-major 4x4 matrix: camera space (looking down -z, +y up) -> clip space of the visible view. */
export function coverProjection(p: CoverProjectionInput): number[] {
  const scale = Math.max(p.viewWidth / p.videoWidth, p.viewHeight / p.videoHeight);
  const fVideo = Math.max(p.videoWidth, p.videoHeight) / 2 / Math.tan((p.longSideFovDeg * Math.PI) / 360);
  const f = fVideo * scale; // focal length in view pixels; crop is centred, so the principal point stays centred
  const { near: n, far: fa } = p;
  return [
    (2 * f) / p.viewWidth, 0, 0, 0,
    0, (2 * f) / p.viewHeight, 0, 0,
    0, 0, -(fa + n) / (fa - n), -1,
    0, 0, (-2 * fa * n) / (fa - n), 0,
  ];
}

/** Typical phone main camera across the long side of a 16:9 video [assumption, see Phase 3]. */
export const DEFAULT_LONG_SIDE_FOV_DEG = 65;

/**
 * Field of view across the video's long side from an OpenGL projection made for the full video frame
 * (e.g. a tracker's camera model), so drawing uses the same lens as tracking. Assumes square pixels.
 */
export function longSideFovFromProjection(projection: ArrayLike<number>, videoWidth: number, videoHeight: number): number {
  const focalPx = (projection[0] * videoWidth) / 2;
  return (2 * Math.atan(Math.max(videoWidth, videoHeight) / 2 / focalPx) * 180) / Math.PI;
}
