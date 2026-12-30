import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      // 'prompt': la versión nueva espera a que el usuario toque "Actualizar"
      // (así nunca se recarga sola en medio de una venta). Ver ActualizacionDisponible.
      registerType: 'prompt',
      manifest: {
        name: 'Punto Venta',
        short_name: 'Pto-Vta',
        description: 'Punto de Venta',
        theme_color: '#057a0a',
        background_color: '#02550d',
        display: 'standalone',
        start_url: '/',
        scope: '/',
        icons: [
          {
            src: '/pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png'
          },
          {
            src: '/pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png'
          }
        ]
      }
    })
  ]
})