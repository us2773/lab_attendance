import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

export default defineConfig(({ mode }) => {
  const target = loadEnv(mode, process.cwd(), '').API_BASE_URL

  return {
    plugins: [react()],
    server: {
      proxy: target ? {
        '^/api/health$': {
          target,
          rewrite: () => '/health',
        },
        '^/api/v2/(users|analyses)(/|\\?|$)': {
          target,
          rewrite: (path) => path.replace(/^\/api/, ''),
        },
        '^/api/v3/': {
          target,
          rewrite: (path) => path.replace(/^\/api/, ''),
        },
      } : undefined,
    },
  }
})
