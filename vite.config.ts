import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
export default defineConfig({
  plugins: [react(), VitePWA({
    registerType: 'autoUpdate',
    manifest: { id: '/', scope: '/', name: 'GeneaBrasil AI', short_name: 'GeneaBrasil', description: 'Pesquisa de antepassados, leitura de documentos antigos e árvore da família.', lang: 'pt-BR', display: 'standalone', categories: ['education', 'lifestyle'],
      start_url: '/', background_color: '#2a1b10', theme_color: '#2a1b10',
      icons: [{ src: 'icone-192.png', sizes: '192x192', type: 'image/png' }, { src: 'icone-512.png', sizes: '512x512', type: 'image/png' }, { src: 'icone-recorte.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }, { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml' }] },
    workbox: { navigateFallback: '/index.html', navigateFallbackDenylist: [/^\/api\//], globPatterns: ['**/*.{js,css,html,svg,webp,woff2}'] }
  })]
});
