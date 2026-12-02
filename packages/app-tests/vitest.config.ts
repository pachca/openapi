import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    testTimeout: 120_000,
    hookTimeout: 120_000,
    // Несколько файлов снимают примеры одновременно: экрану нужно больше времени, чтобы успокоиться
    env: { PACHCA_PREVIEW_SETTLE_MS: '15000' },
  },
});
