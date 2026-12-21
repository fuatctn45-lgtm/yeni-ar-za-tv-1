import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { fileURLToPath } from 'url';
import { defineConfig } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function stableAssetCacheBustPlugin() {
  const buildVersion = Date.now().toString(36);
  return {
    name: 'stable-asset-cache-bust',
    apply: 'build' as const,
    transformIndexHtml(html: string) {
      return html
        .replace(
          /(src=["']\.\/assets\/app\.js)(["'])/g,
          `$1?v=${buildVersion}$2`
        )
        .replace(
          /(href=["']\.\/assets\/app\.css)(["'])/g,
          `$1?v=${buildVersion}$2`
        )
        .replace(/<link rel="stylesheet" crossorigin /g, '<link rel="stylesheet" ');
    },
  };
}

export default defineConfig(() => {
  return {
    base: './',
    plugins: [react(), tailwindcss(), stableAssetCacheBustPlugin()],
    build: {
      target: 'es2020',
      cssCodeSplit: false,
      rollupOptions: {
        output: {
          entryFileNames: 'assets/app.js',
          chunkFileNames: 'assets/chunk-[name].js',
          assetFileNames: (assetInfo) => {
            const names = Array.isArray(assetInfo.names) ? assetInfo.names : [];
            const firstName = names[0] || assetInfo.name || '';
            if (firstName.endsWith('.css')) {
              return 'assets/app.css';
            }
            return 'assets/[name][extname]';
          },
        },
      },
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
