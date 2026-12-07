import { describe, expect, it } from 'vitest';
import { photoInTarget, targetCrop } from './target';

describe('targetCrop', () => {
  it('keeps the largest centred 3:4 portrait area', () => {
    expect(targetCrop(480, 640)).toEqual({ rotate: false, cropWidth: 480, cropHeight: 640 });
    expect(targetCrop(1000, 1000)).toEqual({ rotate: false, cropWidth: 750, cropHeight: 1000 }); // square: sides cut
    expect(targetCrop(600, 1600)).toEqual({ rotate: false, cropWidth: 600, cropHeight: 800 }); // tall: top/bottom cut
  });

  it('turns landscape photos to portrait first', () => {
    expect(targetCrop(4000, 3000)).toEqual({ rotate: true, cropWidth: 3000, cropHeight: 4000 });
    expect(targetCrop(1920, 1080)).toEqual({ rotate: true, cropWidth: 1080, cropHeight: 1440 });
  });
});

describe('photoInTarget', () => {
  it('portrait 3:4 photo is exactly the tracked area', () => {
    expect(photoInTarget(480, 640)).toEqual({ width: 0.75, height: 1, rotation: 0 });
  });
  it('square photo: wider than the tracked 3:4 area', () => {
    expect(photoInTarget(1000, 1000)).toEqual({ width: 1, height: 1, rotation: 0 });
  });
  it('tall photo: taller than the tracked area', () => {
    expect(photoInTarget(600, 1600)).toEqual({ width: 0.75, height: 2, rotation: 0 });
  });
  it('landscape photo: own size upright, content turned back by -90°', () => {
    expect(photoInTarget(4000, 3000)).toEqual({ width: 1, height: 0.75, rotation: -Math.PI / 2 });
  });
});
