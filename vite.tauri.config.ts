import { resolve } from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  root: resolve('src/renderer'),
  base: './',
  define: {
    __LEGACY_BUILD__: 'false'
  },
  resolve: {
    alias: {
      '@renderer': resolve('src/renderer/src')
    }
  },
  build: {
    outDir: resolve('dist-tauri-web'),
    emptyOutDir: true,
    target: 'es2022',
    rollupOptions: {
      input: resolve('src/renderer/index.html')
    }
  },
  plugins: [react(), tailwindcss()]
})
