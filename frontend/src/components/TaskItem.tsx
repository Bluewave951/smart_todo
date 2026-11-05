import { memo, useState } from 'react'
import { CalendarDays, Pencil, Trash2 } from 'lucide-react'
import type { Category, CreateTaskBody, Task } from '../types/api'
import { PRIORITY_LABEL, formatDueDate, isOverdue } from '../utils/task'
import { TaskForm } from './TaskForm'

interface TaskItemProps {
  task: Task
  category: Category | null
  categories: Category[]
  onToggle: (task: Task) => void
  onSave: (task: Task, values: CreateTaskBody) => Promise<void>
  onDelete: (task: Task) => void
}

export const TaskItem = memo(function TaskItem({ task, category, categories, onToggle, onSave, onDelete }: TaskItemProps) {
  const [isEditing, setIsEditing] = useState(false)
  const overdue = isOverdue(task)

  if (isEditing) {
    return (
      <li className="task-item editing">
        <TaskForm
          categories={categories}
          initial={task}
          submitLabel="บันทึก"
          onSubmit={async (values) => {
            await onSave(task, values)
            setIsEditing(false)
          }}
          onCancel={() => setIsEditing(false)}
        />
      </li>
    )
  }

  const className = ['task-item', `priority-${task.priority}`, task.isCompleted && 'is-done', overdue && 'is-overdue']
    .filter(Boolean)
    .join(' ')

  return (
    <li className={className}>
      <input
        type="checkbox"
        className="task-check"
        checked={task.isCompleted}
        onChange={() => onToggle(task)}
        aria-label={`ทำเสร็จ: ${task.title}`}
      />

      <div className="task-body">
        <span className="task-title" onDoubleClick={() => setIsEditing(true)}>
          {task.title}
        </span>
        {task.description && <p className="task-description">{task.description}</p>}
        <div className="task-meta">
          <span className={`chip priority priority-${task.priority}`}>{PRIORITY_LABEL[task.priority]}</span>
          {task.dueDate && (
            <span className="task-due">
              <CalendarDays size={14} aria-hidden="true" /> {formatDueDate(task.dueDate)}
              {overdue && <strong> (เลยกำหนด)</strong>}
            </span>
          )}
          {category && (
            <span
              className="chip category"
              style={category.color ? { borderColor: category.color, color: category.color } : undefined}
            >
              {category.name}
            </span>
          )}
        </div>
      </div>

      <div className="task-actions">
        <button type="button" className="icon-btn" onClick={() => setIsEditing(true)} aria-label={`แก้ไข: ${task.title}`} title="แก้ไข">
          <Pencil size={18} />
        </button>
        <button type="button" className="icon-btn danger" onClick={() => onDelete(task)} aria-label={`ลบ: ${task.title}`} title="ลบ">
          <Trash2 size={18} />
        </button>
      </div>
    </li>
  )
})
