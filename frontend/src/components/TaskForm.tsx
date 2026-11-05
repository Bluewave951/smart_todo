import { useState } from 'react'
import type { FormEvent, KeyboardEvent } from 'react'
import { ApiError } from '../api/client'
import { PRIORITIES } from '../types/api'
import type { Category, CreateTaskBody, Priority, Task } from '../types/api'
import { PRIORITY_LABEL, blankToNull } from '../utils/task'

export const TITLE_MAX = 200
export const DESCRIPTION_MAX = 1000

interface TaskFormProps {
  categories: Category[]
  /** มีค่า = โหมดแก้ไข (กรอกค่าเดิมไว้ให้) */
  initial?: Task
  submitLabel: string
  /** throw ApiError เมื่อ API ไม่ผ่าน -> ฟอร์มจะแสดง error ใต้ช่องที่ตรงกับ field */
  onSubmit: (values: CreateTaskBody) => Promise<void>
  onCancel?: () => void
}

type FieldErrors = Partial<Record<keyof CreateTaskBody | 'form', string>>

const FORM_FIELDS: (keyof CreateTaskBody)[] = ['title', 'description', 'priority', 'dueDate', 'categoryId']

function validate(title: string, description: string): FieldErrors {
  const errors: FieldErrors = {}
  const t = title.trim()
  if (!t) errors.title = 'กรุณากรอกชื่องาน'
  else if (t.length > TITLE_MAX) errors.title = `ชื่องานต้องไม่เกิน ${TITLE_MAX} ตัวอักษร`
  if (description.trim().length > DESCRIPTION_MAX) errors.description = `รายละเอียดต้องไม่เกิน ${DESCRIPTION_MAX} ตัวอักษร`
  return errors
}

export function TaskForm({ categories, initial, submitLabel, onSubmit, onCancel }: TaskFormProps) {
  const [title, setTitle] = useState(initial?.title ?? '')
  const [description, setDescription] = useState(initial?.description ?? '')
  const [priority, setPriority] = useState<Priority>(initial?.priority ?? 'medium')
  const [dueDate, setDueDate] = useState(initial?.dueDate ?? '')
  const [categoryId, setCategoryId] = useState(initial?.categoryId ? String(initial.categoryId) : '')
  const [errors, setErrors] = useState<FieldErrors>({})
  const [submitting, setSubmitting] = useState(false)
  const [expanded, setExpanded] = useState(Boolean(initial))

  const idPrefix = initial ? `task-${initial.id}` : 'new-task'

  function reset() {
    setTitle('')
    setDescription('')
    setPriority('medium')
    setDueDate('')
    setCategoryId('')
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const clientErrors = validate(title, description)
    setErrors(clientErrors)
    if (Object.keys(clientErrors).length > 0) return

    setSubmitting(true)
    try {
      await onSubmit({
        title: title.trim(),
        description: blankToNull(description),
        priority,
        dueDate: dueDate || null,
        categoryId: categoryId ? Number(categoryId) : null,
      })
      if (!initial) reset()
    } catch (err) {
      if (err instanceof ApiError && err.details.length > 0) {
        const fields = err.fieldErrors()
        const formFields = FORM_FIELDS.filter((f) => f in fields)
        if (formFields.length === 0) {
          setErrors({ form: err.details.map((d) => `${d.field}: ${d.message}`).join(', ') })
        } else {
          setErrors(fields as FieldErrors)
          // error อยู่ในช่องที่ถูกซ่อน -> เปิดตัวเลือกเพิ่มเติมให้เห็น
          if (formFields.some((f) => f !== 'title')) setExpanded(true)
        }
      } else {
        setErrors({ form: err instanceof Error ? err.message : 'เกิดข้อผิดพลาด' })
      }
    } finally {
      setSubmitting(false)
    }
  }

  function handleKeyDown(e: KeyboardEvent<HTMLFormElement>) {
    if (e.key === 'Escape' && onCancel) onCancel()
  }

  return (
    <form className="task-form" onSubmit={handleSubmit} onKeyDown={handleKeyDown} noValidate>
      <div className="form-row">
        <div className="field grow">
          <label htmlFor={`${idPrefix}-title`} className="sr-only">
            ชื่องาน
          </label>
          <input
            id={`${idPrefix}-title`}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="ชื่องาน เช่น เขียนรายงานประจำสัปดาห์"
            maxLength={TITLE_MAX}
            aria-invalid={Boolean(errors.title)}
            aria-describedby={errors.title ? `${idPrefix}-title-error` : undefined}
            autoFocus={Boolean(initial)}
          />
          {errors.title && (
            <p id={`${idPrefix}-title-error`} className="field-error" role="alert">
              {errors.title}
            </p>
          )}
        </div>
        {!initial && (
          <button type="button" className="btn ghost" onClick={() => setExpanded((v) => !v)} aria-expanded={expanded}>
            {expanded ? 'ซ่อนตัวเลือก' : 'ตัวเลือกเพิ่มเติม'}
          </button>
        )}
      </div>

      {expanded && (
        <>
          <div className="field">
            <label htmlFor={`${idPrefix}-description`}>รายละเอียด</label>
            <textarea
              id={`${idPrefix}-description`}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
              maxLength={DESCRIPTION_MAX}
              aria-invalid={Boolean(errors.description)}
            />
            {errors.description && (
              <p className="field-error" role="alert">
                {errors.description}
              </p>
            )}
          </div>

          <div className="form-row wrap">
            <div className="field">
              <label htmlFor={`${idPrefix}-priority`}>ความสำคัญ</label>
              <select
                id={`${idPrefix}-priority`}
                value={priority}
                onChange={(e) => setPriority(e.target.value as Priority)}
              >
                {PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {PRIORITY_LABEL[p]}
                  </option>
                ))}
              </select>
              {errors.priority && <p className="field-error">{errors.priority}</p>}
            </div>

            <div className="field">
              <label htmlFor={`${idPrefix}-due`}>วันครบกำหนด</label>
              <input id={`${idPrefix}-due`} type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
              {errors.dueDate && <p className="field-error">{errors.dueDate}</p>}
            </div>

            <div className="field">
              <label htmlFor={`${idPrefix}-category`}>หมวดหมู่</label>
              <select id={`${idPrefix}-category`} value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                <option value="">— ไม่มีหมวด —</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              {errors.categoryId && <p className="field-error">{errors.categoryId}</p>}
            </div>
          </div>
        </>
      )}

      {errors.form && (
        <p className="field-error" role="alert">
          {errors.form}
        </p>
      )}

      <div className="form-actions">
        {onCancel && (
          <button type="button" className="btn ghost" onClick={onCancel} disabled={submitting}>
            ยกเลิก
          </button>
        )}
        <button type="submit" className="btn primary" disabled={submitting}>
          {submitting ? 'กำลังบันทึก…' : submitLabel}
        </button>
      </div>
    </form>
  )
}
