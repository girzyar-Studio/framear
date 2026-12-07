import { describe, expect, it } from 'vitest';
import { TARGET_CORNERS, poseMatrix, toPixels, type Quat, type Vec3 } from './pose';

// Independent reference: the Phase 0 bench formula (tools/bench-web/eighthwall.js cornersOf), which
// produced the scores ADR 0001 rests on. Pose.matrix must give the same pixel corners.
const quatToMat = ({ x, y, z, w }: Quat) => [
  [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
  [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
  [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)],
];
const mv = (m: number[][], v: number[]) => m.map((r) => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]);
const mtv = (m: number[][], v: number[]) => [0, 1, 2].map((c) => m[0][c] * v[0] + m[1][c] * v[1] + m[2][c] * v[2]);
function phase0Corners(P: number[], cam: { position: Vec3; rotation: Quat }, img: { position: Vec3; rotation: Quat; scaledWidth: number; scaledHeight: number; scale: number }, w: number, h: number) {
  const Rc = quatToMat(cam.rotation), Ri = quatToMat(img.rotation), cp = cam.position, ip = img.position;
  const hw = (img.scaledWidth * img.scale) / 2, hh = (img.scaledHeight * img.scale) / 2;
  return [[-hw, hh], [hw, hh], [hw, -hh], [-hw, -hh]].map(([x, y]) => {
    const wp = mv(Ri, [x, y, 0]).map((v, k) => v + [ip.x, ip.y, ip.z][k]);
    const c = mtv(Rc, [wp[0] - cp.x, wp[1] - cp.y, wp[2] - cp.z]);
    const clip = [0, 1, 3].map((r) => P[r] * c[0] + P[4 + r] * c[1] + P[8 + r] * c[2] + P[12 + r]);
    return [((clip[0] / clip[2] + 1) / 2) * w, ((1 - clip[1] / clip[2]) / 2) * h];
  });
}

let seed = 1;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
const quat = (): Quat => { const q = [rnd(), rnd(), rnd(), rnd()], n = Math.hypot(...q); return { x: q[0] / n, y: q[1] / n, z: q[2] / n, w: q[3] / n }; };

describe('poseMatrix', () => {
  it('projects the photo corners exactly like the Phase 0 benchmark formula', () => {
    const P = [2.11, 0, 0, 0, 0, 1.583, 0, 0, 0, 0, -1, -1, 0, 0, -0.02, 0]; // measured 8th Wall projection, portrait
    for (let k = 0; k < 50; k++) {
      // Camera a little away from the target, looking roughly at it: corners stay in front of the camera.
      const camera = { position: { x: rnd() * 0.2, y: rnd() * 0.2, z: 2 + rnd() * 0.5 }, rotation: { x: rnd() * 0.1, y: rnd() * 0.1, z: rnd() * 0.1, w: 1 } };
      const n = Math.hypot(camera.rotation.x, camera.rotation.y, camera.rotation.z, 1);
      camera.rotation = { x: camera.rotation.x / n, y: camera.rotation.y / n, z: camera.rotation.z / n, w: 1 / n };
      const image = { position: { x: rnd() * 0.1, y: rnd() * 0.1, z: rnd() * 0.1 }, rotation: k % 2 ? quat() : { x: 0, y: 0, z: 0, w: 1 }, scaledHeight: 1, scaledWidth: 0.75, scale: 0.5 + Math.abs(rnd()) };
      const ref = phase0Corners(P, camera, image, 480, 640);
      const m = poseMatrix(camera, { position: image.position, rotation: image.rotation, height: image.scaledHeight * image.scale });
      const got = toPixels(P, m, TARGET_CORNERS, 480, 640);
      got.flat().forEach((v, i) => expect(v).toBeCloseTo(ref.flat()[i], 2));
    }
  });
});
