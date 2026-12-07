// What this phone/browser can do (ported from tools/device-probe, Phase 0).

export interface Capabilities {
  secureContext: boolean;
  camera: boolean;
  webgl2: boolean;
  wasmSimd: boolean;
  /** WebXR immersive-ar: markerless AR inside the page (Android Chrome on ARCore phones). */
  webxrAR: boolean;
  /** Apple AR Quick Look link support. Unreliable inside in-app browsers (ADR 0002). */
  quickLook: boolean;
  /** Name of a detected social-app browser, or null. */
  inAppBrowser: string | null;
}

const IN_APP: [RegExp, string][] = [
  [/Instagram/i, 'Instagram'],
  [/FBAN|FBAV|FB_IAB/i, 'Facebook'],
  [/WhatsApp/i, 'WhatsApp'],
  [/Line\//i, 'Line'],
  [/Snapchat/i, 'Snapchat'],
];

/** Social apps' built-in browsers often block the camera or Apple's AR viewer. */
export function detectInAppBrowser(userAgent: string): string | null {
  return IN_APP.find(([re]) => re.test(userAgent))?.[1] ?? null;
}

// Smallest WebAssembly module that uses a SIMD instruction.
const SIMD_PROBE = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11]);

export async function detectCapabilities(): Promise<Capabilities> {
  const xr = (navigator as Navigator & { xr?: { isSessionSupported(mode: string): Promise<boolean> } }).xr;
  let webxrAR = false;
  try {
    webxrAR = !!xr && (await xr.isSessionSupported('immersive-ar'));
  } catch {
    webxrAR = false;
  }
  return {
    secureContext: window.isSecureContext,
    camera: !!navigator.mediaDevices?.getUserMedia,
    webgl2: !!document.createElement('canvas').getContext('webgl2'),
    wasmSimd: typeof WebAssembly === 'object' && WebAssembly.validate(SIMD_PROBE),
    webxrAR,
    quickLook: document.createElement('a').relList.supports?.('ar') ?? false,
    inAppBrowser: detectInAppBrowser(navigator.userAgent),
  };
}
