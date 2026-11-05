import { act, renderHook, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { useCategories } from '../src/hooks/useCategories'
import { jsonResponse, makeCategory, mockFetch } from './helpers'

const ok = (data: unknown, status = 200) => jsonResponse(status, { success: true, data })
const notFound = () =>
  jsonResponse(404, { success: false, error: { code: 'CATEGORY_NOT_FOUND', message: 'Category with id 2 not found' } })

const work = makeCategory({ id: 2, name: 'งาน' })
const home = makeCategory({ id: 3, name: 'บ้าน' })

async function renderLoaded(initial: unknown[], ...more: Response[]) {
  const fetchMock = mockFetch(ok(initial), ...more)
  const hook = renderHook(() => useCategories())
  await waitFor(() => expect(hook.result.current.loading).toBe(false))
  return { ...hook, fetchMock }
}

describe('useCategories', () => {
  it('loads categories from GET /api/categories', async () => {
    const { result, fetchMock } = await renderLoaded([home, work])
    expect(result.current.categories).toEqual([home, work])
    expect(result.current.error).toBeNull()
    expect(fetchMock.mock.calls[0]![0]).toBe('/api/categories')
  })

  it('exposes load errors', async () => {
    mockFetch(new TypeError('Failed to fetch'))
    const { result } = renderHook(() => useCategories())
    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.error?.message).toContain('เชื่อมต่อเซิร์ฟเวอร์ไม่ได้')
    expect(result.current.categories).toEqual([])
  })

  it('create adds the category and keeps the list sorted by Thai name', async () => {
    const { result } = await renderLoaded([work], ok(home, 201))

    await act(async () => {
      expect(await result.current.createCategory({ name: 'บ้าน', color: null })).toEqual(home)
    })
    // ง comes before บ in Thai alphabetical order
    expect(result.current.categories).toEqual([work, home])
  })

  it('update replaces the category and re-sorts', async () => {
    const renamed = { ...work, name: 'ก งานด่วน' }
    const { result, fetchMock } = await renderLoaded([home, work], ok(renamed))

    await act(() => result.current.updateCategory(2, { name: 'ก งานด่วน', color: null }))

    expect(result.current.categories[0]).toEqual(renamed)
    const [url, init] = fetchMock.mock.calls[1]!
    expect(url).toBe('/api/categories/2')
    expect(init?.method).toBe('PUT')
  })

  it('delete removes the category on 204', async () => {
    const { result } = await renderLoaded([work, home], new Response(null, { status: 204 }))
    await act(() => result.current.deleteCategory(2))
    expect(result.current.categories).toEqual([home])
  })

  it('delete failure refetches the list and rethrows the error', async () => {
    const { result, fetchMock } = await renderLoaded([work, home], notFound(), ok([home]))

    await act(async () => {
      await expect(result.current.deleteCategory(2)).rejects.toMatchObject({ code: 'CATEGORY_NOT_FOUND' })
    })
    expect(fetchMock).toHaveBeenCalledTimes(3)
    expect(result.current.categories).toEqual([home])
  })

  it('create failure leaves the list unchanged', async () => {
    const taken = jsonResponse(409, {
      success: false,
      error: { code: 'CATEGORY_NAME_TAKEN', message: 'A category with this name already exists' },
    })
    const { result } = await renderLoaded([work], taken)
    await act(async () => {
      await expect(result.current.createCategory({ name: 'งาน', color: null })).rejects.toMatchObject({ status: 409 })
    })
    expect(result.current.categories).toEqual([work])
  })

  it('aborts the initial request on unmount without updating state', async () => {
    let signal: AbortSignal | undefined
    vi.stubGlobal(
      'fetch',
      vi.fn((_url: string, init?: RequestInit) => {
        signal = init?.signal ?? undefined
        return new Promise<Response>((_resolve, reject) =>
          signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError'))),
        )
      }),
    )
    const errorSpy = vi.spyOn(console, 'error')
    const { unmount } = renderHook(() => useCategories())
    unmount()
    expect(signal?.aborted).toBe(true)
    await Promise.resolve()
    expect(errorSpy).not.toHaveBeenCalled()
  })
})
