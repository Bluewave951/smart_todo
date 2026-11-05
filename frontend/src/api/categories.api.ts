import type { Category, CategoryBody } from '../types/api'
import { API_BASE_URL, request, requestData } from './client'

export const categoriesApi = {
  list: (signal?: AbortSignal) => requestData<Category[]>('/api/categories', { signal }),
  get: (id: number) => requestData<Category>(`/api/categories/${id}`),
  create: (body: CategoryBody) => requestData<Category>('/api/categories', { method: 'POST', body }),
  update: (id: number, body: CategoryBody) =>
    requestData<Category>(`/api/categories/${id}`, { method: 'PUT', body }),
  remove: async (id: number): Promise<void> => {
    await request<never>(`/api/categories/${id}`, { method: 'DELETE' })
  },
}

/** GET /health — ตรวจว่า backend ทำงานอยู่ (ไม่อยู่ใต้ /api และไม่ใช้ envelope) */
export async function checkHealth(): Promise<boolean> {
  try {
    const res = await fetch(`${API_BASE_URL}/health`)
    return res.ok
  } catch {
    return false
  }
}
