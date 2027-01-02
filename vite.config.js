import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import fleet from './api/fleet.js';

const liveEndpoint = {
  name: 'philway-live-endpoint',
  configureServer(server) { server.middlewares.use('/api/fleet', fleet); },
  configurePreviewServer(server) { server.middlewares.use('/api/fleet', fleet); },
};
export default defineConfig({ plugins: [react(), liveEndpoint] });
