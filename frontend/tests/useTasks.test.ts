import { act, renderHook, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { useTasks } from '../src/hooks/useTasks'
import type { TaskFilter } from '../src/types/api'
import { jsonResponse, makeTask, mockFetch } from './helpers'

const ok = (data: unknown) => jsonResponse(200, { success: true, data })

describe('useTasks', () => {
  it('loads tasks with the given filter', async () => {
    const fetchMock = mockFetch(ok([makeTask()]))
    const { result } = renderHook(() => useTasks({ isCompleted: false }))

    expect(result.current.loading).toBe(true)
    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.tasks).toHaveLength(1)
    expect(fetchMock.mock.calls[0]![0]).toBe('/api/tasks?isCompleted=false')
  })

  it('exposes load errors', async () => {
    mockFetch(new TypeError('Failed to fetch'))
    const { result } = renderHook(() => useTasks({}))
    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.error?.message).toContain('เชื่อมต่อเซิร์ฟเวอร์ไม่ได้')
  })

  it('toggle sends every field (PUT full replace) and keeps other values', async () => {
    const task = makeTask()
    const fetchMock = mockFetch(ok([task]), ok({ ...task, isCompleted: true }), ok([{ ...task, isCompleted: true }]))
    const { result } = renderHook(() => useTasks({}))
    await waitFor(() => expect(result.current.loading).toBe(false))

    await act(() => result.current.toggleTask(task))

    const [url, init] = fetchMock.mock.calls[1]!
    expect(url).toBe('/api/tasks/1')
    expect(JSON.parse(init?.body as string)).toEqual({
      title: task.title,
      isCompleted: true,
      description: task.description,
      priority: 'high',
      dueDate: '2026-11-07',
      categoryId: 2,
    })
    expect(result.current.tasks[0]!.isCompleted).toBe(true)
  })

  it('toggle rolls back when the API fails', async () => {
    const task = makeTask()
    mockFetch(
      ok([task]),
      jsonResponse(404, { success: false, error: { code: 'TASK_NOT_FOUND', message: 'Task with id 1 not found' } }),
      ok([task]),
    )
    const { result } = renderHook(() => useTasks({}))
    await waitFor(() => expect(result.current.loading).toBe(false))

    await act(async () => {
      await expect(result.current.toggleTask(task)).rejects.toMatchObject({ code: 'TASK_NOT_FOUND' })
    })
    expect(result.current.tasks[0]!.isCompleted).toBe(false)
  })

  it('create POSTs the body, returns the created task and reloads', async () => {
    const created = makeTask({ id: 9, title: 'new' })
    const fetchMock = mockFetch(ok([]), jsonResponse(201, { success: true, data: created }), ok([created]))
    const { result } = renderHook(() => useTasks({}))
    await waitFor(() => expect(result.current.loading).toBe(false))

    const body = { title: 'new', description: null, priority: 'medium' as const, dueDate: null, categoryId: null }
    let returned: unknown
    await act(async () => {
      returned = await result.current.createTask(body)
    })

    expect(returned).toEqual(created)
    const [url, init] = fetchMock.mock.calls[1]!
    expect(url).toBe('/api/tasks')
    expect(init?.method).toBe('POST')
    expect(JSON.parse(init?.body as string)).toEqual(body)
    expect(result.current.tasks).toEqual([created])
  })

  it('create failure is rethrown with field details and does not reload', async () => {
    const fetchMock = mockFetch(
      ok([]),
      jsonResponse(400, {
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'x', details: [{ field: 'title', message: 'title is required' }] },
      }),
    )
    const { result } = renderHook(() => useTasks({}))
    await waitFor(() => expect(result.current.loading).toBe(false))

    await act(async () => {
      await expect(
        result.current.createTask({ title: '', description: null, priority: 'medium', dueDate: null, categoryId: null }),
      ).rejects.toMatchObject({ code: 'VALIDATION_ERROR', details: [{ field: 'title', message: 'title is required' }] })
    })
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('update replaces the task in place then reloads', async () => {
    const task = makeTask()
    const updated = { ...task, title: 'v2' }
    const fetchMock = mockFetch(ok([task]), ok(updated), ok([updated]))
    const { result } = renderHook(() => useTasks({}))
    await waitFor(() => expect(result.current.loading).toBe(false))

    await act(() => result.current.updateTask(1, { ...task, title: 'v2' }))

    expect(fetchMock.mock.calls[1]![1]?.method).toBe('PUT')
    expect(result.current.tasks).toEqual([updated])
  })

  it('reloads when the filter changes and aborts the previous request (no stale results)', async () => {
    const stale = makeTask({ id: 1, title: 'stale' })
    const fresh = makeTask({ id: 2, title: 'fresh' })
    const signals: AbortSignal[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string, init?: RequestInit) => {
        signals.push(init!.signal!)
        if (url.includes('isCompleted=false')) {
          // slow first request: resolves only if not aborted
          return new Promise<Response>((resolve, reject) => {
            init!.signal!.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')))
            setTimeout(() => resolve(ok([stale])), 50)
          })
        }
        return Promise.resolve(ok([fresh]))
      }),
    )

    const { result, rerender } = renderHook(({ filter }) => useTasks(filter), {
      initialProps: { filter: { isCompleted: false } as TaskFilter },
    })
    rerender({ filter: { isCompleted: true } })

    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(signals[0]!.aborted).toBe(true)
    expect(result.current.tasks).toEqual([fresh])
    await new Promise((r) => setTimeout(r, 80))
    expect(result.current.tasks).toEqual([fresh])
  })

  it('does not refetch when the filter object changes but its values do not', async () => {
    const fetchMock = mockFetch(ok([]), ok([]))
    const { result, rerender } = renderHook(({ filter }) => useTasks(filter), {
      initialProps: { filter: { search: 'a' } as TaskFilter },
    })
    await waitFor(() => expect(result.current.loading).toBe(false))
    rerender({ filter: { search: 'a' } })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('keeps the previous tasks when a reload fails', async () => {
    const task = makeTask()
    mockFetch(ok([task]), new Response(null, { status: 204 }), new TypeError('Failed to fetch'))
    const { result } = renderHook(() => useTasks({}))
    await waitFor(() => expect(result.current.loading).toBe(false))

    await act(() => result.current.deleteTask(1))

    expect(result.current.tasks).toEqual([task])
    expect(result.current.error?.message).toContain('เชื่อมต่อเซิร์ฟเวอร์ไม่ได้')
  })

  it('delete calls DELETE then reloads the list', async () => {
    const fetchMock = mockFetch(ok([makeTask()]), new Response(null, { status: 204 }), ok([]))
    const { result } = renderHook(() => useTasks({}))
    await waitFor(() => expect(result.current.loading).toBe(false))

    await act(() => result.current.deleteTask(1))

    expect(fetchMock.mock.calls[1]![1]?.method).toBe('DELETE')
    expect(result.current.tasks).toEqual([])
  })
})
