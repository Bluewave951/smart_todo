/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

// Backend (API_todolist/backend) ไม่มี CORS จึงให้ Vite dev server เป็น proxy ไปหา API แทน
// เบราว์เซอร์เรียก /api/... ที่ origin เดียวกับหน้าเว็บ -> Vite ส่งต่อไปที่ API_PROXY_TARGET
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const target = env.API_PROXY_TARGET || 'http://localhost:3000'

  return {
    plugins: [react()],
    server: {
      port: 5173,
      proxy: {
        '/api': { target, changeOrigin: true },
        '/health': { target, changeOrigin: true },
      },
    },
    test: {
      environment: 'jsdom',
      setupFiles: ['./tests/setup.ts'],
      coverage: {
        provider: 'v8',
        include: ['src/**/*.{ts,tsx}'],
        exclude: ['src/main.tsx', 'src/**/*.d.ts', 'src/types/**'],
        reporter: ['text', 'html'],
        // ต่ำกว่านี้ `npm run test:coverage` จะ fail -> กัน coverage ตกเวลาแก้โค้ด
        thresholds: { lines: 90, branches: 85, functions: 90, statements: 90 },
      },
    },
  }
})
