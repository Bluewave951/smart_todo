import type { Priority, Task, UpdateTaskBody } from '../types/api'

export const PRIORITY_LABEL: Record<Priority, string> = {
  high: 'สูง',
  medium: 'กลาง',
  low: 'ต่ำ',
}

/**
 * PUT เป็น full replace — ฟิลด์ที่ไม่ส่งจะถูกรีเซ็ต (priority -> medium, อื่น ๆ -> null)
 * จึงคัดลอกค่าเดิมทุกฟิลด์ แล้วทับด้วยค่าที่ต้องการเปลี่ยน
 */
export function buildUpdateBody(task: Task, changes: Partial<UpdateTaskBody> = {}): UpdateTaskBody {
  return {
    title: task.title,
    isCompleted: task.isCompleted,
    description: task.description,
    priority: task.priority,
    dueDate: task.dueDate,
    categoryId: task.categoryId,
    ...changes,
  }
}

/** วันนี้ตามเวลาเครื่องผู้ใช้ "YYYY-MM-DD" (ไม่ใช้ UTC เพื่อให้ตรงกับวันในไทย) */
export function todayLocal(now: Date = new Date()): string {
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/** เลยกำหนดแล้ว: มี dueDate, ยังไม่เสร็จ และ dueDate อยู่ก่อนวันนี้ */
export function isOverdue(task: Task, today: string = todayLocal()): boolean {
  return !task.isCompleted && task.dueDate !== null && task.dueDate < today
}

/** "2026-11-07" -> "7 พ.ย. 2569" (แยกตัวเลขเอง ไม่ parse เป็น UTC เพื่อไม่ให้วันเลื่อน) */
export function formatDueDate(dueDate: string): string {
  const [year, month, day] = dueDate.split('-').map(Number)
  return new Date(year ?? 0, (month ?? 1) - 1, day ?? 1).toLocaleDateString('th-TH', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

/** ช่องว่างล้วน -> null */
export function blankToNull(value: string): string | null {
  const trimmed = value.trim()
  return trimmed === '' ? null : trimmed
}
