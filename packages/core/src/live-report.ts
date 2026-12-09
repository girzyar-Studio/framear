// Live view for phone tests on the same Wi-Fi: a page opened with ?live sends, about once a second, its state
// and a small snapshot of the screen to the PC's test server (`corepack pnpm phone`, apps/playground/vite.config.ts).
// Returns a function to call right after each draw (a WebGL picture can only be read then); without ?live it does nothing.
export function liveReporter(getState: () => unknown, layers: (HTMLVideoElement | HTMLCanvasElement)[]): () => void {
  if (!new URLSearchParams(location.search).has('live')) return () => {};
  const snap = document.createElement('canvas');
  const url = (kind: string) => new URL(`__live/${kind}`, document.baseURI).href;
  let last = 0, busy = false;
  return () => {
    const now = performance.now();
    if (busy || now - last < 1000) return;
    last = now;
    busy = true;
    const top = layers[layers.length - 1];
    const w = top instanceof HTMLVideoElement ? top.videoWidth : top.width, h = top instanceof HTMLVideoElement ? top.videoHeight : top.height;
    snap.width = 270;
    snap.height = Math.round((270 * h) / w) || 360;
    const g = snap.getContext('2d')!;
    for (const layer of layers) g.drawImage(layer, 0, 0, snap.width, snap.height); // all layers share the picture's box
    const body = JSON.stringify({ time: new Date().toISOString(), state: getState() });
    snap.toBlob((jpeg) => {
      Promise.all([fetch(url('state'), { method: 'POST', body }), jpeg && fetch(url('frame'), { method: 'POST', body: jpeg })])
        .catch(() => {}) // the PC server is gone: the test page keeps working
        .finally(() => { busy = false; });
    }, 'image/jpeg', 0.6);
  };
}
