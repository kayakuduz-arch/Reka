import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    host: true,
  },
  worker: {
    format: 'es',
  },
  esbuild: {
    legalComments: 'none',
  },
  build: {
    target: 'es2020',
    sourcemap: false,
    cssMinify: true,
    emptyOutDir: true,
    modulePreload: {
      polyfill: false,
    },
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('@supabase/')) return 'vendor-supabase';
            if (id.includes('three')) return 'vendor-three';
            if (id.includes('lucide-react')) return 'vendor-icons';
            if (
              id.includes('react-router') ||
              id.includes('react-dom') ||
              id.includes('/react/')
            ) {
              return 'vendor-react';
            }
          }
          return undefined;
        },
      },
    },
  },
});
