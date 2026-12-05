import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // GitHub Pages serves the site from /<repository>/, set by the deploy workflow.
  base: process.env.BASE_PATH ?? '/',
  server: {
    port: 5173,
    // The Express server (server/index.ts) reads Garmin data with the Personal API key.
    proxy: { '/api': 'http://localhost:3001' },
  },
});
