import type { CreateTaskBody, Task, TaskFilter, UpdateTaskBody } from '../types/api'
import { request, requestData } from './client'

/** สร้าง query string เฉพาะค่าที่กำหนด เช่น { isCompleted: false } -> "?isCompleted=false" */
export function toTaskQuery(filter: TaskFilter = {}): string {
  const params = new URLSearchParams()
  if (filter.isCompleted !== undefined) params.set('isCompleted', String(filter.isCompleted))
  const search = filter.search?.trim()
  if (search) params.set('search', search.slice(0, 100)) // API รับไม่เกิน 100 ตัวอักษร
  if (filter.priority) params.set('priority', filter.priority)
  if (filter.categoryId !== undefined) params.set('categoryId', String(filter.categoryId))
  const qs = params.toString()
  return qs ? `?${qs}` : ''
}

export const tasksApi = {
  list: (filter?: TaskFilter, signal?: AbortSignal) =>
    requestData<Task[]>(`/api/tasks${toTaskQuery(filter)}`, { signal }),
  get: (id: number) => requestData<Task>(`/api/tasks/${id}`),
  create: (body: CreateTaskBody) => requestData<Task>('/api/tasks', { method: 'POST', body }),
  update: (id: number, body: UpdateTaskBody) => requestData<Task>(`/api/tasks/${id}`, { method: 'PUT', body }),
  remove: async (id: number): Promise<void> => {
    await request<never>(`/api/tasks/${id}`, { method: 'DELETE' })
  },
}
