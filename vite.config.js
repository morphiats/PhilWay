import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import fleet from './api/fleet.js';
import mapTile from './api/map-tile.js';

const liveEndpoint = {
  name: 'philway-live-endpoint',
  configureServer(server) { server.middlewares.use('/api/fleet', fleet); server.middlewares.use('/api/map-tile',mapTile); },
  configurePreviewServer(server) { server.middlewares.use('/api/fleet', fleet); server.middlewares.use('/api/map-tile',mapTile); },
};
export default defineConfig({ plugins: [react(), liveEndpoint] });
