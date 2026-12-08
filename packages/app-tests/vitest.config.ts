import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    // Каждый файл собирает приложения (esbuild + tsc) и снимает экраны в headless Chrome:
    // до ~2 ГБ на файл. Без лимита vitest запускает форк на ядро и съедает всю память машины.
    pool: 'forks',
    maxWorkers: 2,
    poolOptions: { forks: { execArgv: ['--max-old-space-size=2048'] } },
    testTimeout: 120_000,
    hookTimeout: 120_000,
    // Несколько файлов снимают примеры одновременно: экрану нужно больше времени, чтобы успокоиться
    env: { PACHCA_PREVIEW_SETTLE_MS: '15000' },
  },
});
