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
      } : undefined,
    },
  }
})
