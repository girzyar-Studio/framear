import { defineConfig } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';

// Tracking test input: the synthetic 'static' clip (exact photo corners known) as Chrome's simulated
// camera. Paths are relative to the repo root, where `corepack pnpm e2e` runs.
if (!existsSync('tools/phase0/out/static/gt.json')) execFileSync('python', ['tools/phase0/synth.py', '--seed', '7', '--out', 'tools/phase0/out'], { stdio: 'inherit' });
if (!existsSync('test-results/static.y4m')) {
  mkdirSync('test-results', { recursive: true });
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-framerate', '30', '-i', 'tools/phase0/out/static/frames/%04d.jpg', '-frames:v', '30', '-pix_fmt', 'yuv420p', 'test-results/static.y4m']);
}
// A stand-in for the customer store (ROADMAP 4.7): the demos under other names, served from another address.
for (const demo of ['demo', 'demo-3d']) cpSync(`apps/viewer/experiences/${demo}`, `test-results/store/store-${demo}`, { recursive: true });
// The store's 3D demo hangs on a wall and is Meshopt-compressed, the built-in one lies on a table and is plain:
// both placements and both file kinds get tested.
cpSync('apps/playground/e2e/model-meshopt.glb', 'test-results/store/store-demo-3d/model.glb');
writeFileSync('test-results/store/store-demo-3d/experience.json', JSON.stringify({ photo: 'photo.png', model: 'model.glb', place: 'wall' }));
mkdirSync('test-results/store/store-broken', { recursive: true });
cpSync('apps/viewer/experiences/demo/photo.png', 'test-results/store/store-broken/photo.png');
writeFileSync('test-results/store/store-broken/experience.json', JSON.stringify({ photo: 'photo.png', model: 'missing.glb' }));

// Uses the Chrome already installed on this machine (no Playwright browser download) with its
// built-in fake camera. A fake camera proves the page works end to end, not that tracking or
// performance are right on a phone — that still needs a real device.
export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  workers: 1, // two Chromes sharing the simulated camera cut each other off (TESTING.md)
  // Right after another test's Chrome closed, the simulated camera sometimes dies within a second (TESTING.md,
  // KNOWN-ISSUES K2). Retried tests are reported as "flaky", so this stays visible.
  retries: 2,
  // E2E_URL (e.g. the published https://girzyar-studio.github.io/framear/): test that site instead of a local build.
  use: { baseURL: process.env.E2E_URL ?? 'https://localhost:5199' }, // browser + fake camera: see the fixture in e2e/playground.spec.ts
  webServer: process.env.E2E_URL ? undefined : [{
    // Test the built page (what a phone gets), not the dev server, which can reload the page mid-test.
    // Both pages, as published: test page at /, customer page (apps/viewer) at /v/.
    // xr-emulator: test-only WebXR emulator script for the floor AR test (e2e/xr-emulator.ts).
    command: 'vite build --config apps/playground/e2e/xr-emulator.vite.ts apps/playground/e2e && vite build apps/playground && vite build apps/viewer --outDir ../playground/dist/v --emptyOutDir && vite preview apps/playground --port 5199 --strictPort',
    cwd: '../..',
    env: { VITE_CONTENT_URL: 'http://localhost:5198/' },
    url: 'https://localhost:5199',
    ignoreHTTPSErrors: true,
    reuseExistingServer: false,
  }, {
    // The store: plain files from another address, allowed for localhost pages (Vite's default CORS rule),
    // like the CORS rule the real store gets.
    command: 'vite preview test-results/store --outDir . --port 5198 --strictPort',
    cwd: '../..',
    url: 'http://localhost:5198/store-demo/experience.json',
    reuseExistingServer: false,
  }],
});
