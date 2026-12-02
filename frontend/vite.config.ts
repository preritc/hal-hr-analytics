import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { viteSingleFile } from 'vite-plugin-singlefile'

// Normal build: React app served by the Python backend (frontend/dist).
// Demo build (VITE_STATIC=1): one self-contained HTML file, no backend needed (frontend/dist-demo).
const demo = !!process.env.VITE_STATIC

export default defineConfig({
  plugins: demo ? [react(), viteSingleFile()] : [react()],
  build: demo ? { outDir: 'dist-demo', chunkSizeWarningLimit: 5000 } : {},
  server: { proxy: { '/api': 'http://localhost:8000' } },
})
