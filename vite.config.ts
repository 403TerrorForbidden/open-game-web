import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

const isElectron = process.env.VITE_ELECTRON === '1';

export default defineConfig({
  base: './',
  plugins: [
    react(),
    VitePWA({
      disable: isElectron,
      registerType: 'autoUpdate',
      includeAssets: [
        'icon.svg',
        'apple-touch-icon.png',
        'pwa-192x192.png',
        'pwa-512x512.png',
        'pwa-maskable-512x512.png',
      ],
      manifest: {
        id: './',
        name: 'Свидетели Колобка — Оперативная часть (1986)',
        short_name: 'Колобок 86',
        description:
          'Советский детектив о расследовании культа в совхозе «Заря-12» (1986). Допросы у дежурного окошка, ночная оперативная работа и Совет посёлка.',
        theme_color: '#161310',
        background_color: '#161310',
        display: 'standalone',
        orientation: 'landscape',
        start_url: './',
        scope: './',
        lang: 'ru',
        icons: [
          {
            src: './pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: './pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: './pwa-maskable-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,ttf,mp3,json}'],
        maximumFileSizeToCacheInBytes: 10 * 1024 * 1024,
      },
      devOptions: {
        enabled: !isElectron,
        type: 'module',
      },
    }),
  ],
  server: {
    host: '0.0.0.0',
    port: 3000,
    allowedHosts: true,
  },
  preview: {
    host: '0.0.0.0',
    port: 3000,
  },
});
