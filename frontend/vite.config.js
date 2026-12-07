import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { fileURLToPath } from 'url';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const wallpapers = JSON.parse(readFileSync(path.join(__dirname, 'src/data/wallpapers.json'), 'utf8'));
const wallpaperAssets = wallpapers.filter(item => item.url.startsWith('/')).map(item => item.url);

export default defineConfig({
  plugins: [react(), {
    name: 'miraverse-js-budgets',
    apply: 'build',
    generateBundle(_options, bundle) {
      for (const item of Object.values(bundle)) {
        if (item.type !== 'chunk') continue;
        const budgetKb = item.fileName.includes('/phaser-runtime-') ? 1800 : 1200;
        const sizeKb = Buffer.byteLength(item.code, 'utf8') / 1000;
        if (sizeKb > budgetKb) this.error(`${item.fileName}: ${sizeKb.toFixed(1)} kB exceeds its ${budgetKb} kB JavaScript budget.`);
      }
    },
  }, {
    name: 'miraverse-offline-shell',
    apply: 'build',
    enforce: 'post',
    generateBundle: {
      // Run after Vite removes JavaScript placeholders for CSS-only chunks.
      order: 'post',
      handler(_options, bundle) {
      const assets = Object.keys(bundle).filter(name => /\.(js|css|woff2?|ttf)$/.test(name)).map(name => `/${name}`);
      const workerSource = readFileSync(path.join(__dirname, 'offline-worker.js'), 'utf8');
      const wallpaperHash = createHash('sha256');
      for (const url of wallpaperAssets) wallpaperHash.update(url).update(readFileSync(path.join(__dirname, 'public', url.slice(1))));
      const revision = createHash('sha256').update(assets.join('\n')).update(workerSource).update(wallpaperHash.digest('hex')).update(readFileSync(path.join(__dirname, 'index.html'))).update(readFileSync(path.join(__dirname, 'public/manifest.json'))).digest('hex').slice(0, 16);
      const precache = ['/index.html', '/manifest.json', '/pwa-icon.svg', '/favicon.ico', '/images/Logo_Icon - 1.png', ...wallpaperAssets, ...assets];
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: `const CACHE_NAME = ${JSON.stringify(`miraverse-shell-${revision}`)};\nconst PRECACHE = ${JSON.stringify(precache)};\n${workerSource}` });
      },
    },
  }],
  publicDir: 'public',
  resolve: {
    alias: {
      '@/components': path.resolve(__dirname, './src/dgaos/components'),
      '@/lib': path.resolve(__dirname, './src/dgaos/lib'),
      '@/data': path.resolve(__dirname, './src/dgaos/data'),
      '@/hooks': path.resolve(__dirname, './src/dgaos/hooks'),
      '@/dgaos': path.resolve(__dirname, './src/dgaos'),
      '@': path.resolve(__dirname, './src'),
    },
  },
  build: {
    outDir: '../wwwroot',
    emptyOutDir: true,
    // Phaser ships as a prebundled runtime (~1.7 MB); application chunks retain
    // a tighter 1.2 MB budget in the size audit below.
    chunkSizeWarningLimit: 1800,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('/src/game-content/species/') && id.endsWith('.json')) return 'species-data';
          if (id.includes('/src/game-content/characters/people/') && id.endsWith('.json')) {
            return `character-${id.split('/people/')[1].split('/')[0]}`;
          }
          if (id.includes('node_modules')) {
            if (/node_modules\/(?:react|react-dom|scheduler)\//.test(id)) return 'react-runtime';
            if (id.includes('/phaser/')) return 'phaser-runtime';
            if (id.includes('/tone/') || id.includes('/standardized-audio-context/') || id.includes('/wavesurfer.js/')) {
              return 'audio-studio-runtime';
            }
            if (id.includes('/fabric/')) {
              return 'canvas-studio-runtime';
            }
            if (id.includes('/gsap/')) {
              return 'motion-studio-runtime';
            }
            if (id.includes('framer-motion')) {
              return 'framer-motion';
            }
            if (id.includes('lucide-react')) {
              return 'lucide-icons';
            }
            if (/node_modules\/(?:@tiptap|prosemirror-[^/]+)\//.test(id)) return 'editor-runtime';
            if (/node_modules\/(?:d3-[^/]+|internmap|victory-vendor)\//.test(id)) return 'd3-runtime';
            if (/node_modules\/(?:recharts|recharts-scale|react-smooth)\//.test(id)) return 'charts-runtime';
            return 'vendor-runtime';
          }
        },
      },
    },
  },
  server: {
    port: 3000,
    strictPort: true,
    open: false,
    // Test sources and generated HTML reports must not reload an active game session.
    watch: { ignored: ['**/e2e/**', '**/tests/**', '**/test-results/**', '**/playwright-report/**', '**/storybook-static/**'] },
    proxy: {
      '/api': {
        target: 'http://localhost:5000',
        changeOrigin: true,
        secure: false,
      },
      '/hubs': {
        target: 'http://localhost:5005',
        changeOrigin: true,
        secure: false,
        ws: true,
      },
    },
  },
});
