import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  base: './',
  build: {
    // Galaxy A3 (Android 7.0): WebView najwyżej Chrome 119; zostawiamy zapas.
    target: ['es2020', 'chrome87'],
    outDir: 'dist',
    emptyOutDir: true,
  },
  server: {
    host: true,
    fs: { allow: ['..'] },
  },
});
