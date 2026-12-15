import { test as base, expect, type Page } from '@playwright/test';

// Each test gets its own Chrome: Chrome's simulated camera is shared by all pages of one browser and
// was seen to refuse a new page ("Requested device not found") right after another page used it.
// A phone has one page using its camera, so one browser per test matches the real case.
const test = base.extend<{ page: Page }>({
  page: async ({ playwright, baseURL }, use) => {
    const browser = await playwright.chromium.launch({
      channel: 'chrome',
      args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'],
    });
    const context = await browser.newContext({ baseURL, ignoreHTTPSErrors: true, viewport: { width: 390, height: 844 } });
    await use(await context.newPage());
    await browser.close();
  },
});

type State = { frames: number; video: number[]; error: string; tracking: boolean; corners: number[][]; trackMs: number; poseTime: number; pictureTime: number };
const state = (page: Page) => page.evaluate(() => (window as unknown as { __playground: State }).__playground);

async function start(page: Page) {
  await page.goto('./');
  await expect(page.locator('#caps tr')).toHaveCount(7); // capability list filled before Start
  await page.getByRole('button', { name: 'Start camera' }).click();
  await expect(page.locator('#status')).toContainText('Running');
}

test('camera starts and the 3D scene keeps drawing', async ({ page }) => {
  await start(page);
  const first = await state(page);
  await page.waitForTimeout(1000);
  const later = await state(page);
  expect(later.error).toBe('');
  expect(later.video[0]).toBeGreaterThan(0);
  expect(later.video[1]).toBeGreaterThan(0);
  expect(later.frames - first.frames).toBeGreaterThan(20); // drawing continuously (~60/s headed, fewer headless)
  // Video and 3D canvas must show (a blank screen once passed the checks above) the whole camera picture,
  // as large as fits and centred, never cropped (a crop looks zoomed in: founder, 2026-12-08).
  const [vw, vh] = later.video, fitH = Math.round(390 * vh / vw);
  for (const sel of ['video', 'canvas']) {
    const box = (await page.locator(`#stage ${sel}`).boundingBox())!;
    expect(box.width).toBe(390);
    expect(Math.abs(box.height - fitH)).toBeLessThanOrEqual(1);
    expect(Math.abs(box.y - (844 - fitH) / 2)).toBeLessThanOrEqual(1);
  }
  await page.screenshot({ path: 'test-results/playground.png' });
});

// fixme: Chrome's simulated camera refuses to reopen in the same page in ~7 of 12 runs (2026-12-04).
// Checked on a real phone instead (KNOWN-ISSUES K6). To try it: change `test.fixme` to `test` and run `corepack pnpm e2e`.
test.fixme('camera reopens after the page is hidden and shown again', async ({ page }) => {
  await start(page);
  // Simulate the phone stopping the camera on app switch, then the page becoming visible.
  await page.evaluate(() => (document.querySelector('video')!.srcObject as MediaStream).getTracks().forEach((t) => t.stop()));
  await page.waitForTimeout(500); // a real app switch takes far longer than this
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect.poll(() => page.evaluate(() => {
    const s = document.querySelector('video')!.srcObject as MediaStream;
    return s.getVideoTracks()[0].readyState;
  })).toBe('live');
  expect((await state(page)).error).toBe('');
});

test.describe(() => {
  // The check below names the test-rig case where the simulated camera dies (retries: playwright.config.ts).
  test('Record 10 s saves a video of the camera', async ({ page }) => {
    test.setTimeout(60_000);
    await start(page);
    await page.waitForTimeout(1000);
    const track = () => page.evaluate(() => (document.querySelector('video')!.srcObject as MediaStream).getVideoTracks()[0].readyState);
    expect(await track(), 'simulated camera ended before recording (test rig problem, not the page)').toBe('live');
    const download = page.waitForEvent('download', { timeout: 20_000 });
    await page.getByRole('button', { name: 'Record 10 s' }).click();
    await expect(page.locator('#status')).toContainText('Recording');
    const file = await download;
    expect(file.suggestedFilename()).toMatch(/^framear-clip-.*\.(webm|mp4)$/);
    await file.saveAs(`test-results/${file.suggestedFilename()}`); // kept for a manual bench:import check
    await expect(page.locator('#status')).toContainText('Saved');
    expect((await state(page)).error).toBe(''); // also fails if the recording stopped early
  });
});

// Synthetic 'static' clip as the camera (made by playwright.config.ts). Its photo sits still at these
// exact corners in the 640x480 frame (tools/phase0/out/static/gt.json): TL, TR, BR, BL.
const STATIC_CORNERS = [[204.2, 101.8], [428.8, 73.6], [453.8, 399.8], [213.3, 403.3]];

// Desktop, and an Android phone held sideways (8th Wall reads orientation from the screen: KNOWN-ISSUES K9).
const ANDROID_UA = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Mobile Safari/537.36';
// 'wide screen': the camera picture (640x480) is shown smaller with bars at the sides; the outline must follow it.
for (const [name, device] of [
  ['desktop', {}],
  ['phone held sideways', { isMobile: true, hasTouch: true, userAgent: ANDROID_UA, screen: { width: 640, height: 480 } }],
  ['wide screen', { viewport: { width: 960, height: 360 } }],
] as const) test(`Track mode draws the outline on the photo (${name})`, async ({ playwright, baseURL }) => {
  test.setTimeout(90_000);
  const repo = test.info().config.rootDir.replaceAll('\\', '/').replace(/apps\/playground\/e2e\/?$/, ''); // Chrome needs absolute paths
  const browser = await playwright.chromium.launch({
    channel: 'chrome',
    args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${repo}test-results/static.y4m`],
  });
  // Same size as the frame, so screen pixels = frame pixels.
  const page = await (await browser.newContext({ baseURL, ignoreHTTPSErrors: true, viewport: { width: 640, height: 480 }, ...device })).newPage();
  try {
    await page.goto('./');
    await page.locator('#photo').setInputFiles(`${repo}tools/phase0/out/static/target.png`);
    // From its first moment, also while the tracker still loads, the camera picture must fit the screen (an iPhone
    // showed it at its raw size, zoomed in, during "Getting ready", 2026-12-14).
    await page.evaluate(() => {
      const w = window as unknown as { __tallest: number }; w.__tallest = 0;
      const look = () => { w.__tallest = Math.max(w.__tallest, document.querySelector('#stage video')?.getBoundingClientRect().height ?? 0); requestAnimationFrame(look); };
      look();
    });
    await page.getByRole('button', { name: 'Start camera' }).click();
    await expect(page.locator('#status')).toContainText('Tracking', { timeout: 45_000 });
    expect(await page.evaluate(() => (window as unknown as { __tallest: number }).__tallest), 'camera picture never larger than the screen').toBeLessThanOrEqual(page.viewportSize()!.height);
    await expect.poll(async () => (await state(page)).tracking, { timeout: 20_000 }).toBe(true);
    await page.waitForTimeout(1000); // let the engine settle past its first-detection dropout
    const s = await state(page);
    expect(s.error).toBe('');
    expect(s.tracking).toBe(true);
    expect(s.pictureTime, 'picture on screen is from the same camera frame as the outline (K12)').toBe(s.poseTime);
    // Whole 640x480 picture, as large as fits, centred.
    const { width: pw, height: ph } = page.viewportSize()!, k = Math.min(pw / 640, ph / 480);
    s.corners.forEach(([x, y], i) => {
      expect(Math.abs(x - ((pw - 640 * k) / 2 + STATIC_CORNERS[i][0] * k)), `corner ${i} x`).toBeLessThan(4);
      expect(Math.abs(y - ((ph - 480 * k) / 2 + STATIC_CORNERS[i][1] * k)), `corner ${i} y`).toBeLessThan(4);
    });
    await page.screenshot({ path: `test-results/tracking-${name.replaceAll(' ', '-')}.png` });
    // The camera picture is drawn (a black background once passed the checks above): sample the screenshot.
    const lit = await page.evaluate(async ([png, x0, w]) => {
      const img = new Image(); img.src = 'data:image/png;base64,' + png; await img.decode();
      const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height;
      const g = cv.getContext('2d')!; g.drawImage(img, 0, 0);
      const d = g.getImageData(x0, 0, w, 200).data; // top part of the picture: no bars, no buttons
      let bright = 0; for (let i = 0; i < d.length; i += 4) bright += d[i] + d[i + 1] + d[i + 2] > 150 ? 1 : 0;
      return bright / (d.length / 4);
    }, [(await page.screenshot()).toString('base64'), Math.ceil((pw - 640 * k) / 2), Math.floor(640 * k)] as const);
    expect(lit, 'share of bright pixels in the camera picture').toBeGreaterThan(0.3);
    // Speed line and report for the phone session (Phase 3.5).
    await expect(page.locator('#stats')).toContainText('ms/frame');
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download report' }).click();
    expect((await download).suggestedFilename()).toMatch(/^framear-report-.*\.json$/);
  } finally {
    await browser.close();
  }
});

// Customer page (apps/viewer, Phase 4): the demo experience's photo is the synthetic 'static' target, which
// the simulated camera shows. Its photo is 3:4 and the video fills it, so the video's corners are the photo's.
// 'store-…' are the same experiences loaded from the stand-in customer store (another address, CORS).
// '…-3d' (Phase 5) has a 3D model instead of a video: its animation must run.
for (const name of ['demo', 'store-demo', 'demo-3d', 'store-demo-3d']) test(`viewer: ${name} plays on the photo`, async ({ playwright, baseURL }) => {
  test.skip(name.startsWith('store-') && !baseURL?.startsWith('https://localhost'), 'the stand-in store runs only with the local build');
  test.setTimeout(90_000);
  const repo = test.info().config.rootDir.replaceAll('\\', '/').replace(/apps\/playground\/e2e\/?$/, '');
  const browser = await playwright.chromium.launch({
    channel: 'chrome',
    args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${repo}test-results/static.y4m`],
  });
  const page = await (await browser.newContext({ baseURL, ignoreHTTPSErrors: true, viewport: { width: 640, height: 480 } })).newPage();
  const clock = name.endsWith('3d') ? 'modelTime' : 'videoTime';
  type Viewer = { tracking: boolean; videoTime: number; modelTime: number; corners: number[][]; error: string };
  const viewer = () => page.evaluate(() => (window as unknown as { __viewer: Viewer }).__viewer);
  try {
    // Locally also the live view (?live): the page posts its state and a snapshot to the PC server.
    const live = name === 'demo' && !!baseURL?.startsWith('https://localhost');
    const sentState = live && page.waitForResponse((r) => r.url().endsWith('/__live/state') && r.ok(), { timeout: 60_000 });
    const sentFrame = live && page.waitForResponse((r) => r.url().endsWith('/__live/frame') && r.ok(), { timeout: 60_000 });
    await page.goto(`v/?e=${name}${live ? '&live' : ''}`);
    await page.getByRole('button', { name: 'Tap to start' }).click({ timeout: 30_000 });
    await expect.poll(async () => (await viewer())[clock], { timeout: 45_000 }).toBeGreaterThan(0);
    const t1 = (await viewer())[clock];
    await page.waitForTimeout(1500);
    const s = await viewer();
    expect(s.error).toBe('');
    expect(s.tracking).toBe(true);
    expect(s[clock], 'video or animation keeps playing').toBeGreaterThan(t1 + 0.5);
    s.corners.forEach(([x, y], i) => {
      expect(Math.abs(x - STATIC_CORNERS[i][0]), `photo corner ${i} x`).toBeLessThan(4);
      expect(Math.abs(y - STATIC_CORNERS[i][1]), `photo corner ${i} y`).toBeLessThan(4);
    });
    if (sentState && sentFrame) {
      expect(JSON.parse((await sentState).request().postData()!).state.page).toBe('customer');
      expect(Number(await (await sentFrame).text()), 'snapshot JPEG bytes saved by the PC').toBeGreaterThan(2000);
    }
    const png = (await page.screenshot({ path: `test-results/viewer-${name}.png` })).toString('base64');
    if (name === 'demo-3d') { // seen from above: the cake's pink top covers the middle of the photo
      const [r, g, b] = await page.evaluate(async (png) => {
        const img = new Image(); img.src = 'data:image/png;base64,' + png; await img.decode();
        const cv = document.createElement('canvas'); const c = cv.getContext('2d')!; cv.width = cv.height = 1;
        c.drawImage(img, 300, 225, 10, 10, 0, 0, 1, 1);
        return [...c.getImageData(0, 0, 1, 1).data];
      }, png);
      expect(r > 180 && r - g > 40 && b > g, `pink in the middle, got ${r},${g},${b}`).toBe(true);
    }
  } finally {
    await browser.close();
  }
});

test('viewer: a wrong link says so', async ({ page }) => {
  await page.goto('v/?e=no-such-experience');
  await expect(page.locator('#status')).toContainText('does not lead to an experience');
  await expect(page.getByRole('button', { name: 'Tap to start' })).toBeHidden();
});

test('viewer: a missing 3D model says so', async ({ page, baseURL }) => {
  test.skip(!baseURL?.startsWith('https://localhost'), 'the stand-in store runs only with the local build');
  await page.goto('v/?e=store-broken');
  await expect(page.locator('#status')).toContainText('3D model could not be loaded');
});

// Camera test page (phone sessions): one picture per back camera and size, each sent to the PC server.
test('camera test page sends a picture per camera and size', async ({ page, baseURL }) => {
  test.skip(!baseURL?.startsWith('https://localhost'), 'needs the local test server');
  test.setTimeout(60_000);
  let frames = 0;
  page.on('response', (r) => { if (r.url().endsWith('/__live/frame') && r.ok()) frames++; });
  await page.goto('camtest.html');
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.locator('#status')).toContainText('Done: 5 pictures', { timeout: 45_000 }); // the fake camera: one back camera x 5 sizes
  await expect.poll(() => frames).toBe(5);
});

// AR check page (Phase 6). Desktop Chrome has no AR, so the "no" path is tested here; AR itself needs a real phone.
test('AR check page names the browser and explains why AR did not start', async ({ page }) => {
  await page.goto('archeck.html');
  await expect(page.locator('#rows')).toContainText('Browser says AR worksNO');
  await expect(page.locator('#rows')).toContainText(/Browser.*Chrome \d+/);
  await page.getByRole('button', { name: 'Start AR' }).click();
  await expect(page.locator('#rows')).toContainText(/Really startedNO\. \w+Error/);
});

// Floor AR (Phase 6) in Meta's WebXR emulator (a headset in a synthetic room; phones show the page over the camera
// and send taps as clicks instead, which only a real phone checks). Look down, press the trigger: the model must
// stand on the floor in front, and its animation run.
test('viewer: floor AR puts the model on the floor (emulated)', async ({ page }) => {
  test.setTimeout(90_000);
  type Device = { quaternion: { set(x: number, y: number, z: number, w: number): void }; controllers: { right?: { updateButtonValue(id: string, v: number): void } } };
  type Viewer = { surface: boolean; placed: number; modelAt: number[]; modelTime: number; error: string };
  const viewer = () => page.evaluate(() => (window as unknown as { __viewer: Viewer }).__viewer);
  const device = <T,>(fn: (d: Device) => T) => page.evaluate(`(${fn})(window.__xrDevice)`) as Promise<T>;
  await page.addInitScript({ path: 'test-results/xr-emulator/xr-emulator.js' });
  await page.goto('v/?e=demo-floor');
  await page.evaluate(() => (window as unknown as { __xrReady: Promise<void> }).__xrReady);
  await page.getByRole('button', { name: 'Tap to start' }).click({ timeout: 30_000 });
  await device((d) => d.quaternion.set(-Math.sin(0.45), 0, 0, Math.cos(0.45))); // looking 52° down
  await expect.poll(async () => (await viewer()).surface, { timeout: 30_000 }).toBe(true);
  await device((d) => d.controllers.right!.updateButtonValue('trigger', 1));
  await page.waitForTimeout(300);
  await device((d) => d.controllers.right!.updateButtonValue('trigger', 0));
  await expect.poll(async () => (await viewer()).placed, { timeout: 10_000 }).toBeGreaterThan(0);
  const t1 = (await viewer()).modelTime;
  await page.waitForTimeout(1000);
  const s = await viewer();
  expect(s.error).toBe('');
  expect(s.modelTime, 'animation runs').toBeGreaterThan(t1 + 0.5);
  const [x, y, z] = s.modelAt;
  expect(y, 'on the floor, well below the headset').toBeLessThan(-1);
  expect(z, 'in front').toBeLessThan(0);
  expect(Math.abs(x), 'straight ahead').toBeLessThan(0.3);
  await page.screenshot({ path: 'test-results/floor-ar.png' });
});

test('viewer: floor AR says so on a phone or browser without it', async ({ page }) => {
  await page.goto('v/?e=demo-floor'); // desktop Chrome: no AR
  await expect(page.locator('#status')).toContainText('cannot place 3D models in your room');
  await expect(page.getByRole('button', { name: 'Tap to start' })).toBeHidden();
});
