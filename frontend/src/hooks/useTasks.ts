import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { isAbortError } from '../api/client'
import { tasksApi } from '../api/tasks.api'
import type { CreateTaskBody, Task, TaskFilter, UpdateTaskBody } from '../types/api'
import { buildUpdateBody } from '../utils/task'

interface TasksState {
  /** filter (JSON) ของข้อมูลชุดที่แสดงอยู่ — ไม่ตรงกับ filter ปัจจุบัน = กำลังโหลด */
  key: string | null
  tasks: Task[]
  error: Error | null
}

const toError = (err: unknown) => (err instanceof Error ? err : new Error(String(err)))

/** โหลดรายการแล้วคืน state ใหม่ (คืน null ถ้าถูกยกเลิก) */
async function fetchTasks(filter: TaskFilter, key: string, signal: AbortSignal, prev: () => Task[]): Promise<TasksState | null> {
  try {
    return { key, tasks: await tasksApi.list(filter, signal), error: null }
  } catch (err) {
    if (isAbortError(err)) return null
    return { key, tasks: prev(), error: toError(err) }
  }
}

/**
 * จัดการรายการ task จาก API
 * - โหลดใหม่ทุกครั้งที่ filter เปลี่ยน (ยกเลิก request เก่าด้วย AbortController)
 * - หลัง create / update / delete โหลดรายการใหม่แบบเงียบ เพื่อให้ตรงกับ filter และข้อมูลใน DB
 * - toggle อัปเดตหน้าจอทันที (optimistic) และย้อนกลับถ้า API ผิดพลาด
 * - ฟังก์ชัน mutation จะ throw ApiError ต่อให้ component แสดงผล (เช่น field error ในฟอร์ม)
 */
export function useTasks(filter: TaskFilter) {
  // filter เป็น object ใหม่ทุก render -> ใช้ JSON เป็น key เพื่อโหลดใหม่เฉพาะเมื่อค่าเปลี่ยนจริง
  const filterKey = JSON.stringify(filter)
  const stableFilter = useMemo(() => JSON.parse(filterKey) as TaskFilter, [filterKey])

  const [state, setState] = useState<TasksState>({ key: null, tasks: [], error: null })
  const tasksRef = useRef<Task[]>([])
  const controllerRef = useRef<AbortController | null>(null)

  useEffect(() => {
    tasksRef.current = state.tasks
  }, [state.tasks])

  const nextSignal = useCallback(() => {
    controllerRef.current?.abort()
    controllerRef.current = new AbortController()
    return controllerRef.current.signal
  }, [])

  useEffect(() => {
    fetchTasks(stableFilter, filterKey, nextSignal(), () => tasksRef.current).then((next) => {
      if (next) setState(next)
    })
  }, [stableFilter, filterKey, nextSignal])

  useEffect(() => () => controllerRef.current?.abort(), [])

  /** โหลดใหม่โดยไม่แสดงสถานะกำลังโหลด */
  const refetch = useCallback(async () => {
    const next = await fetchTasks(stableFilter, filterKey, nextSignal(), () => tasksRef.current)
    if (next) setState(next)
  }, [stableFilter, filterKey, nextSignal])

  const setTasks = useCallback((update: (prev: Task[]) => Task[]) => {
    setState((s) => ({ ...s, tasks: update(s.tasks) }))
  }, [])

  const createTask = useCallback(
    async (body: CreateTaskBody) => {
      const created = await tasksApi.create(body)
      await refetch()
      return created
    },
    [refetch],
  )

  const updateTask = useCallback(
    async (id: number, body: UpdateTaskBody) => {
      const updated = await tasksApi.update(id, body)
      setTasks((prev) => prev.map((t) => (t.id === id ? updated : t)))
      await refetch()
      return updated
    },
    [refetch, setTasks],
  )

  const toggleTask = useCallback(
    async (task: Task) => {
      const next = !task.isCompleted
      setTasks((prev) => prev.map((t) => (t.id === task.id ? { ...t, isCompleted: next } : t)))
      try {
        // PUT เป็น full replace -> ส่งค่าเดิมทุกฟิลด์ เปลี่ยนแค่ isCompleted
        await tasksApi.update(task.id, buildUpdateBody(task, { isCompleted: next }))
      } catch (err) {
        setTasks((prev) => prev.map((t) => (t.id === task.id ? task : t)))
        throw err
      } finally {
        await refetch()
      }
    },
    [refetch, setTasks],
  )

  const deleteTask = useCallback(
    async (id: number) => {
      try {
        await tasksApi.remove(id)
      } finally {
        // ลบสำเร็จ หรือ 404 (มีคนลบไปแล้ว) ก็ควรโหลดรายการใหม่
        await refetch()
      }
    },
    [refetch],
  )

  return {
    tasks: state.tasks,
    loading: state.key !== filterKey,
    error: state.error,
    refetch,
    createTask,
    updateTask,
    toggleTask,
    deleteTask,
  }
}
