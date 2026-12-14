import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // turbo runs several packages' tests in parallel: at most half the cores per package
    maxWorkers: '50%',
    globals: true,
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    testTimeout: 30000,
  },
});
