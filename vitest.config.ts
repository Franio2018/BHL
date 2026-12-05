import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['core/test/**/*.test.ts', 'server/test/**/*.test.ts', 'seed/**/*.test.ts', 'tools/**/*.test.ts', 'app/test/**/*.test.ts'],
    environment: 'node',
    setupFiles: ['app/test/setup.ts'],
  },
});
