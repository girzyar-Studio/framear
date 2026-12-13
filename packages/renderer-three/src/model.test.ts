import { describe, expect, it } from 'vitest';
import { modelScale } from './model';

const portrait = { width: 0.75, height: 1 }, landscape = { width: 1.2, height: 0.9 };

describe('modelScale', () => {
  it('table: the footprint stays on the photo, the height within its long side', () => {
    expect(modelScale({ x: 2, y: 1, z: 1 }, portrait, 'table', 1)).toBeCloseTo(0.375); // wide: photo width decides
    expect(modelScale({ x: 1, y: 1, z: 4 }, portrait, 'table', 1)).toBeCloseTo(0.25); // deep: photo height decides
    expect(modelScale({ x: 0.5, y: 2, z: 0.5 }, landscape, 'table', 1)).toBeCloseTo(0.6); // tall: long side decides
  });
  it('wall: the front stays on the photo', () => {
    expect(modelScale({ x: 0.5, y: 2, z: 0.5 }, landscape, 'wall', 1)).toBeCloseTo(0.45); // photo height decides
    expect(modelScale({ x: 1, y: 1, z: 1 }, portrait, 'wall', 1)).toBeCloseTo(0.75);
  });
  it('uses the asked share, and any unit (a model in millimetres comes out the same size)', () => {
    const m = modelScale({ x: 1, y: 1, z: 1 }, portrait, 'table', 0.5);
    expect(m).toBeCloseTo(0.375);
    expect(modelScale({ x: 1000, y: 1000, z: 1000 }, portrait, 'table', 0.5) * 1000).toBeCloseTo(m);
  });
  it('accepts flat models, refuses empty ones', () => {
    expect(modelScale({ x: 1, y: 0, z: 1 }, portrait, 'table', 1)).toBeCloseTo(0.75);
    expect(() => modelScale({ x: 0, y: 0, z: 0 }, portrait, 'table')).toThrow('empty');
  });
});
