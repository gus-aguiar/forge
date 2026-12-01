import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig({
  plugins: [react()],
  preview: { proxy: { '/api': 'http://localhost:8090', '/ws': { target: 'ws://localhost:8091', ws: true, rewrite: (p) => p.replace(/^\/ws/, '') } } },
  server: { proxy: { '/api': 'http://localhost:8090', '/ws': { target: 'ws://localhost:8091', ws: true, rewrite: (p) => p.replace(/^\/ws/, '') } } },
});
