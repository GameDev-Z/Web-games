import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './',
  server: {
    port: 5173,
    strictPort: true,
    // Автопредпросмотр/отслеживание файлов отключены: игра пересобирается вручную,
    // а watcher не расходует inotify-наблюдатели и не вызывает ENOSPC.
    watch: null,
  },
  preview: {
    port: 4173,
    strictPort: true,
  },
  build: {
    target: 'es2022',
    sourcemap: false,
  },
  test: {
    include: ['tests/unit/**/*.test.ts'],
    environment: 'node',
  },
});
