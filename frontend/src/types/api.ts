// รูปแบบข้อมูลของ Smart Todo API — ตรงกับ backend/API_DESIGN.md

export const PRIORITIES = ['high', 'medium', 'low'] as const
export type Priority = (typeof PRIORITIES)[number]

export interface Task {
  id: number
  title: string
  description: string | null
  isCompleted: boolean
  priority: Priority
  dueDate: string | null // "YYYY-MM-DD"
  categoryId: number | null
  createdAt: string // ISO 8601 UTC
  updatedAt: string // ISO 8601 UTC
}

export interface Category {
  id: number
  name: string
  color: string | null // "#RRGGBB"
  createdAt: string
  updatedAt: string
}

/** Body ของ POST /api/tasks — ห้ามส่ง isCompleted / id */
export interface CreateTaskBody {
  title: string
  description: string | null
  priority: Priority
  dueDate: string | null
  categoryId: number | null
}

/** Body ของ PUT /api/tasks/:id — full replace ต้องส่งครบทุกฟิลด์ */
export interface UpdateTaskBody extends CreateTaskBody {
  isCompleted: boolean
}

/** Body ของ POST / PUT /api/categories */
export interface CategoryBody {
  name: string
  color: string | null
}

/** Query ของ GET /api/tasks (ทุกตัว optional) */
export interface TaskFilter {
  isCompleted?: boolean
  search?: string
  priority?: Priority
  categoryId?: number
}

export interface FieldError {
  field: string
  message: string
}

export interface ApiSuccess<T> {
  success: true
  data: T
  meta?: { total: number }
}

export interface ApiFailure {
  success: false
  error: { code: string; message: string; details?: FieldError[] }
}
