import { describe, expect, it } from 'vitest';
import { mainBackCamera } from './camera';

const cam = (label: string, deviceId: string, kind: MediaDeviceKind = 'videoinput') => ({ kind, label, deviceId });

describe('mainBackCamera', () => {
  it("picks the lowest-numbered back camera (founder's Android, 2026-12-09: Chrome's own pick was camera 4)", () => {
    const devices = [cam('camera 0, facing back', 'a'), cam('camera 1, facing front', 'f'), cam('camera 3, facing back', 'c'), cam('camera 2, facing back', 'b'), cam('camera 4, facing back', 'd')];
    expect(mainBackCamera(devices)).toBe('a');
    expect(mainBackCamera(devices.slice(2))).toBe('b'); // order in the list does not matter
  });
  it('understands the "camera2 N" naming of some phones', () => {
    expect(mainBackCamera([cam('camera2 2, facing back', 'x'), cam('camera2 0, facing back', 'y')])).toBe('y');
  });
  it('leaves other browsers to their own pick (iPhone names, no names before permission, microphones)', () => {
    expect(mainBackCamera([cam('Back Dual Wide Camera', 'i'), cam('Back Ultra Wide Camera', 'u')])).toBeUndefined();
    expect(mainBackCamera([cam('', 'z')])).toBeUndefined();
    expect(mainBackCamera([cam('camera 0, facing back', 'm', 'audioinput')])).toBeUndefined();
  });
});
