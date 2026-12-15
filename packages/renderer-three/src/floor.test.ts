import { describe, expect, it } from 'vitest';
import { faceViewer } from './floor';

describe('faceViewer', () => {
  it('turns the model front (+z) towards the viewer', () => {
    expect(faceViewer({ x: 0, z: 0 }, { x: 0, z: 2 })).toBeCloseTo(0); // viewer straight ahead
    expect(faceViewer({ x: 0, z: 0 }, { x: 2, z: 0 })).toBeCloseTo(Math.PI / 2); // viewer to the right: turn left by 90°
    expect(Math.abs(faceViewer({ x: 0, z: 0 }, { x: 0, z: -2 }))).toBeCloseTo(Math.PI); // behind
  });
  it('works where the model stands, not only at the origin', () => {
    expect(faceViewer({ x: 1, z: 1 }, { x: 2, z: 2 })).toBeCloseTo(Math.PI / 4);
  });
});
