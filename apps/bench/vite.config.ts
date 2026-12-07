import { defineConfig } from 'vite';

// The runner writes predictions next to the clips while the page is open: no file watching or reloads.
// publicDir: the tracking engine's files, served untouched (packages/tracking-image/src/image-tracker.ts).
export default defineConfig({ publicDir: '../../packages/tracking-image/vendor', server: { watch: null, hmr: false } });
