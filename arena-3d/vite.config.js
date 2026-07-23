import { defineConfig } from 'vite';

export default defineConfig({
  // Relative base so /cards and /audio resolve after deploy (subdir or root).
  base: './',
  root: '.',
  publicDir: 'public',
  server: {
    port: 5173,
    open: true,
  },
});
