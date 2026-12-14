import basicSsl from '@vitejs/plugin-basic-ssl';
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Connect, Plugin } from 'vite';
import { defineConfig } from 'vite';

// Live view for phone tests (packages/core/src/live-report.ts): pages opened with ?live POST their state and a
// snapshot about once a second; saved to test-results/live/ (log.jsonl, latest.jpg, frame-NNNN.jpg).
// Only in the PC's dev/preview server, never in the published site. Anyone on the same Wi-Fi could post here
// while it runs: fixed file names, 2 MB limit.
function liveView(): Plugin {
  const dir = new URL('../../test-results/live/', import.meta.url);
  let frames = 0;
  const handle: Connect.NextHandleFunction = (req, res, next) => {
    const kind = req.method === 'POST' ? req.url?.match(/\/__live\/(state|frame)$/)?.[1] : undefined;
    if (!kind) return next();
    const chunks: Buffer[] = [];
    let size = 0;
    req.on('data', (c: Buffer) => { size += c.length; if (size <= 2e6) chunks.push(c); });
    req.on('end', () => {
      if (size > 2e6) { res.statusCode = 413; res.end(); return; }
      mkdirSync(dir, { recursive: true });
      const body = Buffer.concat(chunks);
      if (kind === 'frame') {
        writeFileSync(new URL('latest.jpg', dir), body);
        writeFileSync(new URL(`frame-${String(++frames).padStart(4, '0')}.jpg`, dir), body);
      } else {
        appendFileSync(new URL('log.jsonl', dir), body.toString('utf8').replace(/\n/g, ' ') + '\n');
      }
      res.end(String(body.length)); // bytes saved, checked by the e2e test
    });
  };
  return { name: 'framear-live-view', configureServer: (s) => { s.middlewares.use(handle); }, configurePreviewServer: (s) => { s.middlewares.use(handle); } };
}

// HTTPS (self-signed) so phones on the same Wi-Fi may use the camera.
// publicDir: the tracking engine's files, served untouched (packages/tracking-image/src/image-tracker.ts).
// base './': the built page works from any folder, e.g. GitHub Pages' https://<user>.github.io/<repo>/.
// camtest.html, archeck.html: test pages for phone sessions (src/camtest.ts, src/archeck.ts).
export default defineConfig({
  plugins: [basicSsl(), liveView()], base: './', publicDir: '../../packages/tracking-image/vendor',
  build: { target: 'es2022', rolldownOptions: { input: { main: fileURLToPath(new URL('index.html', import.meta.url)), camtest: fileURLToPath(new URL('camtest.html', import.meta.url)), archeck: fileURLToPath(new URL('archeck.html', import.meta.url)) } } },
});
