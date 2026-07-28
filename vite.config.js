import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // Relative base so the build works on both GitHub Pages (subpath) and Netlify (root)
  base: './',
  server: {
    port: 5173,
  },
});
