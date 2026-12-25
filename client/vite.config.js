import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  build: {
    outDir: '../dist',
    emptyOutDir: true,
  },
  server: {
    port: 5174,
    strictPort: true,
    // 127.0.0.1, not localhost: the API listens on IPv4 only.
    proxy: {
      '/api': 'http://127.0.0.1:3002',
    },
  },
})
