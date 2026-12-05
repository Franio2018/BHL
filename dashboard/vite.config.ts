import { cpSync, existsSync, readFileSync } from 'node:fs';
import { join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

// Kafelki mapy offline są w app/public/map (jedna kopia w repo): w dev serwujemy je pod /map,
// przy budowaniu kopiujemy do dist/map.
const MAP_DIR = fileURLToPath(new URL('../app/public/map/', import.meta.url));
const offlineMap = (): Plugin => ({
  name: 'iskra-offline-map',
  configureServer(server) {
    server.middlewares.use('/map', (req, res, next) => {
      const file = normalize(join(MAP_DIR, decodeURIComponent((req.url ?? '').split('?')[0]!)));
      if (!file.startsWith(normalize(MAP_DIR)) || !existsSync(file)) return next();
      res.setHeader('Content-Type', file.endsWith('.json') ? 'application/json' : 'application/x-protobuf');
      res.end(readFileSync(file));
    });
  },
  closeBundle() {
    cpSync(MAP_DIR, 'dist/map', { recursive: true });
  },
});

// Dashboard sztabu. Build trafia do dashboard/dist, który węzeł serwuje pod `/` (server/src/main.ts),
// więc działa bez internetu w sieci demo. W dev łączy się z węzłem na :5080.
export default defineConfig({
  plugins: [react(), offlineMap()],
  base: './',
  build: { outDir: 'dist' },
  server: { host: true, port: 5174 },
});
