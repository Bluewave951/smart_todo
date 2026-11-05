import { vi } from 'vitest'
import type { Category, Task } from '../src/types/api'

export function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: 1,
    title: 'Write weekly report',
    description: 'Send to team lead',
    isCompleted: false,
    priority: 'high',
    dueDate: '2026-11-07',
    categoryId: 2,
    createdAt: '2026-11-03T08:30:00.000Z',
    updatedAt: '2026-11-03T08:30:00.000Z',
    ...overrides,
  }
}

export function makeCategory(overrides: Partial<Category> = {}): Category {
  return {
    id: 2,
    name: 'งาน',
    color: '#1E88E5',
    createdAt: '2026-11-04T09:37:46.472Z',
    updatedAt: '2026-11-04T09:37:46.472Z',
    ...overrides,
  }
}

export function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  })
}

/** แทน fetch ด้วย mock ที่ตอบตามลำดับ */
export function mockFetch(...responses: (Response | Error)[]) {
  const fn = vi.fn<typeof fetch>()
  for (const r of responses) {
    if (r instanceof Error) fn.mockRejectedValueOnce(r)
    else fn.mockResolvedValueOnce(r)
  }
  vi.stubGlobal('fetch', fn)
  return fn
}
