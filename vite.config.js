import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: false, // If port is in use, try next available port
    host: true, // Make server accessible on network
    open: true, // Automatically open browser
  },
})
