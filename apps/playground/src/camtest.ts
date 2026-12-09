// Camera test (run from the PC's test server, `corepack pnpm phone`): every back camera at several sizes, one
// picture each, sent to the PC (test-results/live/) so the widest view can be measured. Phone must not move.
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const msg = $('status'), list = $('list'), video = $<HTMLVideoElement>('video'), startBtn = $<HTMLButtonElement>('start');
const SIZES = [[1280, 720], [1280, 960], [1920, 1080], [1920, 1440], [4096, 3072]];
const post = (kind: string, body: BodyInit) => fetch(new URL(`__live/${kind}`, document.baseURI), { method: 'POST', body });
const wait = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

startBtn.onclick = async () => {
  startBtn.disabled = true;
  try {
    // Labels and device ids are only listed after camera permission.
    (await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })).getTracks().forEach((t) => t.stop());
    const cams = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput');
    list.textContent = cams.map((c, i) => `${i}: ${c.label}`).join('\n');
    const back = cams.filter((c) => !/front|user/i.test(c.label));
    const runs = back.flatMap((cam) => SIZES.map(([w, h]) => ({ cam, w, h })));
    const snap = document.createElement('canvas');
    for (const [i, { cam, w, h }] of runs.entries()) {
      msg.textContent = `Keep still: picture ${i + 1} of ${runs.length} (${cam.label}, ${w}x${h})`;
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { deviceId: { exact: cam.deviceId }, width: { ideal: w }, height: { ideal: h } } });
      } catch (err) {
        await post('state', JSON.stringify({ time: new Date().toISOString(), state: { page: 'camtest', run: i + 1, label: cam.label, requested: [w, h], error: String(err) } }));
        continue;
      }
      video.srcObject = stream;
      await video.play();
      await wait(1500); // exposure and focus settle
      const track = stream.getVideoTracks()[0];
      snap.width = 480;
      snap.height = Math.round((480 * video.videoHeight) / video.videoWidth);
      snap.getContext('2d')!.drawImage(video, 0, 0, snap.width, snap.height);
      const jpeg = await new Promise<Blob | null>((ok) => snap.toBlob(ok, 'image/jpeg', 0.8));
      // State first, then its picture: the server numbers pictures in arrival order.
      await post('state', JSON.stringify({ time: new Date().toISOString(), state: { page: 'camtest', run: i + 1, label: cam.label, requested: [w, h], got: [video.videoWidth, video.videoHeight], settings: track.getSettings(), capabilities: track.getCapabilities?.() } }));
      if (jpeg) await post('frame', jpeg);
      stream.getTracks().forEach((t) => t.stop());
    }
    msg.textContent = `Done: ${runs.length} pictures sent to the PC.`;
  } catch (err) {
    msg.textContent = 'Camera test failed: ' + (err as Error).message;
  }
  startBtn.disabled = false;
};
