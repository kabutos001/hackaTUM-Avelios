import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // Reachable from a phone: listen on the LAN and accept tunnel hostnames
    // (the microphone needs HTTPS, so a phone comes in through a tunnel).
    host: true,
    allowedHosts: true,
    // The browser talks to one origin; /api (HTTP and WebSocket) is forwarded
    // to the backend. One tunnel to this server is then all a phone needs.
    proxy: {
      '/api': { target: process.env.VITE_PROXY_TARGET || 'http://localhost:3000', ws: true },
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          vendor: ['react', 'react-dom', 'react-router'],
        },
      },
    },
  },
});
