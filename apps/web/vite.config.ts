import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { viteStaticCopy } from 'vite-plugin-static-copy';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const modelEnabled = env.VITE_MODEL_ENABLED ?? 'false';

  return {
    resolve: {
      alias: {
        '@': path.resolve(__dirname, 'src'),
      },
    },
    define: {
      'import.meta.env.VITE_MODEL_ENABLED': JSON.stringify(modelEnabled),
    },
    server: {
      port: 5173,
      strictPort: false,
      proxy: {
        '/api': {
          target: 'http://localhost:8000',
          changeOrigin: true,
          secure: false,
        },
      },
    },
    preview: {
      port: 4173,
    },
    build: {
      outDir: 'dist',
      sourcemap: true,
      target: 'es2022',
    },
    plugins: [
      react(),
      viteStaticCopy({
        targets: [
          {
            src: path.resolve(__dirname, '../../data') + '/*',
            dest: 'data',
          },
        ],
      }),
      VitePWA({
        registerType: 'autoUpdate',
        injectRegister: 'auto',
        includeAssets: ['favicon.svg', 'icons/*.png', 'manifest.webmanifest'],
        manifest: {
          name: '72Saat',
          short_name: '72Saat',
          description:
            'Offline bilingual Istanbul earthquake first-72-hours copilot (Phase 1).',
          theme_color: '#0f172a',
          background_color: '#0f172a',
          display: 'standalone',
          start_url: '/',
          lang: 'tr',
          icons: [
            { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
            { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
            {
              src: 'icons/icon-512-maskable.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          globPatterns: [
            '**/*.{js,css,html,svg,png,webmanifest,woff2}',
            'data/**/*.{json,yaml,yml}',
          ],
          navigateFallback: '/index.html',
          runtimeCaching: [
            {
              urlPattern: /\/data\/.+/,
              handler: 'CacheFirst',
              options: {
                cacheName: '72saat-data',
                expiration: { maxEntries: 200, maxAgeSeconds: 60 * 60 * 24 * 30 },
              },
            },
          ],
        },
      }),
    ],
  };
});
