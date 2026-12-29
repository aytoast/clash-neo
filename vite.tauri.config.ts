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
      input: resolve('src/renderer/index.html'),
      output: {
        onlyExplicitManualChunks: true,
        manualChunks(id) {
          const pkg = id.split('/node_modules/').pop()
          if (!pkg || pkg === id) return
          if (/^(react|react-dom|scheduler)\//.test(pkg)) return 'react-runtime'
          if (/^(framer-motion|motion|motion-dom|motion-utils)\//.test(pkg)) return 'motion'
          if (/^(@heroui\/theme|tailwind-merge|tailwind-variants)\//.test(pkg)) return 'theme'
          if (/^(react-router|react-router-dom|swr|i18next|react-i18next)\//.test(pkg))
            return 'navigation'
        }
      }
    }
  },
  plugins: [react(), tailwindcss()]
})
