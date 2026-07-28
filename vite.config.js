import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // Served from https://clxventures.github.io/chiron-desktop/
  base: '/chiron-desktop/',
  server: {
    port: 5173,
  },
});
