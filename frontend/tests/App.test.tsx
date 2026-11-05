import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import App from '../src/App'
import type { Category, Task } from '../src/types/api'
import { jsonResponse, makeCategory, makeTask } from './helpers'

/**
 * In-memory fake of the Smart Todo API, installed as global fetch.
 * Behaves like the real backend for the endpoints the app uses.
 */
function installFakeApi(initial: { tasks?: Task[]; categories?: Category[]; healthy?: boolean } = {}) {
  const db = {
    tasks: [...(initial.tasks ?? [])],
    categories: [...(initial.categories ?? [])],
  }
  let nextId = 100
  const overrides = new Map<string, Response>() // "METHOD /path" -> response to return once (e.g. an error)
  const ok = (data: unknown, status = 200) => jsonResponse(status, { success: true, data })
  const notFound = (code: string) => jsonResponse(404, { success: false, error: { code, message: code } })

  const fetchMock = vi.fn(async (input: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET'
    const url = new URL(input, 'http://localhost')
    const key = `${method} ${url.pathname}`
    const override = overrides.get(key)
    if (override) {
      overrides.delete(key)
      return override
    }
    const body = init?.body ? JSON.parse(init.body as string) : undefined
    const id = Number(url.pathname.split('/')[3])

    if (url.pathname === '/health') {
      if (initial.healthy === false) throw new TypeError('Failed to fetch')
      return jsonResponse(200, { status: 'ok' })
    }

    if (url.pathname === '/api/tasks' && method === 'GET') {
      const isCompleted = url.searchParams.get('isCompleted')
      const search = url.searchParams.get('search')
      const list = db.tasks.filter(
        (t) =>
          (isCompleted === null || String(t.isCompleted) === isCompleted) &&
          (search === null || t.title.includes(search)),
      )
      return ok(list)
    }
    if (url.pathname === '/api/tasks' && method === 'POST') {
      const task = makeTask({ ...body, id: nextId++, isCompleted: false })
      db.tasks.unshift(task)
      return ok(task, 201)
    }
    if (url.pathname.startsWith('/api/tasks/')) {
      const index = db.tasks.findIndex((t) => t.id === id)
      if (index === -1) return notFound('TASK_NOT_FOUND')
      if (method === 'PUT') {
        db.tasks[index] = { ...db.tasks[index]!, ...body }
        return ok(db.tasks[index])
      }
      if (method === 'DELETE') {
        db.tasks.splice(index, 1)
        return new Response(null, { status: 204 })
      }
    }

    if (url.pathname === '/api/categories' && method === 'GET') return ok(db.categories)
    if (url.pathname === '/api/categories' && method === 'POST') {
      const category = makeCategory({ ...body, id: nextId++ })
      db.categories.push(category)
      return ok(category, 201)
    }
    if (url.pathname.startsWith('/api/categories/') && method === 'DELETE') {
      const index = db.categories.findIndex((c) => c.id === id)
      if (index === -1) return notFound('CATEGORY_NOT_FOUND')
      db.categories.splice(index, 1)
      // ON DELETE SET NULL
      db.tasks = db.tasks.map((t) => (t.categoryId === id ? { ...t, categoryId: null } : t))
      return new Response(null, { status: 204 })
    }

    throw new Error(`Unexpected request in test: ${key}`)
  })

  vi.stubGlobal('fetch', fetchMock)
  return { db, fetchMock, respondOnce: (key: string, res: Response) => overrides.set(key, res) }
}

const work = makeCategory({ id: 2, name: 'งาน' })
const report = makeTask({ id: 1, title: 'Write weekly report', categoryId: 2 })
const shopping = makeTask({ id: 2, title: 'ซื้อของ', categoryId: null, isCompleted: true, description: null })

async function renderApp(...args: Parameters<typeof installFakeApi>) {
  const api = installFakeApi(...args)
  render(<App />)
  await waitFor(() => expect(screen.queryByText('กำลังโหลด…')).not.toBeInTheDocument())
  return api
}

describe('<App /> (integration with a fake API)', () => {
  it('loads tasks and categories and shows a summary', async () => {
    await renderApp({ tasks: [report, shopping], categories: [work] })

    expect(screen.getAllByRole('checkbox')).toHaveLength(2)
    expect(screen.getByText(report.title)).toBeInTheDocument()
    expect(screen.getByText(shopping.title)).toBeInTheDocument()
    expect(screen.getByText('แสดง 2 รายการ · เสร็จแล้ว 1 · เหลือ 1')).toBeInTheDocument()
  })

  it('shows a banner when the backend health check fails', async () => {
    await renderApp({ healthy: false })
    expect(await screen.findByText(/เชื่อมต่อ backend ไม่ได้/)).toBeInTheDocument()
  })

  it('does not show the banner when the backend is up', async () => {
    const { fetchMock } = await renderApp({ tasks: [] })
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/health'))
    expect(screen.queryByText(/เชื่อมต่อ backend ไม่ได้/)).not.toBeInTheDocument()
  })

  it('creates a task, shows it in the list and a success toast', async () => {
    await renderApp({ tasks: [] })
    expect(screen.getByText('ยังไม่มีงาน — เพิ่มงานแรกได้เลย')).toBeInTheDocument()

    await userEvent.type(screen.getByLabelText('ชื่องาน'), 'งานใหม่')
    await userEvent.click(screen.getByRole('button', { name: 'เพิ่มงาน' }))

    expect(await screen.findByText('งานใหม่')).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('เพิ่มงานแล้ว')
  })

  it('toggles a task as completed', async () => {
    const { db } = await renderApp({ tasks: [report] })
    await userEvent.click(screen.getByRole('checkbox', { name: `ทำเสร็จ: ${report.title}` }))
    await waitFor(() => expect(db.tasks[0]!.isCompleted).toBe(true))
    expect(screen.getByRole('checkbox', { name: `ทำเสร็จ: ${report.title}` })).toBeChecked()
  })

  it('shows an error toast when toggling a task that was deleted elsewhere', async () => {
    const { respondOnce } = await renderApp({ tasks: [report] })
    respondOnce('PUT /api/tasks/1', jsonResponse(404, { success: false, error: { code: 'TASK_NOT_FOUND', message: 'x' } }))

    await userEvent.click(screen.getByRole('checkbox', { name: `ทำเสร็จ: ${report.title}` }))
    expect(await screen.findByRole('alert')).toHaveTextContent('ไม่พบงานนี้ (อาจถูกลบไปแล้ว)')
  })

  it('asks for confirmation before deleting a task; cancel keeps it', async () => {
    const { db, fetchMock } = await renderApp({ tasks: [report] })
    await userEvent.click(screen.getByRole('button', { name: `ลบ: ${report.title}` }))

    const dialog = screen.getByRole('alertdialog', { name: 'ลบงานนี้?' })
    expect(dialog).toHaveTextContent(`"${report.title}" จะถูกลบถาวร`)
    await userEvent.click(within(dialog).getByRole('button', { name: 'ยกเลิก' }))

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(db.tasks).toHaveLength(1)
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'DELETE')).toBe(false)
  })

  it('deletes a task after confirming', async () => {
    const { db } = await renderApp({ tasks: [report] })
    await userEvent.click(screen.getByRole('button', { name: `ลบ: ${report.title}` }))
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'ลบ' }))

    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
    expect(db.tasks).toHaveLength(0)
    expect(await screen.findByText('ยังไม่มีงาน — เพิ่มงานแรกได้เลย')).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('ลบงานแล้ว')
  })

  it('deleting a category keeps its tasks without a category and clears that category filter', async () => {
    const { db } = await renderApp({ tasks: [report], categories: [work] })
    await userEvent.selectOptions(screen.getByLabelText('กรองตามหมวดหมู่'), '2')

    await userEvent.click(screen.getByRole('button', { name: 'ลบหมวด: งาน' }))
    const dialog = screen.getByRole('alertdialog', { name: 'ลบหมวดนี้?' })
    expect(dialog).toHaveTextContent('งานในหมวดนี้ยังอยู่แต่จะไม่มีหมวด')
    await userEvent.click(within(dialog).getByRole('button', { name: 'ลบ' }))

    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('ลบหมวดแล้ว'))
    expect(db.tasks[0]!.categoryId).toBeNull()
    expect(screen.getByLabelText('กรองตามหมวดหมู่')).toHaveValue('')
    expect(screen.getByText(report.title)).toBeInTheDocument()
  })

  it('shows an error toast when the category was already deleted', async () => {
    const { respondOnce } = await renderApp({ categories: [work] })
    respondOnce(
      'DELETE /api/categories/2',
      jsonResponse(404, { success: false, error: { code: 'CATEGORY_NOT_FOUND', message: 'x' } }),
    )
    await userEvent.click(screen.getByRole('button', { name: 'ลบหมวด: งาน' }))
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'ลบ' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('ไม่พบหมวดนี้ (อาจถูกลบไปแล้ว)')
  })

  it('filters by status through the API', async () => {
    const { fetchMock } = await renderApp({ tasks: [report, shopping] })
    await userEvent.click(screen.getByRole('button', { name: 'เสร็จแล้ว' }))

    await waitFor(() => expect(screen.queryByText(report.title)).not.toBeInTheDocument())
    expect(screen.getByText(shopping.title)).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledWith('/api/tasks?isCompleted=true', expect.anything())
  })

  it('debounces search so typing does not call the API per keystroke', async () => {
    const { fetchMock } = await renderApp({ tasks: [report, shopping] })
    const before = fetchMock.mock.calls.length
    await userEvent.type(screen.getByRole('searchbox'), 'ซื้อ')

    await waitFor(() => expect(screen.queryByText(report.title)).not.toBeInTheDocument())
    const searchCalls = fetchMock.mock.calls.slice(before).filter(([url]) => String(url).includes('search='))
    expect(searchCalls.length).toBeLessThanOrEqual(2)
    expect(searchCalls.at(-1)![0]).toBe(`/api/tasks?search=${encodeURIComponent('ซื้อ')}`)
  })

  it('edits a task with a full-replace PUT that keeps isCompleted', async () => {
    const done = { ...report, isCompleted: true }
    const { fetchMock } = await renderApp({ tasks: [done], categories: [work] })

    await userEvent.click(screen.getByRole('button', { name: `แก้ไข: ${done.title}` }))
    const title = screen.getAllByLabelText('ชื่องาน')[1]!
    await userEvent.clear(title)
    await userEvent.type(title, 'Edited title')
    await userEvent.click(screen.getByRole('button', { name: 'บันทึก' }))

    expect(await screen.findByText('Edited title')).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('บันทึกการแก้ไขแล้ว')
    const put = fetchMock.mock.calls.find(([, init]) => init?.method === 'PUT')!
    expect(JSON.parse(put[1]!.body as string)).toEqual({
      title: 'Edited title',
      isCompleted: true,
      description: done.description,
      priority: done.priority,
      dueDate: done.dueDate,
      categoryId: done.categoryId,
    })
  })

  it('renames a category and shows a toast', async () => {
    const api = installFakeApi({ categories: [work] })
    render(<App />)
    await screen.findByRole('button', { name: 'แก้ไขหมวด: งาน' })

    const renamed = { ...work, name: 'งานด่วน' }
    api.respondOnce('PUT /api/categories/2', jsonResponse(200, { success: true, data: renamed }))
    await userEvent.click(screen.getByRole('button', { name: 'แก้ไขหมวด: งาน' }))
    const input = screen.getAllByLabelText('ชื่อหมวด')[1]!
    await userEvent.clear(input)
    await userEvent.type(input, 'งานด่วน')
    await userEvent.click(screen.getByRole('button', { name: 'บันทึกหมวด' }))

    expect(await screen.findByRole('button', { name: 'แก้ไขหมวด: งานด่วน' })).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('บันทึกหมวดแล้ว')
  })

  it('creates a category and shows a toast', async () => {
    await renderApp({ categories: [] })
    await userEvent.type(screen.getByLabelText('ชื่อหมวด'), 'ส่วนตัว')
    await userEvent.click(screen.getByRole('button', { name: 'เพิ่มหมวด' }))
    expect(await screen.findByRole('button', { name: 'ลบหมวด: ส่วนตัว' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'ส่วนตัว' })).toBeInTheDocument() // also offered as a filter
    expect(screen.getByRole('status')).toHaveTextContent('เพิ่มหมวดแล้ว')
  })
})
