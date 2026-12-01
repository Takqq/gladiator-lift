import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  base: '/gladiator-lift/',
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
  },
});
