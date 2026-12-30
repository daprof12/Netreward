import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import path from 'path';

import { cloudflare } from "@cloudflare/vite-plugin";
import { VitePWA } from 'vite-plugin-pwa';

// https://vite.dev/config/
export default defineConfig({
  // The website has nested addresses, so files are asked for from the root. The desktop app opens files directly: npm run build:desktop.
  base: '/',
  plugins: [
    {
      // Everything in a VITE_ setting ends up in the browser.
      name: 'no-secret-key',
      configResolved({ env }) {
        if (Object.values(env).some((v) => String(v).startsWith('sb_secret_'))) throw new Error('A VITE_ setting holds a SECRET Supabase key. Use the one that starts with sb_publishable_.');
      },
    },
    {
      // The wallet library's styles ask Google for a font. Our Content-Security-Policy blocks that, and the browser then reports
      // every page that uses these styles as failed. Its text uses the font of the app instead.
      name: 'no-outside-fonts',
      enforce: 'pre',
      transform(code, id) {
        if (/wallet-adapter-react-ui[\\/]styles\.css/.test(id)) return { code: code.replace(/@import\s+url\([^)]*fonts\.googleapis\.com[^)]*\);?/g, ''), map: null };
      },
      generateBundle(_options, bundle) {
        for (const f of Object.values(bundle)) if (f.type === 'asset' && f.fileName.endsWith('.css') && /@import\s*(url\()?['"]?https?:/.test(String(f.source))) throw new Error(f.fileName + ' loads styles from another website. The Content-Security-Policy blocks that and the page would not open.');
      },
    },
    react({ jsxImportSource: '@/i18n' }), // every drawn text passes the translations, see src/lib/i18n.ts
    tailwindcss(), 
    cloudflare(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icons/favicon-32.png', 'icons/apple-touch-icon.png'],
      manifest: {
        name: 'NetReward',
        short_name: 'NetReward',
        description: 'Earn NRT for the apps, games and internet you already use.',
        start_url: '/',
        display: 'standalone',
        theme_color: '#0D1117',
        background_color: '#0D1117',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ]
      },
      workbox: {
        // Only the first load is saved ahead of time. Other pages are saved when they are opened.
        globPatterns: ['index.html', 'assets/{index,vendor-react,vendor-supabase,vendor-motion}-*.{js,css}'],
        navigateFallbackDenylist: [/^\/api\//, /^\/(waitlist|blog)(\/|$)/, /\.\w+$/],
        cleanupOutdatedCaches: true,
        runtimeCaching: [{
          urlPattern: ({ url, sameOrigin }) => sameOrigin && url.pathname.startsWith('/assets/'),
          handler: 'CacheFirst', // the name changes when the content does
          options: { cacheName: 'pages', expiration: { maxEntries: 150, maxAgeSeconds: 30 * 24 * 3600 } }
        }]
      }
    })
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
      buffer: 'buffer',
      events: 'events',
      stream: 'stream-browserify',
      process: 'process/browser',
    },
  },
  define: {
    // The time of this build. A solved error opens again only when a newer build still has it.
    __BUILD__: Math.floor(Date.now() / 1000),
    'process.env': {},
    global: 'globalThis',
  },
  optimizeDeps: {
    include: [
      'buffer',
      'events',
      'process',
      '@solana/web3.js',
      '@solana/spl-token',
      '@solana/wallet-adapter-base',
      '@solana/wallet-adapter-react',
      '@solana/wallet-adapter-phantom',
      '@solana/wallet-adapter-solflare',
    ],
  },
  build: {
    target: 'esnext',
    commonjsOptions: {
      transformMixedEsModules: true,
    },
    chunkSizeWarningLimit: 1600,
    rollupOptions: {
      output: {
        codeSplitting: {
          groups: [
            // The helper that loads pages is needed everywhere. Without a file of its own it ends up in the wallet file, and every page would load the wallet.
            { name: 'page-loader', priority: 30, test: /vite[\\/]preload-helper/ },
            // The higher number goes first. The wallet library needs its polyfills before it starts, so they are a file of their own.
            { name: 'wallet-polyfills', priority: 20, test: /node_modules[\\/](buffer|base64-js|ieee754)[\\/]|src[\\/]lib[\\/]walletPolyfills/ },
            // Charts and the text editor share these with the wallet library. Inside the wallet file they would make every page with
            // a chart load the whole wallet.
            { name: 'vendor-shared', priority: 20, test: /node_modules[\\/](eventemitter3|use-sync-external-store|clsx)[\\/]/ },
            {
              name(id: string) {
                if (id.includes('node_modules/react-dom') || id.includes('node_modules/react/') || id.includes('node_modules/react-router')) {
                  return 'vendor-react';
                }
                if (id.includes('node_modules/framer-motion') || id.includes('node_modules/recharts') || id.includes('node_modules/lucide-react')) {
                  // Charts and icons are split by page. Giving them a name here would pull them into the first load.
                  return id.includes('framer-motion') ? 'vendor-motion' : null;
                }
                if (id.includes('node_modules/@supabase')) {
                  return 'vendor-supabase';
                }
                // Payment codes are shown without the blockchain libraries, which use the same package.
                if (/node_modules\/(qrcode|dijkstrajs)\//.test(id.replace(/\\/g, '/'))) return 'qr';
                if (id.includes('node_modules/@solana') || id.includes('node_modules/@reown') || id.includes('node_modules/@walletconnect') || id.includes('node_modules/viem')) {
                  return 'vendor-web3';
                }
                return null;
              },
            },
          ],
        },
      },
    },
  },
});