import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  build: {
    outDir: '../dist',
    emptyOutDir: true,
    // Flags stay separate files; inlined, they add about 360 kB to the CSS.
    assetsInlineLimit: filePath => (filePath.includes('flag-icons') ? false : undefined),
  },
  server: {
    port: 5174,
    strictPort: true,
    fs: { allow: ['.', '../shared'] },
    // 127.0.0.1, not localhost: the API listens on IPv4 only.
    proxy: {
      '/api': 'http://127.0.0.1:3002',
    },
  },
})
