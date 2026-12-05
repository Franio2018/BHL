import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['core/test/**/*.test.ts', 'server/test/**/*.test.ts', 'seed/**/*.test.ts', 'tools/**/*.test.ts', 'app/test/**/*.test.ts', 'dashboard/test/**/*.test.ts'],
    environment: 'node',
    // atrapa IndexedDB dla torby w Dexie (app/src/mesh/), musi być przed Dexie
    setupFiles: ['app/test/setup.ts'],
  },
});
