import { useCallback, useEffect, useMemo, useState } from 'react'
import './App.css'
import { checkHealth } from './api/categories.api'
import { ApiError } from './api/client'
import { CategoryManager } from './components/CategoryManager'
import { ConfirmDialog } from './components/ConfirmDialog'
import { TaskFilterBar } from './components/TaskFilterBar'
import { TaskForm } from './components/TaskForm'
import { TaskList } from './components/TaskList'
import { ToastStack } from './components/Toast'
import { useCategories } from './hooks/useCategories'
import { useDebouncedValue } from './hooks/useDebouncedValue'
import { useTasks } from './hooks/useTasks'
import { useToast } from './hooks/useToast'
import type { Category, CategoryBody, CreateTaskBody, Task } from './types/api'
import { EMPTY_FILTER, toApiFilter } from './utils/filter'
import type { FilterState } from './utils/filter'
import { buildUpdateBody } from './utils/task'

type PendingDelete = { kind: 'task'; task: Task } | { kind: 'category'; category: Category } | null

function errorText(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.code === 'TASK_NOT_FOUND') return 'ไม่พบงานนี้ (อาจถูกลบไปแล้ว)'
    if (err.code === 'CATEGORY_NOT_FOUND') return 'ไม่พบหมวดนี้ (อาจถูกลบไปแล้ว)'
  }
  return err instanceof Error ? err.message : 'เกิดข้อผิดพลาด'
}

export default function App() {
  const [filter, setFilter] = useState<FilterState>(EMPTY_FILTER)
  const debouncedSearch = useDebouncedValue(filter.search, 300)
  const apiFilter = useMemo(() => toApiFilter({ ...filter, search: debouncedSearch }), [filter, debouncedSearch])

  const { tasks, loading, error, refetch, createTask, updateTask, toggleTask, deleteTask } = useTasks(apiFilter)
  const cats = useCategories()
  const { createCategory, updateCategory, deleteCategory } = cats
  const { toasts, show: showToast, dismiss: dismissToast } = useToast()
  const [pendingDelete, setPendingDelete] = useState<PendingDelete>(null)
  const [backendUp, setBackendUp] = useState<boolean | null>(null)

  useEffect(() => {
    void checkHealth().then(setBackendUp)
  }, [])

  const handleCreate = useCallback(
    async (values: CreateTaskBody) => {
      await createTask(values)
      showToast('success', 'เพิ่มงานแล้ว')
    },
    [createTask, showToast],
  )

  const handleSave = useCallback(
    async (task: Task, values: CreateTaskBody) => {
      // PUT full replace: รวมค่าใหม่ทั้งหมด + isCompleted เดิม
      await updateTask(task.id, buildUpdateBody(task, values))
      showToast('success', 'บันทึกการแก้ไขแล้ว')
    },
    [updateTask, showToast],
  )

  const handleToggle = useCallback(
    (task: Task) => {
      toggleTask(task).catch((err: unknown) => showToast('error', errorText(err)))
    },
    [toggleTask, showToast],
  )

  const askDeleteTask = useCallback((task: Task) => setPendingDelete({ kind: 'task', task }), [])
  const askDeleteCategory = useCallback((category: Category) => setPendingDelete({ kind: 'category', category }), [])
  const closeDialog = useCallback(() => setPendingDelete(null), [])

  const handleCreateCategory = useCallback(
    async (body: CategoryBody) => {
      await createCategory(body)
      showToast('success', 'เพิ่มหมวดแล้ว')
    },
    [createCategory, showToast],
  )

  const handleUpdateCategory = useCallback(
    async (id: number, body: CategoryBody) => {
      await updateCategory(id, body)
      showToast('success', 'บันทึกหมวดแล้ว')
    },
    [updateCategory, showToast],
  )

  async function confirmDelete() {
    if (!pendingDelete) return
    try {
      if (pendingDelete.kind === 'task') {
        await deleteTask(pendingDelete.task.id)
        showToast('success', 'ลบงานแล้ว')
      } else {
        const deletedId = String(pendingDelete.category.id)
        await deleteCategory(pendingDelete.category.id)
        // ถ้ากำลังกรองด้วยหมวดที่ถูกลบ ให้ล้างตัวกรองหมวด
        setFilter((f) => (f.categoryId === deletedId ? { ...f, categoryId: '' } : f))
        await refetch() // task ในหมวดนี้กลายเป็น "ไม่มีหมวด"
        showToast('success', 'ลบหมวดแล้ว')
      }
    } catch (err) {
      showToast('error', errorText(err))
    } finally {
      setPendingDelete(null)
    }
  }

  const doneCount = tasks.filter((t) => t.isCompleted).length
  const hasFilter = Object.keys(apiFilter).length > 0

  return (
    <div className="app">
      <header className="app-header">
        <h1>Smart Todo</h1>
        <p className="subtitle">จัดการงานและหมวดหมู่ เชื่อมต่อกับ Smart Todo API</p>
      </header>

      {backendUp === false && (
        <div className="banner" role="alert">
          เชื่อมต่อ backend ไม่ได้ — กรุณารัน <code>cd backend && npm run dev</code> แล้วรีเฟรชหน้า
        </div>
      )}

      <div className="layout">
        <CategoryManager
          categories={cats.categories}
          loading={cats.loading}
          error={cats.error}
          onCreate={handleCreateCategory}
          onUpdate={handleUpdateCategory}
          onDelete={askDeleteCategory}
        />

        <main className="panel tasks-panel">
          <h2 className="sr-only">งาน</h2>
          <TaskForm categories={cats.categories} submitLabel="เพิ่มงาน" onSubmit={handleCreate} />
          <TaskFilterBar value={filter} categories={cats.categories} onChange={setFilter} />
          <TaskList
            tasks={tasks}
            categories={cats.categories}
            loading={loading}
            error={error}
            hasFilter={hasFilter}
            onRetry={() => void refetch()}
            onToggle={handleToggle}
            onSave={handleSave}
            onDelete={askDeleteTask}
          />
          {tasks.length > 0 && (
            <p className="summary">
              แสดง {tasks.length} รายการ · เสร็จแล้ว {doneCount} · เหลือ {tasks.length - doneCount}
            </p>
          )}
        </main>
      </div>

      {pendingDelete && (
        <ConfirmDialog
          title={pendingDelete.kind === 'task' ? 'ลบงานนี้?' : 'ลบหมวดนี้?'}
          message={
            pendingDelete.kind === 'task'
              ? `"${pendingDelete.task.title}" จะถูกลบถาวร`
              : `หมวด "${pendingDelete.category.name}" จะถูกลบ — งานในหมวดนี้ยังอยู่แต่จะไม่มีหมวด`
          }
          onConfirm={confirmDelete}
          onCancel={closeDialog}
        />
      )}

      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  )
}
