import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { ApiError } from '../src/api/client'
import { TaskForm } from '../src/components/TaskForm'
import { makeCategory, makeTask } from './helpers'

describe('<TaskForm />', () => {
  it('does not submit an empty title and shows an error', async () => {
    const onSubmit = vi.fn(async () => {})
    render(<TaskForm categories={[]} submitLabel="เพิ่มงาน" onSubmit={onSubmit} />)

    await userEvent.type(screen.getByLabelText('ชื่องาน'), '   ')
    await userEvent.click(screen.getByRole('button', { name: 'เพิ่มงาน' }))

    expect(onSubmit).not.toHaveBeenCalled()
    expect(screen.getByRole('alert')).toHaveTextContent('กรุณากรอกชื่องาน')
  })

  it('submits trimmed values with nulls for empty optional fields, then resets', async () => {
    const onSubmit = vi.fn(async () => {})
    render(<TaskForm categories={[makeCategory()]} submitLabel="เพิ่มงาน" onSubmit={onSubmit} />)

    const title = screen.getByLabelText('ชื่องาน')
    await userEvent.type(title, '  ซื้อของ  ')
    await userEvent.click(screen.getByRole('button', { name: 'เพิ่มงาน' }))

    expect(onSubmit).toHaveBeenCalledWith({
      title: 'ซื้อของ',
      description: null,
      priority: 'medium',
      dueDate: null,
      categoryId: null,
    })
    expect(title).toHaveValue('')
  })

  it('sends selected category id as number', async () => {
    const onSubmit = vi.fn(async () => {})
    render(<TaskForm categories={[makeCategory({ id: 7, name: 'บ้าน' })]} submitLabel="เพิ่มงาน" onSubmit={onSubmit} />)

    await userEvent.type(screen.getByLabelText('ชื่องาน'), 'ล้างจาน')
    await userEvent.click(screen.getByRole('button', { name: 'ตัวเลือกเพิ่มเติม' }))
    await userEvent.selectOptions(screen.getByLabelText('หมวดหมู่'), 'บ้าน')
    await userEvent.selectOptions(screen.getByLabelText('ความสำคัญ'), 'high')
    await userEvent.click(screen.getByRole('button', { name: 'เพิ่มงาน' }))

    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ categoryId: 7, priority: 'high' }))
  })

  it('shows server field errors under the matching field', async () => {
    const onSubmit = vi.fn(async () => {
      throw new ApiError(400, 'VALIDATION_ERROR', 'Request validation failed', [
        { field: 'categoryId', message: 'categoryId does not exist' },
      ])
    })
    render(<TaskForm categories={[makeCategory()]} submitLabel="เพิ่มงาน" onSubmit={onSubmit} />)

    await userEvent.type(screen.getByLabelText('ชื่องาน'), 'งานใหม่')
    await userEvent.click(screen.getByRole('button', { name: 'เพิ่มงาน' }))

    // ช่องหมวดถูกซ่อนอยู่ -> ฟอร์มต้องเปิดตัวเลือกเพิ่มเติมให้เห็น error
    expect(await screen.findByText('categoryId does not exist')).toBeInTheDocument()
    expect(screen.getByLabelText('หมวดหมู่')).toBeInTheDocument()
    expect(screen.getByLabelText('ชื่องาน')).toHaveValue('งานใหม่') // ไม่ล้างค่าเมื่อ error
  })

  it('edit mode is prefilled and Escape cancels', async () => {
    const onCancel = vi.fn()
    render(<TaskForm categories={[makeCategory()]} initial={makeTask()} submitLabel="บันทึก" onSubmit={vi.fn()} onCancel={onCancel} />)

    expect(screen.getByLabelText('ชื่องาน')).toHaveValue('Write weekly report')
    expect(screen.getByLabelText('รายละเอียด')).toHaveValue('Send to team lead')
    expect(screen.getByLabelText('วันครบกำหนด')).toHaveValue('2026-11-07')

    await userEvent.keyboard('{Escape}')
    expect(onCancel).toHaveBeenCalled()
  })
})
