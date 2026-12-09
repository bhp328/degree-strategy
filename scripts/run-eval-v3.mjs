import { createServer } from 'vite'

const server = await createServer({ server: { middlewareMode: true }, appType: 'custom' })
try {
  await server.ssrLoadModule('/scripts/eval-v3.mts')
} finally {
  await server.close()
}
