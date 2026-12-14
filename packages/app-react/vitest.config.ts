import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // turbo runs several packages' tests in parallel: at most half the cores per package
    maxWorkers: '50%',
    include: ['tests/**/*.test.tsx'],
    environment: 'happy-dom',
    environmentOptions: { happyDOM: { url: 'https://app.example/' } },
  },
});
