import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fontAssets } from './vite-plugins/fontAssets.ts';

export default defineConfig({
  plugins: [react(), tailwindcss(), fontAssets()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:3001',
        changeOrigin: true,
      },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    include: ['tests/**/*.test.{ts,tsx}', 'src/**/*.test.{ts,tsx}'],
    // Vitest blanks every stylesheet by default; let `?raw` imports through so the
    // token tests can read index.css as written.
    css: { include: [/\.css\?raw$/] },
  },
});
