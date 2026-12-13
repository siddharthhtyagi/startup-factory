import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts', 'lib/**/*.test.ts', 'workers/**/*.test.ts'],
    exclude: ['node_modules/**', '.worktrees/**', 'worktrees/**', 'demo-product/**'],
  },
});
