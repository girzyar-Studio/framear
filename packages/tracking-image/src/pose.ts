// Pose maths for 8th Wall results. Camera space is OpenGL/Three.js style: camera looks down -Z, +Y up.
//
// Target space (what Pose.matrix maps from): the photo is centred at the origin, 1 unit tall,
// TARGET_ASPECT units wide, +Y up, +Z out of the photo towards the viewer. A 0.75 x 1 plane at the
// origin covers the photo exactly.

export type Vec3 = { x: number; y: number; z: number };
export type Quat = { x: number; y: number; z: number; w: number };

/** Width / height of every target: prepareTarget always makes 480x640 portrait images. */
export const TARGET_ASPECT = 0.75;

const rot = ({ x, y, z, w }: Quat) => [
  [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
  [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
  [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)],
];

/**
 * Target -> camera, 4x4 column-major.
 * camera: the camera's world pose (reality.position / rotation).
 * image: the detected image's world pose; height = scaledHeight * scale (world units).
 */
export function poseMatrix(camera: { position: Vec3; rotation: Quat }, image: { position: Vec3; rotation: Quat; height: number }): Float32Array {
  const Rc = rot(camera.rotation), Ri = rot(image.rotation);
  const d = [image.position.x - camera.position.x, image.position.y - camera.position.y, image.position.z - camera.position.z];
  const m = new Float32Array(16);
  for (let r = 0; r < 3; r++) {
    // Row r of Rc^T is column r of Rc.
    for (let c = 0; c < 3; c++) m[c * 4 + r] = (Rc[0][r] * Ri[0][c] + Rc[1][r] * Ri[1][c] + Rc[2][r] * Ri[2][c]) * image.height;
    m[12 + r] = Rc[0][r] * d[0] + Rc[1][r] * d[1] + Rc[2][r] * d[2];
  }
  m[15] = 1;
  return m;
}

/** Target-space points -> pixel coordinates of a width x height frame, through a GL projection (column-major). */
export function toPixels(projection: ArrayLike<number>, matrix: ArrayLike<number>, points: [number, number][], width: number, height: number): [number, number][] {
  const P = projection, M = matrix;
  return points.map(([x, y]) => {
    const c = [0, 1, 2].map((r) => M[r] * x + M[4 + r] * y + M[12 + r]);
    const clip = [0, 1, 3].map((r) => P[r] * c[0] + P[4 + r] * c[1] + P[8 + r] * c[2] + P[12 + r]);
    return [((clip[0] / clip[2] + 1) / 2) * width, ((1 - clip[1] / clip[2]) / 2) * height];
  });
}

/** The photo's corners in target space: top-left, top-right, bottom-right, bottom-left. */
export const TARGET_CORNERS: [number, number][] = [
  [-TARGET_ASPECT / 2, 0.5], [TARGET_ASPECT / 2, 0.5], [TARGET_ASPECT / 2, -0.5], [-TARGET_ASPECT / 2, -0.5],
];
