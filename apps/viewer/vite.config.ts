import basicSsl from '@vitejs/plugin-basic-ssl';
import { defineConfig } from 'vite';

// The customer page. Same setup as apps/playground: HTTPS for phones on the Wi-Fi, relative paths (GitHub
// Pages sub-folder), tracking engine files served untouched from packages/tracking-image/vendor.
export default defineConfig({ plugins: [basicSsl()], base: './', build: { target: 'es2022' }, publicDir: '../../packages/tracking-image/vendor' });
