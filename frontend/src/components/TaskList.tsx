import { useMemo } from 'react'
import type { Category, CreateTaskBody, Task } from '../types/api'
import { TaskItem } from './TaskItem'

interface TaskListProps {
  tasks: Task[]
  categories: Category[]
  loading: boolean
  error: Error | null
  hasFilter: boolean
  onRetry: () => void
  onToggle: (task: Task) => void
  onSave: (task: Task, values: CreateTaskBody) => Promise<void>
  onDelete: (task: Task) => void
}

export function TaskList({ tasks, categories, loading, error, hasFilter, onRetry, onToggle, onSave, onDelete }: TaskListProps) {
  const categoryById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories])

  if (loading && tasks.length === 0) return <p className="state">กำลังโหลด…</p>

  if (error && tasks.length === 0) {
    return (
      <div className="state error" role="alert">
        <p>{error.message}</p>
        <button type="button" className="btn" onClick={onRetry}>
          ลองใหม่
        </button>
      </div>
    )
  }

  if (tasks.length === 0) {
    return <p className="state">{hasFilter ? 'ไม่พบงานที่ตรงกับตัวกรอง' : 'ยังไม่มีงาน — เพิ่มงานแรกได้เลย'}</p>
  }

  return (
    <ul className="task-list" aria-busy={loading}>
      {tasks.map((task) => (
        <TaskItem
          key={task.id}
          task={task}
          category={task.categoryId !== null ? (categoryById.get(task.categoryId) ?? null) : null}
          categories={categories}
          onToggle={onToggle}
          onSave={onSave}
          onDelete={onDelete}
        />
      ))}
    </ul>
  )
}
