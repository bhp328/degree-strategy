import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // wrangler dev (worker/) serves /api/*; WORKER_PORT lets a second local worker run beside the default one
    proxy: { '/api': { target: `http://127.0.0.1:${process.env.WORKER_PORT ?? '8787'}`, changeOrigin: true } },
  },
  test: { include: ['src/**/*.test.ts', 'worker/**/*.test.ts'] },
})
