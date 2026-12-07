import { defineConfig } from 'vitest/config';

// Unit tests live next to the code (ADR 0003). Browser behaviour is tested with Playwright in apps/.
export default defineConfig({ test: { include: ['packages/*/src/**/*.test.ts', 'apps/*/src/**/*.test.ts'] } });
