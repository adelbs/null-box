import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import { fileURLToPath } from 'node:url'
import { CSP } from './csp.ts'
import { getVersion } from '../../scripts/version.mjs'
import app from '../../app.config.json' with { type: 'json' }

const VERSION = getVersion()
const BAR = '#f8f7f4' // fundo claro de src/platform/theme.css

// Nome do app no HTML e /version.json, lido sem cache pelo aviso de versão (src/platform/store/update.ts)
const appInfo: Plugin = {
  name: 'app-info',
  transformIndexHtml: html => html.replaceAll('%APP_NAME%', app.name),
  generateBundle() {
    this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ version: VERSION }) })
  },
}

// O proxy mantém tudo na mesma origem, como o CloudFront em produção
const proxy = { '/api': `http://127.0.0.1:${process.env.API_PORT ?? 3154}` }

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify(VERSION), __APP_NAME__: JSON.stringify(app.name) },
  plugins: [
    appInfo,
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      workbox: {
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//],
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        clientsClaim: true,
        skipWaiting: true,
      },
      manifest: {
        name: app.name,
        short_name: app.name,
        description: app.description,
        lang: 'pt-BR',
        theme_color: BAR,
        background_color: BAR,
        display: 'standalone',
        start_url: '/',
        icons: [
          { src: '/pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/pwa-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)), '@api': fileURLToPath(new URL('../api/src', import.meta.url)) } },
  server: { port: 5254, strictPort: true, host: true, proxy }, // host: abrir no celular pela rede de casa
  preview: { port: 4254, strictPort: true, proxy, headers: { 'Content-Security-Policy': CSP } },
})
