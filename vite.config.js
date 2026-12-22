import { defineConfig } from 'vite';
// hmr is off so a running hunt is not reset while files change; shots/ holds test screenshots
export default defineConfig({ server: { hmr: false, watch: { ignored: ['**/shots/**', '**/dist/**'] } }, build: { target: 'es2022', chunkSizeWarningLimit: 1500 } });
