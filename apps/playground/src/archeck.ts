// Phase 6 check: can this phone and browser do AR without a photo (WebXR immersive-ar)? Says which browser it
// really is (Brave calls itself Chrome), what the browser answers, and what happens when AR is really started.
import * as THREE from 'three';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const cells = new Map<string, HTMLElement>();
function row(name: string, value: string) {
  let cell = cells.get(name);
  if (!cell) {
    const tr = $<HTMLTableElement>('rows').insertRow();
    tr.insertCell().textContent = name;
    cells.set(name, (cell = tr.insertCell()));
  }
  cell.textContent = value;
}
const reason = (err: unknown) => `${(err as Error).name}: ${(err as Error).message}`;

interface Nav extends Navigator {
  brave?: { isBrave(): Promise<boolean> };
  userAgentData?: { getHighEntropyValues(hints: string[]): Promise<{ model?: string; platform?: string; platformVersion?: string; fullVersionList?: { brand: string; version: string }[] }> };
}

async function report() {
  const nav = navigator as Nav;
  const info = await nav.userAgentData?.getHighEntropyValues(['model', 'platformVersion', 'fullVersionList']).catch(() => undefined);
  const brands = info?.fullVersionList?.filter((b) => !/not.?a.?brand/i.test(b.brand)).map((b) => `${b.brand} ${b.version}`).join(', ');
  row('Browser', `${(await nav.brave?.isBrave()) ? 'BRAVE. ' : ''}${brands || navigator.userAgent}`);
  row('Phone', info?.model ? `${info.model}, ${info.platform} ${info.platformVersion}` : 'not told by the browser');
  row('Secure page', window.isSecureContext ? 'yes' : 'NO');
  row('AR feature present', navigator.xr ? 'yes' : 'NO');
  row('Browser says AR works', navigator.xr ? await navigator.xr.isSessionSupported('immersive-ar').then((ok) => (ok ? 'YES' : 'NO'), reason) : '-');
  row('Really started', 'not tried yet');
}

// Started even after a "no": the error, or an offer to install Google's AR service, tells more than the answer.
async function start() {
  if (!navigator.xr) { row('Really started', 'NO: the browser has no AR feature'); return; }
  row('Really started', 'starting…');
  let session: XRSession;
  try {
    session = await navigator.xr.requestSession('immersive-ar', { requiredFeatures: ['hit-test'], optionalFeatures: ['anchors', 'dom-overlay'], domOverlay: { root: $('overlay') } });
  } catch (err) {
    row('Really started', 'NO. ' + reason(err));
    return;
  }
  row('Really started', 'YES');
  row('Features', session.enabledFeatures?.join(', ') ?? 'not told by the browser');
  const t0 = performance.now();
  let surfaceMs = 0, frames = 0, boxes = 0, taps = 0, selects = 0;
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  session.addEventListener('end', () => {
    renderer.setAnimationLoop(null);
    renderer.dispose();
    const s = (performance.now() - t0) / 1000;
    row('Floor or table found', surfaceMs ? `YES, after ${(surfaceMs / 1000).toFixed(1)} s` : `NO, in ${s.toFixed(0)} s`);
    row('Boxes placed', String(boxes));
    row('Taps heard', `${taps} on the page, ${selects} AR taps (select)`);
    row('Speed', `${(frames / s).toFixed(0)} frames a second`);
  });
  $('stop').onclick = (e) => { e.stopPropagation(); void session.end(); }; // the Stop tap must not place a box
  $('hint').textContent = 'Point at the floor or a table and move the phone slowly';

  try {
    const scene = new THREE.Scene().add(new THREE.HemisphereLight(0xffffff, 0x444444, 3)), camera = new THREE.PerspectiveCamera();
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.06, 0.08, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x22c55e }));
    ring.matrixAutoUpdate = ring.visible = false;
    scene.add(ring);
    renderer.xr.enabled = true;
    renderer.xr.setReferenceSpaceType('local');
    await renderer.xr.setSession(session);
    const hits = await session.requestHitTestSource!({ space: await session.requestReferenceSpace('viewer') });
    const place = () => {
      if (!ring.visible) return;
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1).translate(0, 0.05, 0), new THREE.MeshStandardMaterial({ color: 0x22c55e }));
      box.applyMatrix4(ring.matrix);
      scene.add(box);
      boxes++;
      $('hint').textContent = 'Walk around the box: does it stay in its place? Each side is 10 cm.';
    };
    // Ordinary page taps where the page lies over the camera picture: in Samsung Internet (2026-12-14) the AR tap
    // event never came, while the Stop button's click did. 'select' only where the browser shows no page in AR.
    const overlay = !!session.domOverlayState;
    $('overlay').onclick = () => { taps++; if (overlay) place(); };
    session.addEventListener('select', () => { selects++; if (!overlay) place(); });
    renderer.setAnimationLoop((_, frame) => {
      frames++;
      const space = renderer.xr.getReferenceSpace();
      const pose = space && hits && frame?.getHitTestResults(hits)[0]?.getPose(space);
      ring.visible = !!pose;
      if (pose) {
        ring.matrix.fromArray(pose.transform.matrix);
        if (!surfaceMs) { surfaceMs = performance.now() - t0; $('hint').textContent = 'Tap the screen to put a box on the green ring'; }
      }
      renderer.render(scene, camera);
    });
  } catch (err) {
    row('Really started', 'Started, then failed. ' + reason(err));
    await session.end().catch(() => {});
  }
}

window.addEventListener('error', (e) => row('Error', e.message));
window.addEventListener('unhandledrejection', (e) => row('Error', reason(e.reason)));
$('start').onclick = () => void start();
void report();
