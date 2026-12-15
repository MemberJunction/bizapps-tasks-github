import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const CURRENT_DIR = dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      '@mj-biz-apps/tasks-github-entities': resolve(CURRENT_DIR, '../Entities/src/index.ts'),
    },
  },
  test: {
    environment: 'node',
    setupFiles: ['./src/__tests__/vitest.setup.ts'],
    include: ['src/**/__tests__/**/*.test.ts', 'src/**/*.spec.ts'],
  },
});
