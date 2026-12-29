import { defineConfig } from 'vite'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('.', import.meta.url))
const apiProxy = {
  '/api': {
    target: 'http://localhost:5000',
    changeOrigin: true
  }
}

export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        main: resolve(root, 'index.html'),
        ogxpay: resolve(root, 'ogxpay.html')
      }
    }
  },
  server: {
    port: 5173,
    allowedHosts: ['.trycloudflare.com', '.lhr.life'],
    proxy: apiProxy
  },
  preview: {
    port: 4173,
    allowedHosts: ['.lhr.life'],
    proxy: apiProxy
  }
})