import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
export default defineConfig({
  plugins: [react(), VitePWA({
    registerType: 'autoUpdate',
    manifest: { name: 'GeneaBrasil AI', short_name: 'GeneaBrasil', lang: 'pt-BR', display: 'standalone',
      start_url: '/', background_color: '#2a1b10', theme_color: '#2a1b10',
      icons: [{ src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }] },
    workbox: { navigateFallback: '/index.html', globPatterns: ['**/*.{js,css,html,svg,webp,woff2}'] }
  })]
});
