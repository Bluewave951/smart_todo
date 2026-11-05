import { describe, expect, it, vi } from 'vitest'
import { categoriesApi, checkHealth } from '../src/api/categories.api'
import { ApiError, request } from '../src/api/client'
import { tasksApi, toTaskQuery } from '../src/api/tasks.api'
import { buildUpdateBody } from '../src/utils/task'
import { jsonResponse, makeCategory, makeTask, mockFetch } from './helpers'

describe('request()', () => {
  it('sends JSON body with Content-Type header', async () => {
    const fetchMock = mockFetch(jsonResponse(201, { success: true, data: makeTask() }))
    await request('/api/tasks', { method: 'POST', body: { title: 'x' } })

    const [url, init] = fetchMock.mock.calls[0]!
    expect(url).toBe('/api/tasks')
    expect(init?.method).toBe('POST')
    expect((init!.headers as Record<string, string>)['Content-Type']).toBe('application/json')
    expect(init?.body).toBe('{"title":"x"}')
  })

  it('does not send Content-Type for GET', async () => {
    const fetchMock = mockFetch(jsonResponse(200, { success: true, data: [] }))
    await request('/api/tasks')
    expect((fetchMock.mock.calls[0]![1]!.headers as Record<string, string>)['Content-Type']).toBeUndefined()
  })

  it('returns undefined for 204 No Content', async () => {
    mockFetch(new Response(null, { status: 204 }))
    await expect(request('/api/tasks/1', { method: 'DELETE' })).resolves.toBeUndefined()
  })

  it('throws ApiError with code and field details', async () => {
    mockFetch(
      jsonResponse(400, {
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Request validation failed',
          details: [{ field: 'title', message: 'title must be 1-200 characters' }],
        },
      }),
    )
    const err = await request('/api/tasks', { method: 'POST', body: {} }).catch((e: unknown) => e)
    expect(err).toBeInstanceOf(ApiError)
    expect((err as ApiError).status).toBe(400)
    expect((err as ApiError).code).toBe('VALIDATION_ERROR')
    expect((err as ApiError).fieldErrors()).toEqual({ title: 'title must be 1-200 characters' })
  })

  it('maps fetch failure to NETWORK_ERROR', async () => {
    mockFetch(new TypeError('Failed to fetch'))
    await expect(request('/api/tasks')).rejects.toMatchObject({ code: 'NETWORK_ERROR', status: 0 })
  })

  it('maps proxy 502 without API body to NETWORK_ERROR', async () => {
    mockFetch(new Response('Bad Gateway', { status: 502 }))
    await expect(request('/api/tasks')).rejects.toMatchObject({ code: 'NETWORK_ERROR' })
  })
})

describe('toTaskQuery()', () => {
  it('is empty when no filter', () => {
    expect(toTaskQuery()).toBe('')
    expect(toTaskQuery({ search: '   ' })).toBe('')
  })

  it('includes only provided filters', () => {
    expect(toTaskQuery({ isCompleted: false, search: ' report ', priority: 'high', categoryId: 1 })).toBe(
      '?isCompleted=false&search=report&priority=high&categoryId=1',
    )
  })

  it('encodes Thai search text', () => {
    expect(toTaskQuery({ search: 'รายงาน' })).toBe(`?search=${encodeURIComponent('รายงาน')}`)
  })
})

describe('tasksApi / categoriesApi', () => {
  it('list returns data array', async () => {
    mockFetch(jsonResponse(200, { success: true, data: [makeTask()], meta: { total: 1 } }))
    await expect(tasksApi.list()).resolves.toEqual([makeTask()])
  })

  it('update sends full body via PUT', async () => {
    const task = makeTask()
    const fetchMock = mockFetch(jsonResponse(200, { success: true, data: { ...task, isCompleted: true } }))
    await tasksApi.update(task.id, buildUpdateBody(task, { isCompleted: true }))

    const [url, init] = fetchMock.mock.calls[0]!
    expect(url).toBe('/api/tasks/1')
    expect(init?.method).toBe('PUT')
    expect(JSON.parse(init?.body as string)).toEqual({
      title: task.title,
      isCompleted: true,
      description: task.description,
      priority: task.priority,
      dueDate: task.dueDate,
      categoryId: task.categoryId,
    })
  })

  it('category delete resolves on 204', async () => {
    const fetchMock = mockFetch(new Response(null, { status: 204 }))
    await expect(categoriesApi.remove(2)).resolves.toBeUndefined()
    expect(fetchMock.mock.calls[0]![1]?.method).toBe('DELETE')
  })

  it('category create surfaces 409 CATEGORY_NAME_TAKEN', async () => {
    mockFetch(
      jsonResponse(409, {
        success: false,
        error: { code: 'CATEGORY_NAME_TAKEN', message: 'A category with this name already exists' },
      }),
    )
    await expect(categoriesApi.create({ name: makeCategory().name, color: null })).rejects.toMatchObject({
      status: 409,
      code: 'CATEGORY_NAME_TAKEN',
    })
  })
})

describe('request() edge cases', () => {
  it('maps a 500 with an API error body to that code (no NETWORK_ERROR)', async () => {
    mockFetch(jsonResponse(500, { success: false, error: { code: 'INTERNAL_ERROR', message: 'Internal server error' } }))
    await expect(request('/api/tasks')).rejects.toMatchObject({ status: 500, code: 'INTERNAL_ERROR' })
  })

  it('maps a non-JSON error response to HTTP_ERROR with the status', async () => {
    mockFetch(new Response('<html>oops</html>', { status: 500 }))
    await expect(request('/api/tasks')).rejects.toMatchObject({
      status: 500,
      code: 'HTTP_ERROR',
      message: 'Request failed with status 500',
      details: [],
    })
  })

  it('maps 413 PAYLOAD_TOO_LARGE from the API', async () => {
    mockFetch(jsonResponse(413, { success: false, error: { code: 'PAYLOAD_TOO_LARGE', message: 'Request body is too large' } }))
    await expect(request('/api/tasks', { method: 'POST', body: {} })).rejects.toMatchObject({ status: 413 })
  })

  it('maps 503/504 without an API body to NETWORK_ERROR', async () => {
    mockFetch(new Response('', { status: 503 }), new Response('', { status: 504 }))
    await expect(request('/api/tasks')).rejects.toMatchObject({ code: 'NETWORK_ERROR', status: 503 })
    await expect(request('/api/tasks')).rejects.toMatchObject({ code: 'NETWORK_ERROR', status: 504 })
  })

  it('rethrows AbortError unchanged (so callers can ignore it)', async () => {
    // DOMException is not `instanceof Error` in jsdom, so stub fetch directly
    const abort = new DOMException('aborted', 'AbortError')
    vi.stubGlobal('fetch', vi.fn<typeof fetch>().mockRejectedValueOnce(abort))
    await expect(request('/api/tasks')).rejects.toBe(abort)
  })

  it('passes the AbortSignal to fetch', async () => {
    const fetchMock = mockFetch(jsonResponse(200, { success: true, data: [] }))
    const controller = new AbortController()
    await tasksApi.list({}, controller.signal)
    expect(fetchMock.mock.calls[0]![1]?.signal).toBe(controller.signal)
  })

  it('requestData throws EMPTY_RESPONSE when a data endpoint returns 204', async () => {
    mockFetch(new Response(null, { status: 204 }))
    await expect(tasksApi.get(1)).rejects.toMatchObject({ code: 'EMPTY_RESPONSE' })
  })

  it('fieldErrors keeps the first message per field', () => {
    const err = new ApiError(400, 'VALIDATION_ERROR', 'x', [
      { field: 'title', message: 'first' },
      { field: 'title', message: 'second' },
    ])
    expect(err.fieldErrors()).toEqual({ title: 'first' })
  })
})

describe('toTaskQuery() limits', () => {
  it('truncates search to 100 characters (API limit)', () => {
    const qs = toTaskQuery({ search: 'x'.repeat(150) })
    expect(new URLSearchParams(qs.slice(1)).get('search')).toHaveLength(100)
  })

  it('drops whitespace-only search', () => {
    expect(toTaskQuery({ search: '   ' })).toBe('')
  })
})

describe('tasksApi / categoriesApi URLs', () => {
  it('uses the right method and URL for every call', async () => {
    const task = makeTask()
    const category = makeCategory()
    const fetchMock = mockFetch(
      jsonResponse(200, { success: true, data: task }),
      jsonResponse(201, { success: true, data: task }),
      new Response(null, { status: 204 }),
      jsonResponse(200, { success: true, data: category }),
      jsonResponse(200, { success: true, data: category }),
    )
    await tasksApi.get(1)
    await tasksApi.create({ title: 'x', description: null, priority: 'low', dueDate: null, categoryId: null })
    await tasksApi.remove(1)
    await categoriesApi.get(2)
    await categoriesApi.update(2, { name: 'งาน', color: null })

    expect(fetchMock.mock.calls.map(([url, init]) => `${init?.method} ${url}`)).toEqual([
      'GET /api/tasks/1',
      'POST /api/tasks',
      'DELETE /api/tasks/1',
      'GET /api/categories/2',
      'PUT /api/categories/2',
    ])
  })
})

describe('checkHealth()', () => {
  it('is true for 200, false for non-2xx and for network errors', async () => {
    mockFetch(jsonResponse(200, { status: 'ok' }), new Response('', { status: 500 }), new TypeError('Failed to fetch'))
    await expect(checkHealth()).resolves.toBe(true)
    await expect(checkHealth()).resolves.toBe(false)
    await expect(checkHealth()).resolves.toBe(false)
  })
})
