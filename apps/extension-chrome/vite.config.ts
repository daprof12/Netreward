import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'path';

const envDir = resolve(__dirname, '../..'); // the same .env file as the web app

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, envDir, 'VITE_SUPABASE_');
  const key = env.VITE_SUPABASE_PUBLISHABLE_KEY || env.VITE_SUPABASE_ANON_KEY;
  if (!env.VITE_SUPABASE_URL || !key) throw new Error('Fill in VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in the .env file of the project first.');
  if (key.startsWith('sb_secret_')) throw new Error('VITE_SUPABASE_PUBLISHABLE_KEY holds a SECRET key. Use the one that starts with sb_publishable_.');

  return {
  envDir,
  plugins: [react({ jsxImportSource: '@/i18n' })], // every drawn text passes the translations, see src/lib/i18n.ts
  build: {
    outDir: 'dist',
    rollupOptions: {
      input: {
        popup: resolve(__dirname, 'index.html'),
        inject: resolve(__dirname, 'src/content/inject.ts'),
        'service-worker': resolve(__dirname, 'src/service-worker.js'),
      },
      output: {
        entryFileNames: '[name].js',
        chunkFileNames: 'chunks/[name]-[hash].js',
        assetFileNames: 'assets/[name]-[hash].[ext]',
      },
    },
    // Chrome extensions need inline scripts disabled for CSP compliance
    cssCodeSplit: false,
  },
  resolve: {
    alias: {
      '@': resolve(__dirname, './src'),
    },
  },
  };
});
