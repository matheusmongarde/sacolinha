import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: { port: 5280, proxy: { '/api': 'http://127.0.0.1:4280', '/fotos': 'http://127.0.0.1:4280' } },
});
