import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Dashboard sztabu. Build trafia do dashboard/dist, który węzeł serwuje pod `/` (server/src/main.ts),
// więc działa bez internetu w sieci demo. W dev łączy się z węzłem na :5080.
export default defineConfig({
  plugins: [react()],
  base: './',
  build: { outDir: 'dist' },
  server: { host: true, port: 5174 },
});
