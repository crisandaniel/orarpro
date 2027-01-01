import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  // Used only in a worker, so Vite would find it late and reload the page on the first Generate.
  optimizeDeps: { include: ['highs'] },
})
