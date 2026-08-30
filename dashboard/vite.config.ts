import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

/**
 * Dev and `vite preview` both strip the `/api` prefix and forward to the
 * backend. Production builds should set VITE_API_BASE to the public API URL
 * instead of relying on this proxy.
 */
const apiTarget = process.env.VITE_API_TARGET || 'http://127.0.0.1:4000';

const apiProxy = {
  '/api': {
    target: apiTarget,
    changeOrigin: true,
    rewrite: (path: string) => path.replace(/^\/api/, '')
  }
};

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: [
        'icons/icon192.png',
        'icons/icon512.png',
        'icons/apple-touch-icon.png',
        'sql-wasm.wasm'
      ],
      manifest: {
        name: 'ArtKingBit Dashboard',
        short_name: 'ArtKingBit',
        description: 'AI jobs dashboard, offline manual records, and extension companion',
        theme_color: '#7c3aed',
        background_color: '#f6f8fb',
        display: 'standalone',
        start_url: '/',
        scope: '/',
        icons: [
          { src: 'icons/icon192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ]
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,webmanifest,wasm}'],
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//],
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname.startsWith('/api'),
            handler: 'NetworkOnly'
          }
        ],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024
      },
      devOptions: {
        enabled: true,
        type: 'module'
      }
    })
  ],
  // siwe → apg-js reads Node's buffer.isBuffer; Vite otherwise stubs `buffer` as {}.
  define: {
    global: 'globalThis'
  },
  resolve: {
    alias: {
      buffer: 'buffer'
    }
  },
  optimizeDeps: {
    include: ['buffer'],
    exclude: ['sql.js']
  },
  server: {
    port: 5173,
    proxy: apiProxy
  },
  preview: {
    port: 4173,
    proxy: apiProxy
  }
});
