import { useState } from 'react'
import type { FormEvent } from 'react'
import { Check, Pencil, Plus, Trash2, X } from 'lucide-react'
import { ApiError } from '../api/client'
import type { Category, CategoryBody } from '../types/api'

export const NAME_MAX = 100
const DEFAULT_COLOR = '#3B6EF5'

interface CategoryManagerProps {
  categories: Category[]
  loading: boolean
  error: Error | null
  onCreate: (body: CategoryBody) => Promise<unknown>
  onUpdate: (id: number, body: CategoryBody) => Promise<unknown>
  onDelete: (category: Category) => void
}

/** แปลง error จาก API เป็นข้อความไทยสำหรับฟอร์มหมวด */
function categoryErrorMessage(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.code === 'CATEGORY_NAME_TAKEN') return 'ชื่อหมวดนี้มีอยู่แล้ว'
    if (err.code === 'CATEGORY_NOT_FOUND') return 'ไม่พบหมวดนี้ (อาจถูกลบไปแล้ว)'
    if (err.details.length > 0) return err.details.map((d) => d.message).join(', ')
    return err.message
  }
  return err instanceof Error ? err.message : 'เกิดข้อผิดพลาด'
}

function validateName(name: string): string | null {
  const n = name.trim()
  if (!n) return 'กรุณากรอกชื่อหมวด'
  if (n.length > NAME_MAX) return `ชื่อหมวดต้องไม่เกิน ${NAME_MAX} ตัวอักษร`
  return null
}

interface CategoryEditorProps {
  initialName?: string
  initialColor?: string | null
  submitLabel: string
  onSubmit: (body: CategoryBody) => Promise<unknown>
  onCancel?: () => void
  resetOnSuccess?: boolean
}

function CategoryEditor({ initialName = '', initialColor, submitLabel, onSubmit, onCancel, resetOnSuccess }: CategoryEditorProps) {
  const [name, setName] = useState(initialName)
  const [color, setColor] = useState(initialColor ?? DEFAULT_COLOR)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const nameError = validateName(name)
    setError(nameError)
    if (nameError) return
    setSubmitting(true)
    try {
      await onSubmit({ name: name.trim(), color: color.toUpperCase() })
      if (resetOnSuccess) {
        setName('')
        setColor(DEFAULT_COLOR)
      }
    } catch (err) {
      setError(categoryErrorMessage(err))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form className="category-editor" onSubmit={handleSubmit} onKeyDown={(e) => e.key === 'Escape' && onCancel?.()} noValidate>
      <div className="form-row">
        <input
          type="color"
          value={color}
          onChange={(e) => setColor(e.target.value)}
          aria-label="สีของหมวด"
          className="color-input"
        />
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="ชื่อหมวด"
          aria-label="ชื่อหมวด"
          maxLength={NAME_MAX}
          aria-invalid={Boolean(error)}
          autoFocus={Boolean(onCancel)}
        />
        <button type="submit" className="icon-btn primary" disabled={submitting} aria-label={submitLabel} title={submitLabel}>
          {onCancel ? <Check size={18} /> : <Plus size={18} />}
        </button>
        {onCancel && (
          <button type="button" className="icon-btn" onClick={onCancel} aria-label="ยกเลิก" title="ยกเลิก">
            <X size={18} />
          </button>
        )}
      </div>
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
    </form>
  )
}

export function CategoryManager({ categories, loading, error, onCreate, onUpdate, onDelete }: CategoryManagerProps) {
  const [editingId, setEditingId] = useState<number | null>(null)

  return (
    <section className="panel category-manager" aria-labelledby="category-heading">
      <h2 id="category-heading">หมวดหมู่</h2>

      <CategoryEditor submitLabel="เพิ่มหมวด" onSubmit={onCreate} resetOnSuccess />

      {loading && categories.length === 0 && <p className="state">กำลังโหลด…</p>}
      {error && categories.length === 0 && <p className="state error">{error.message}</p>}
      {!loading && !error && categories.length === 0 && <p className="state">ยังไม่มีหมวด</p>}

      <ul className="category-list">
        {categories.map((c) =>
          editingId === c.id ? (
            <li key={c.id}>
              <CategoryEditor
                initialName={c.name}
                initialColor={c.color}
                submitLabel="บันทึกหมวด"
                onSubmit={async (body) => {
                  await onUpdate(c.id, body)
                  setEditingId(null)
                }}
                onCancel={() => setEditingId(null)}
              />
            </li>
          ) : (
            <li key={c.id} className="category-row">
              <span className="swatch" style={{ background: c.color ?? 'var(--muted)' }} aria-hidden="true" />
              <span className="category-name">{c.name}</span>
              <button type="button" className="icon-btn" onClick={() => setEditingId(c.id)} aria-label={`แก้ไขหมวด: ${c.name}`} title="แก้ไข">
                <Pencil size={16} />
              </button>
              <button type="button" className="icon-btn danger" onClick={() => onDelete(c)} aria-label={`ลบหมวด: ${c.name}`} title="ลบ">
                <Trash2 size={16} />
              </button>
            </li>
          ),
        )}
      </ul>
    </section>
  )
}
