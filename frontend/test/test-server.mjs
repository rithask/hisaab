import { createServer } from 'vite'

// Use the app's JSX transform without listening on a port or starting the backend.
export const createTestServer = () => createServer({
  cacheDir: 'node_modules/.vite-test',
  server: { middlewareMode: true, ws: false, watch: null },
  optimizeDeps: { noDiscovery: true },
})
