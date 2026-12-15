import { defineConfig } from 'vite';

// One self-contained script for page.addInitScript (playwright.config.ts builds it).
export default defineConfig({
  build: {
    outDir: '../../../test-results/xr-emulator', emptyOutDir: true, target: 'es2022', copyPublicDir: false,
    lib: { entry: 'xr-emulator.ts', formats: ['iife'], name: 'xrEmulator', fileName: () => 'xr-emulator.js' },
    rolldownOptions: { output: { inlineDynamicImports: true } },
  },
});
