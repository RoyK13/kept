import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath, URL } from 'node:url'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    // Writes dist/sw.js, which keeps a copy of the app's own files so it opens with no internet.
    // It does not cache anything from Supabase. Saved figures are handled in src/data/offlineCache.ts.
    VitePWA({
      manifest: false, // public/manifest.webmanifest is written by hand
      injectRegister: false, // registered in src/main.tsx
      registerType: 'autoUpdate',
      workbox: {
        globPatterns: ['**/*.{js,mjs,css,html,svg,png,woff2,webmanifest}'],
        // The PDF reader is large and only used to import statements, which needs a connection anyway.
        globIgnores: ['assets/pdf*'],
        navigateFallback: '/index.html',
        // Requests to the help chat's server always go to the network.
        navigateFallbackDenylist: [/^\/api\//],
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
      },
    }),
  ],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
  },
})
