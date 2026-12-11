import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    proxy: {
      '/ws': {
        target: 'ws://localhost:1234',
        ws: true,
      },
      '/api/health': {
        target: 'http://localhost:1234',
      },
    },
  },
});
