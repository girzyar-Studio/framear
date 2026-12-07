import { describe, expect, it } from 'vitest';
import { videoFit } from './video-plane';

describe('videoFit', () => {
  it('fill: covers the photo, crops the wider video at the sides', () => {
    const f = videoFit(16 / 9, 0.75, 1, 'fill'); // landscape video on a portrait photo
    expect([f.width, f.height]).toEqual([0.75, 1]);
    expect(f.repeat[0]).toBeCloseTo(0.75 / (16 / 9));
    expect(f.repeat[1]).toBe(1);
    expect(f.offset[0]).toBeCloseTo((1 - 0.75 / (16 / 9)) / 2);
  });
  it('fill: crops the taller video at top and bottom', () => {
    const f = videoFit(9 / 16, 1, 1, 'fill');
    expect(f.repeat).toEqual([1, 9 / 16]);
  });
  it('fit: whole video visible inside the photo', () => {
    expect(videoFit(16 / 9, 0.75, 1, 'fit')).toMatchObject({ width: 0.75, height: 0.75 / (16 / 9) });
    expect(videoFit(9 / 16, 1, 1, 'fit')).toMatchObject({ width: 9 / 16, height: 1 });
  });
  it('same shape: no crop, full size either way', () => {
    for (const mode of ['fill', 'fit'] as const) expect(videoFit(0.75, 0.75, 1, mode)).toEqual({ width: 0.75, height: 1, repeat: [1, 1], offset: [0, 0] });
  });
});
