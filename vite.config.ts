import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { resolve } from 'node:path'
import { defineConfig } from 'vite'
import { pwaServiceWorker } from './pwa-sw-plugin.js'

export default defineConfig({
  base: '/',
  plugins: [
    react(),
    tailwindcss(),
    pwaServiceWorker({
      cachePrefix: 'swr-financas',
      extraFiles: ['/app/', '/manifest.json', '/favicon.svg', '/icon-192.png', '/icon-512.png', '/apple-touch-icon.png'],
    }),
  ],
  build: {
    rollupOptions: {
      // Página pública de instalação: financas.swrdev.com.br/app/
      input: {
        main: resolve(__dirname, 'index.html'),
        app: resolve(__dirname, 'app/index.html'),
      },
    },
  },
})
