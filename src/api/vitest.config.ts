import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Business rules depend on the venue time zone (BR-36, D-13); tests pin it explicitly.
    env: { TZ: 'Asia/Ho_Chi_Minh' },
    projects: [
      {
        extends: true,
        test: { name: 'unit', include: ['tests/unit/**/*.test.ts'] },
      },
      {
        extends: true,
        test: {
          name: 'integration',
          include: ['tests/integration/**/*.test.ts'],
          // Integration tests share one real PostgreSQL database (ADR-001, D-16).
          fileParallelism: false,
          testTimeout: 30_000,
        },
      },
    ],
    coverage: {
      provider: 'v8',
      // NFR-13: at least 70 % statement coverage of the backend service layer.
      include: ['src/application/**/*.ts'],
      thresholds: { statements: 70 },
    },
  },
});
