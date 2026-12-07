// MindAR adapter: replays MindAR 1.2.5's own per-frame logic (Controller.processVideo) one frame at a
// time so every prediction is tied to an exact frame. Uses MindAR internals (_detectAndMatch,
// _trackAndUpdate, _glModelViewMatrix), so it is pinned to this exact version.
import { Controller, Compiler } from 'https://cdn.jsdelivr.net/npm/mind-ar@1.2.5/dist/mindar-image.prod.js';

// MindAR's processVideo defaults, plus the low-jitter example from MindAR's docs.
export const MINDAR_CONFIGS = {
  'mindar-raw': { filter: false, filterMinCF: 0.001, filterBeta: 1000, warmupTolerance: 0, missTolerance: 0 },
  'mindar-default': { filter: true, filterMinCF: 0.001, filterBeta: 1000, warmupTolerance: 5, missTolerance: 5 },
  'mindar-tuned': { filter: true, filterMinCF: 0.0001, filterBeta: 0.001, warmupTolerance: 5, missTolerance: 5 },
};

// Copied from MindAR src/libs/one-euro-filter.js (MIT, (c) HiuKim Yuen) — not exported by the bundle.
class OneEuroFilter {
  constructor({ minCutOff, beta }) { this.minCutOff = minCutOff; this.beta = beta; this.dCutOff = 0.001; this.initialized = false; }
  reset() { this.initialized = false; }
  filter(t, x) {
    if (!this.initialized) { this.initialized = true; this.xPrev = x; this.dxPrev = x.map(() => 0); this.tPrev = t; return x; }
    const sf = (te, cutoff) => { const r = 2 * Math.PI * cutoff * te; return r / (r + 1); };
    const te = t - this.tPrev;
    const ad = sf(te, this.dCutOff);
    const dxHat = [], xHat = [];
    for (let i = 0; i < x.length; i++) {
      const dx = (x[i] - this.xPrev[i]) / te;
      dxHat[i] = ad * dx + (1 - ad) * this.dxPrev[i];
      const a = sf(te, this.minCutOff + this.beta * Math.abs(dxHat[i]));
      xHat[i] = a * x[i] + (1 - a) * this.xPrev[i];
    }
    this.xPrev = xHat; this.dxPrev = dxHat; this.tPrev = t;
    return xHat;
  }
}

export async function compileTarget(img) {
  const compiler = new Compiler();
  await compiler.compileImageTargets([img], () => {});
  return compiler.exportData();
}

const mul = (m, v) => [0, 1, 2, 3].map((r) => m[r] * v[0] + m[4 + r] * v[1] + m[8 + r] * v[2] + m[12 + r] * v[3]);

export async function createMindAR(name, compiled, { width, height }, warmupCanvas) {
  const cfg = MINDAR_CONFIGS[name];
  const c = new Controller({ inputWidth: width, inputHeight: height, ...cfg });
  const [[tw, th]] = c.addImageTargetsFromBuffer(compiled).dimensions;
  c.dummyRun(warmupCanvas);
  const proj = c.getProjectionMatrix();
  const st = { showing: false, isTracking: false, mvt: null, trackCount: 0, trackMiss: 0, filter: new OneEuroFilter({ minCutOff: cfg.filterMinCF, beta: cfg.filterBeta }) };

  // GL world matrix -> image-pixel corners (TL, TR, BR, BL of the target). GL model y = th - marker y.
  const corners = (wm) => [[0, 0], [tw, 0], [tw, th], [0, th]].map(([x, y]) => {
    const p = mul(proj, mul(wm, [x, th - y, 0, 1]));
    return [(p[0] / p[3] + 1) / 2 * width, (1 - p[1] / p[3]) / 2 * height];
  });

  return {
    async step(input, tMs) {
      const inputT = c.inputLoader.loadInput(input);
      if (!st.isTracking) {
        const { targetIndex, modelViewTransform } = await c._detectAndMatch(inputT, [0]);
        if (targetIndex !== -1) { st.isTracking = true; st.mvt = modelViewTransform; }
      }
      if (st.isTracking) {
        const m = await c._trackAndUpdate(inputT, st.mvt, 0);
        if (m === null) st.isTracking = false; else st.mvt = m;
      }
      inputT.dispose();
      // Show/hide hysteresis exactly as in processVideo.
      if (!st.showing && st.isTracking) {
        st.trackMiss = 0;
        if (++st.trackCount > cfg.warmupTolerance) { st.showing = true; st.filter.reset(); }
      }
      if (st.showing) {
        if (!st.isTracking) {
          st.trackCount = 0;
          if (++st.trackMiss > cfg.missTolerance) st.showing = false;
        } else st.trackMiss = 0;
      }
      if (!st.showing) return null;
      const wm = c._glModelViewMatrix(st.mvt, 0);
      return corners(cfg.filter ? st.filter.filter(tMs, wm) : wm);
    },
    dispose() { c.dispose(); },
  };
}
