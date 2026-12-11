import { defineConfig } from 'vite';

// base './' makes the built files work from any folder or host.
export default defineConfig({
  base: './',
  build: { chunkSizeWarningLimit: 2000 },
});
