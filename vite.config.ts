import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // wrangler dev (worker/) serves /api/*
    proxy: { '/api': { target: 'http://127.0.0.1:8787', changeOrigin: true } },
  },
  test: { include: ['src/**/*.test.ts', 'worker/**/*.test.ts'] },
})
