import { describe, expect, it } from 'vitest';
import { coverProjection, longSideFovFromProjection } from './projection';

// Where a camera-space point lands in view pixels, using the matrix.
function project(m: number[], [x, y, z]: number[], w: number, h: number) {
  const cx = m[0] * x + m[4] * y + m[8] * z + m[12];
  const cy = m[1] * x + m[5] * y + m[9] * z + m[13];
  const cw = m[3] * x + m[7] * y + m[11] * z + m[15];
  return [((cx / cw + 1) / 2) * w, ((1 - cy / cw) / 2) * h];
}

describe('coverProjection', () => {
  // Portrait phone video shown on a narrower portrait screen, and a landscape case.
  const cases = [
    { videoWidth: 720, videoHeight: 1280, viewWidth: 390, viewHeight: 844 },
    { videoWidth: 1280, videoHeight: 720, viewWidth: 1000, viewHeight: 400 },
  ];

  for (const c of cases) {
    it(`matches the cover-cropped video for ${c.videoWidth}x${c.videoHeight} on ${c.viewWidth}x${c.viewHeight}`, () => {
      const fov = 65;
      const m = coverProjection({ ...c, longSideFovDeg: fov, near: 0.01, far: 100 });
      // Independent pinhole model in video pixels, then the CSS cover transform to view pixels.
      const f = Math.max(c.videoWidth, c.videoHeight) / 2 / Math.tan((fov * Math.PI) / 360);
      const s = Math.max(c.viewWidth / c.videoWidth, c.viewHeight / c.videoHeight);
      const ox = (c.viewWidth - c.videoWidth * s) / 2;
      const oy = (c.viewHeight - c.videoHeight * s) / 2;
      for (const [x, y, z] of [[0, 0, -1], [0.3, -0.2, -1.5], [-0.5, 0.4, -0.8], [0.05, 0.9, -3]]) {
        const u = c.videoWidth / 2 + (f * x) / -z;
        const v = c.videoHeight / 2 - (f * y) / -z;
        const [px, py] = project(m, [x, y, z], c.viewWidth, c.viewHeight);
        expect(px).toBeCloseTo(ox + u * s, 6);
        expect(py).toBeCloseTo(oy + v * s, 6);
      }
    });
  }
});

describe('longSideFovFromProjection', () => {
  it('recovers the lens a projection was made with (portrait and landscape)', () => {
    for (const [w, h] of [[480, 640], [640, 480], [720, 1280]]) {
      const P = coverProjection({ videoWidth: w, videoHeight: h, viewWidth: w, viewHeight: h, longSideFovDeg: 64.6, near: 0.01, far: 100 });
      expect(longSideFovFromProjection(P, w, h)).toBeCloseTo(64.6, 6);
    }
  });

  it('reads the 8th Wall projection measured in the benchmark (portrait 480x640): ~64.6 deg', () => {
    expect(longSideFovFromProjection([2.11, 0, 0, 0, 0, 1.583], 480, 640)).toBeCloseTo(64.6, 1);
  });
});
