import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { ApiError } from '../src/api/client'
import { CategoryManager, NAME_MAX } from '../src/components/CategoryManager'
import { ConfirmDialog } from '../src/components/ConfirmDialog'
import { TaskFilterBar } from '../src/components/TaskFilterBar'
import { TaskItem } from '../src/components/TaskItem'
import { TaskList } from '../src/components/TaskList'
import { ToastStack } from '../src/components/Toast'
import { EMPTY_FILTER } from '../src/utils/filter'
import { todayLocal } from '../src/utils/task'
import { makeCategory, makeTask } from './helpers'

/* ------------------------------------------------------------------ */
describe('<CategoryManager />', () => {
  const work = makeCategory({ id: 2, name: 'งาน', color: '#1E88E5' })

  function setup(overrides: Partial<Parameters<typeof CategoryManager>[0]> = {}) {
    const props = {
      categories: [work],
      loading: false,
      error: null,
      onCreate: vi.fn(async () => {}),
      onUpdate: vi.fn(async () => {}),
      onDelete: vi.fn(),
      ...overrides,
    }
    render(<CategoryManager {...props} />)
    return props
  }

  it('creates a category with a trimmed name and upper-cased color, then resets', async () => {
    const { onCreate } = setup({ categories: [] })
    const name = screen.getByLabelText('ชื่อหมวด')
    await userEvent.type(name, '  ส่วนตัว  ')
    await userEvent.click(screen.getByRole('button', { name: 'เพิ่มหมวด' }))

    expect(onCreate).toHaveBeenCalledWith({ name: 'ส่วนตัว', color: '#3B6EF5' })
    expect(name).toHaveValue('')
  })

  it('does not submit an empty name', async () => {
    const { onCreate } = setup()
    await userEvent.type(screen.getByLabelText('ชื่อหมวด'), '   ')
    await userEvent.click(screen.getByRole('button', { name: 'เพิ่มหมวด' }))
    expect(onCreate).not.toHaveBeenCalled()
    expect(screen.getByRole('alert')).toHaveTextContent('กรุณากรอกชื่อหมวด')
  })

  it('limits the name input to NAME_MAX characters', () => {
    setup()
    expect(screen.getByLabelText('ชื่อหมวด')).toHaveAttribute('maxLength', String(NAME_MAX))
  })

  it('shows a Thai message for 409 CATEGORY_NAME_TAKEN and keeps the typed name', async () => {
    const onCreate = vi.fn(async () => {
      throw new ApiError(409, 'CATEGORY_NAME_TAKEN', 'A category with this name already exists')
    })
    setup({ onCreate })
    await userEvent.type(screen.getByLabelText('ชื่อหมวด'), 'งาน')
    await userEvent.click(screen.getByRole('button', { name: 'เพิ่มหมวด' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('ชื่อหมวดนี้มีอยู่แล้ว')
    expect(screen.getByLabelText('ชื่อหมวด')).toHaveValue('งาน')
  })

  it('shows validation details from the API', async () => {
    const onCreate = vi.fn(async () => {
      throw new ApiError(400, 'VALIDATION_ERROR', 'Request validation failed', [
        { field: 'color', message: 'color must be #RRGGBB' },
      ])
    })
    setup({ onCreate })
    await userEvent.type(screen.getByLabelText('ชื่อหมวด'), 'x')
    await userEvent.click(screen.getByRole('button', { name: 'เพิ่มหมวด' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('color must be #RRGGBB')
  })

  it('disables the submit button while submitting', async () => {
    let finish!: () => void
    const onCreate = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)))
    setup({ onCreate })
    await userEvent.type(screen.getByLabelText('ชื่อหมวด'), 'x')
    const submit = screen.getByRole('button', { name: 'เพิ่มหมวด' })
    await userEvent.click(submit)
    expect(submit).toBeDisabled()
    finish()
    await waitFor(() => expect(submit).toBeEnabled())
  })

  it('edits a category inline and closes the editor on success', async () => {
    const { onUpdate } = setup()
    await userEvent.click(screen.getByRole('button', { name: 'แก้ไขหมวด: งาน' }))

    const editor = screen.getAllByLabelText('ชื่อหมวด')[1]!
    expect(editor).toHaveValue('งาน')
    await userEvent.clear(editor)
    await userEvent.type(editor, 'งานด่วน')
    await userEvent.click(screen.getByRole('button', { name: 'บันทึกหมวด' }))

    expect(onUpdate).toHaveBeenCalledWith(2, { name: 'งานด่วน', color: '#1E88E5' })
    await waitFor(() => expect(screen.queryByRole('button', { name: 'บันทึกหมวด' })).not.toBeInTheDocument())
  })

  it('cancels editing with the cancel button and with Escape', async () => {
    setup()
    await userEvent.click(screen.getByRole('button', { name: 'แก้ไขหมวด: งาน' }))
    await userEvent.click(screen.getByRole('button', { name: 'ยกเลิก' }))
    expect(screen.queryByRole('button', { name: 'บันทึกหมวด' })).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'แก้ไขหมวด: งาน' }))
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('button', { name: 'บันทึกหมวด' })).not.toBeInTheDocument()
  })

  it('asks the parent to delete (confirmation is handled by the parent)', async () => {
    const { onDelete } = setup()
    await userEvent.click(screen.getByRole('button', { name: 'ลบหมวด: งาน' }))
    expect(onDelete).toHaveBeenCalledWith(work)
  })

  it('shows loading, error and empty states', () => {
    const { unmount } = render(
      <CategoryManager categories={[]} loading error={null} onCreate={vi.fn()} onUpdate={vi.fn()} onDelete={vi.fn()} />,
    )
    expect(screen.getByText('กำลังโหลด…')).toBeInTheDocument()
    unmount()

    const second = render(
      <CategoryManager
        categories={[]}
        loading={false}
        error={new Error('โหลดไม่ได้')}
        onCreate={vi.fn()}
        onUpdate={vi.fn()}
        onDelete={vi.fn()}
      />,
    )
    expect(screen.getByText('โหลดไม่ได้')).toBeInTheDocument()
    second.unmount()

    setup({ categories: [] })
    expect(screen.getByText('ยังไม่มีหมวด')).toBeInTheDocument()
  })
})

/* ------------------------------------------------------------------ */
describe('<TaskItem />', () => {
  const category = makeCategory({ id: 2, name: 'งาน' })

  function setup(task = makeTask(), overrides: Partial<Parameters<typeof TaskItem>[0]> = {}) {
    const props = {
      task,
      category,
      categories: [category],
      onToggle: vi.fn(),
      onSave: vi.fn(async () => {}),
      onDelete: vi.fn(),
      ...overrides,
    }
    render(
      <ul>
        <TaskItem {...props} />
      </ul>,
    )
    return props
  }

  it('renders title, description, priority, due date and category', () => {
    setup(makeTask({ dueDate: '2999-01-01' }))
    expect(screen.getByText('Write weekly report')).toBeInTheDocument()
    expect(screen.getByText('Send to team lead')).toBeInTheDocument()
    expect(screen.getByText('สูง')).toBeInTheDocument()
    expect(screen.getByText('งาน')).toBeInTheDocument()
    expect(screen.queryByText('(เลยกำหนด)')).not.toBeInTheDocument()
  })

  it('marks an unfinished task with a past due date as overdue', () => {
    setup(makeTask({ dueDate: '2000-01-01', isCompleted: false }))
    expect(screen.getByText('(เลยกำหนด)')).toBeInTheDocument()
    expect(screen.getByRole('listitem')).toHaveClass('is-overdue')
  })

  it('does not mark a task due today as overdue', () => {
    setup(makeTask({ dueDate: todayLocal() }))
    expect(screen.queryByText('(เลยกำหนด)')).not.toBeInTheDocument()
  })

  it('calls onToggle when the checkbox is clicked', async () => {
    const task = makeTask()
    const { onToggle } = setup(task)
    await userEvent.click(screen.getByRole('checkbox', { name: `ทำเสร็จ: ${task.title}` }))
    expect(onToggle).toHaveBeenCalledWith(task)
  })

  it('calls onDelete with the task', async () => {
    const task = makeTask()
    const { onDelete } = setup(task)
    await userEvent.click(screen.getByRole('button', { name: `ลบ: ${task.title}` }))
    expect(onDelete).toHaveBeenCalledWith(task)
  })

  it('edits via the edit button, saves and leaves edit mode', async () => {
    const task = makeTask()
    const { onSave } = setup(task)
    await userEvent.click(screen.getByRole('button', { name: `แก้ไข: ${task.title}` }))

    const title = screen.getByLabelText('ชื่องาน')
    await userEvent.clear(title)
    await userEvent.type(title, 'Updated')
    await userEvent.click(screen.getByRole('button', { name: 'บันทึก' }))

    expect(onSave).toHaveBeenCalledWith(task, expect.objectContaining({ title: 'Updated' }))
    // back to view mode (the parent passes the updated task as a new prop)
    await waitFor(() => expect(screen.queryByLabelText('ชื่องาน')).not.toBeInTheDocument())
    expect(screen.getByText(task.title)).toBeInTheDocument()
  })

  it('enters edit mode on double click and stays in edit mode when save fails', async () => {
    const task = makeTask()
    const onSave = vi.fn(async () => {
      throw new ApiError(404, 'TASK_NOT_FOUND', 'Task with id 1 not found')
    })
    setup(task, { onSave })
    await userEvent.dblClick(screen.getByText(task.title))
    await userEvent.click(screen.getByRole('button', { name: 'บันทึก' }))
    expect(onSave).toHaveBeenCalled()
    expect(screen.getByLabelText('ชื่องาน')).toBeInTheDocument()
  })

  it('renders a task without category, description or due date', () => {
    setup(makeTask({ description: null, dueDate: null, categoryId: null }), { category: null })
    expect(screen.queryByText('Send to team lead')).not.toBeInTheDocument()
    expect(screen.queryByText('งาน')).not.toBeInTheDocument()
  })
})

/* ------------------------------------------------------------------ */
describe('<TaskFilterBar />', () => {
  const categories = [makeCategory({ id: 2, name: 'งาน' })]

  it('emits status changes', async () => {
    const onChange = vi.fn()
    render(<TaskFilterBar value={EMPTY_FILTER} categories={categories} onChange={onChange} />)
    await userEvent.click(screen.getByRole('button', { name: 'เสร็จแล้ว' }))
    expect(onChange).toHaveBeenCalledWith({ ...EMPTY_FILTER, status: 'completed' })
  })

  it('marks the active status with aria-pressed', () => {
    render(<TaskFilterBar value={{ ...EMPTY_FILTER, status: 'active' }} categories={categories} onChange={vi.fn()} />)
    expect(screen.getByRole('button', { name: 'ยังไม่เสร็จ' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'ทั้งหมด' })).toHaveAttribute('aria-pressed', 'false')
  })

  it('emits search, priority and category changes', async () => {
    const onChange = vi.fn()
    render(<TaskFilterBar value={EMPTY_FILTER} categories={categories} onChange={onChange} />)

    await userEvent.type(screen.getByRole('searchbox'), 'a')
    expect(onChange).toHaveBeenLastCalledWith({ ...EMPTY_FILTER, search: 'a' })

    await userEvent.selectOptions(screen.getByLabelText('กรองตามความสำคัญ'), 'high')
    expect(onChange).toHaveBeenLastCalledWith({ ...EMPTY_FILTER, priority: 'high' })

    await userEvent.selectOptions(screen.getByLabelText('กรองตามหมวดหมู่'), '2')
    expect(onChange).toHaveBeenLastCalledWith({ ...EMPTY_FILTER, categoryId: '2' })
  })

  it('shows "clear filters" only when filtered and resets to the empty filter', async () => {
    const onChange = vi.fn()
    const { rerender } = render(<TaskFilterBar value={EMPTY_FILTER} categories={categories} onChange={onChange} />)
    expect(screen.queryByRole('button', { name: 'ล้างตัวกรอง' })).not.toBeInTheDocument()

    rerender(<TaskFilterBar value={{ ...EMPTY_FILTER, search: 'x' }} categories={categories} onChange={onChange} />)
    await userEvent.click(screen.getByRole('button', { name: 'ล้างตัวกรอง' }))
    expect(onChange).toHaveBeenCalledWith(EMPTY_FILTER)
  })

  it('limits search to 100 characters (API limit)', () => {
    render(<TaskFilterBar value={EMPTY_FILTER} categories={categories} onChange={vi.fn()} />)
    expect(screen.getByRole('searchbox')).toHaveAttribute('maxLength', '100')
  })
})

/* ------------------------------------------------------------------ */
describe('<TaskList />', () => {
  const base = {
    categories: [makeCategory({ id: 2, name: 'งาน' })],
    loading: false,
    error: null,
    hasFilter: false,
    onRetry: vi.fn(),
    onToggle: vi.fn(),
    onSave: vi.fn(async () => {}),
    onDelete: vi.fn(),
  }

  it('shows loading when there are no tasks yet', () => {
    render(<TaskList {...base} tasks={[]} loading />)
    expect(screen.getByText('กำลังโหลด…')).toBeInTheDocument()
  })

  it('shows the error with a retry button', async () => {
    const onRetry = vi.fn()
    render(<TaskList {...base} tasks={[]} error={new Error('โหลดไม่ได้')} onRetry={onRetry} />)
    expect(screen.getByRole('alert')).toHaveTextContent('โหลดไม่ได้')
    await userEvent.click(screen.getByRole('button', { name: 'ลองใหม่' }))
    expect(onRetry).toHaveBeenCalled()
  })

  it('shows different empty messages with and without filters', () => {
    const { rerender } = render(<TaskList {...base} tasks={[]} />)
    expect(screen.getByText('ยังไม่มีงาน — เพิ่มงานแรกได้เลย')).toBeInTheDocument()
    rerender(<TaskList {...base} tasks={[]} hasFilter />)
    expect(screen.getByText('ไม่พบงานที่ตรงกับตัวกรอง')).toBeInTheDocument()
  })

  it('keeps showing tasks while reloading and resolves each category by id', () => {
    const tasks = [makeTask({ id: 1, categoryId: 2 }), makeTask({ id: 2, title: 'No category', categoryId: null })]
    render(<TaskList {...base} tasks={tasks} loading />)
    const list = screen.getByRole('list')
    expect(list).toHaveAttribute('aria-busy', 'true')
    const items = within(list).getAllByRole('listitem')
    expect(items).toHaveLength(2)
    expect(within(items[0]!).getByText('งาน')).toBeInTheDocument()
    expect(within(items[1]!).queryByText('งาน')).not.toBeInTheDocument()
  })

  it('treats an unknown categoryId as no category', () => {
    render(<TaskList {...base} tasks={[makeTask({ categoryId: 999 })]} />)
    expect(screen.queryByText('งาน')).not.toBeInTheDocument()
  })
})

/* ------------------------------------------------------------------ */
describe('<ConfirmDialog />', () => {
  it('focuses the cancel button when opened', () => {
    render(<ConfirmDialog title="ลบงานนี้?" message="m" onConfirm={vi.fn(async () => {})} onCancel={vi.fn()} />)
    expect(screen.getByRole('button', { name: 'ยกเลิก' })).toHaveFocus()
    expect(screen.getByRole('alertdialog')).toHaveAccessibleName('ลบงานนี้?')
  })

  it('cancels with the button, Escape and a backdrop click, but not a click inside', async () => {
    const onCancel = vi.fn()
    const { container } = render(
      <ConfirmDialog title="t" message="m" onConfirm={vi.fn(async () => {})} onCancel={onCancel} />,
    )
    await userEvent.click(screen.getByRole('button', { name: 'ยกเลิก' }))
    await userEvent.keyboard('{Escape}')
    await userEvent.click(screen.getByText('m'))
    expect(onCancel).toHaveBeenCalledTimes(2)
    await userEvent.click(container.querySelector('.modal-backdrop')!)
    expect(onCancel).toHaveBeenCalledTimes(3)
  })

  it('disables both buttons while confirming', async () => {
    let finish!: () => void
    const onConfirm = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)))
    render(<ConfirmDialog title="t" message="m" onConfirm={onConfirm} onCancel={vi.fn()} />)

    await userEvent.click(screen.getByRole('button', { name: 'ลบ' }))
    expect(screen.getByRole('button', { name: 'กำลังลบ…' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'ยกเลิก' })).toBeDisabled()
    finish()
    await waitFor(() => expect(screen.getByRole('button', { name: 'ลบ' })).toBeEnabled())
  })
})

/* ------------------------------------------------------------------ */
describe('<ToastStack />', () => {
  it('uses role=alert for errors and role=status for success, and dismisses', async () => {
    const onDismiss = vi.fn()
    render(
      <ToastStack
        toasts={[
          { id: 1, kind: 'success', text: 'เพิ่มงานแล้ว' },
          { id: 2, kind: 'error', text: 'ผิดพลาด' },
        ]}
        onDismiss={onDismiss}
      />,
    )
    expect(screen.getByRole('status')).toHaveTextContent('เพิ่มงานแล้ว')
    expect(screen.getByRole('alert')).toHaveTextContent('ผิดพลาด')
    await userEvent.click(screen.getAllByRole('button', { name: 'ปิดการแจ้งเตือน' })[1]!)
    expect(onDismiss).toHaveBeenCalledWith(2)
  })
})
