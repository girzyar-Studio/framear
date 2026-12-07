import basicSsl from '@vitejs/plugin-basic-ssl';
import { defineConfig } from 'vite';

// HTTPS (self-signed) so phones on the same Wi-Fi may use the camera.
// publicDir: the tracking engine's files, served untouched (packages/tracking-image/src/image-tracker.ts).
// base './': the built page works from any folder, e.g. GitHub Pages' https://<user>.github.io/<repo>/.
export default defineConfig({ plugins: [basicSsl()], base: './', build: { target: 'es2022' }, publicDir: '../../packages/tracking-image/vendor' });
