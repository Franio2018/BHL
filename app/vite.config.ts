import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// UI telefonu. Build trafia do app/dist, skąd Capacitor (A2) kopiuje go do APK:
// wszystko z zasobów aplikacji, bez CDN i bez internetu (W-01.2).
export default defineConfig({
  plugins: [react()],
  base: './',
  build: { outDir: 'dist', target: 'es2019' },
  server: { host: true, port: 5173 },
});
