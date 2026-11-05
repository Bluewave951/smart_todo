import type { Priority, TaskFilter } from '../types/api'

export type StatusFilter = 'all' | 'active' | 'completed'

/** state ของแถบกรอง (ค่าจาก input เป็น string ทั้งหมด) */
export interface FilterState {
  status: StatusFilter
  search: string
  priority: Priority | ''
  categoryId: string // '' = ทุกหมวด
}

export const EMPTY_FILTER: FilterState = { status: 'all', search: '', priority: '', categoryId: '' }

export const STATUS_LABEL: Record<StatusFilter, string> = {
  all: 'ทั้งหมด',
  active: 'ยังไม่เสร็จ',
  completed: 'เสร็จแล้ว',
}

/** แปลง state ของแถบกรอง -> query ของ GET /api/tasks (ใส่เฉพาะค่าที่เลือก) */
export function toApiFilter(f: FilterState): TaskFilter {
  return {
    ...(f.status !== 'all' ? { isCompleted: f.status === 'completed' } : {}),
    ...(f.search.trim() ? { search: f.search.trim() } : {}),
    ...(f.priority ? { priority: f.priority } : {}),
    ...(f.categoryId ? { categoryId: Number(f.categoryId) } : {}),
  }
}
