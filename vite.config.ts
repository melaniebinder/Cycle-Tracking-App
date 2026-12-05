import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // The Express server (server/index.ts) handles the Garmin OAuth flow and data proxying.
    proxy: { '/api': 'http://localhost:3001' },
  },
});
