import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: './', // relative, so the build also works under github.io/forge/
  plugins: [react()],
  worker: { format: 'es' },
  build: { target: 'es2022', chunkSizeWarningLimit: 1500, rollupOptions: { input: ['index.html', 'game.html'] } },
  test: { include: ['tests/**/*.test.ts'], environment: 'node' },
});
