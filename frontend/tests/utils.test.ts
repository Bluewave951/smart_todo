import { describe, expect, it } from 'vitest'
import { EMPTY_FILTER, toApiFilter } from '../src/utils/filter'
import { blankToNull, buildUpdateBody, formatDueDate, isOverdue, todayLocal } from '../src/utils/task'
import { makeTask } from './helpers'

describe('buildUpdateBody()', () => {
  it('copies every field of the task (PUT is a full replace)', () => {
    const task = makeTask()
    expect(buildUpdateBody(task)).toEqual({
      title: task.title,
      isCompleted: task.isCompleted,
      description: task.description,
      priority: task.priority,
      dueDate: task.dueDate,
      categoryId: task.categoryId,
    })
  })

  it('overrides only the given fields', () => {
    const task = makeTask({ priority: 'low', categoryId: 5 })
    const body = buildUpdateBody(task, { title: 'new', isCompleted: true })
    expect(body).toMatchObject({ title: 'new', isCompleted: true, priority: 'low', categoryId: 5 })
  })

  it('keeps explicit nulls from changes', () => {
    const body = buildUpdateBody(makeTask(), { dueDate: null, categoryId: null })
    expect(body.dueDate).toBeNull()
    expect(body.categoryId).toBeNull()
  })

  it('does not send id / createdAt / updatedAt', () => {
    const body = buildUpdateBody(makeTask())
    expect(body).not.toHaveProperty('id')
    expect(body).not.toHaveProperty('createdAt')
    expect(body).not.toHaveProperty('updatedAt')
  })
})

describe('todayLocal()', () => {
  it('formats the local calendar date as YYYY-MM-DD with zero padding', () => {
    expect(todayLocal(new Date(2026, 0, 5, 12, 0))).toBe('2026-01-05')
  })

  it('uses local time, not UTC (00:30 local is still the same local day)', () => {
    expect(todayLocal(new Date(2026, 10, 4, 0, 30))).toBe('2026-11-04')
    expect(todayLocal(new Date(2026, 10, 4, 23, 59))).toBe('2026-11-04')
  })
})

describe('isOverdue()', () => {
  const today = '2026-11-04'

  it('is true for an unfinished task due before today', () => {
    expect(isOverdue(makeTask({ dueDate: '2026-11-03', isCompleted: false }), today)).toBe(true)
  })

  it('is false when due today or later', () => {
    expect(isOverdue(makeTask({ dueDate: today }), today)).toBe(false)
    expect(isOverdue(makeTask({ dueDate: '2026-11-05' }), today)).toBe(false)
  })

  it('is false when the task is completed', () => {
    expect(isOverdue(makeTask({ dueDate: '2026-01-01', isCompleted: true }), today)).toBe(false)
  })

  it('is false when there is no due date', () => {
    expect(isOverdue(makeTask({ dueDate: null }), today)).toBe(false)
  })

  it('compares across month and year boundaries', () => {
    expect(isOverdue(makeTask({ dueDate: '2025-12-31' }), '2026-01-01')).toBe(true)
  })
})

describe('formatDueDate()', () => {
  it('formats in Thai (Buddhist year) without shifting the day', () => {
    expect(formatDueDate('2026-11-07')).toBe('7 พ.ย. 2569')
    expect(formatDueDate('2026-01-01')).toBe('1 ม.ค. 2569')
    expect(formatDueDate('2026-12-31')).toBe('31 ธ.ค. 2569')
  })
})

describe('blankToNull()', () => {
  it('returns null for empty or whitespace-only strings', () => {
    expect(blankToNull('')).toBeNull()
    expect(blankToNull('   \n\t')).toBeNull()
  })

  it('returns the trimmed value otherwise', () => {
    expect(blankToNull('  ซื้อของ  ')).toBe('ซื้อของ')
  })
})

describe('toApiFilter()', () => {
  it('is empty for the default filter', () => {
    expect(toApiFilter(EMPTY_FILTER)).toEqual({})
  })

  it('maps status to isCompleted', () => {
    expect(toApiFilter({ ...EMPTY_FILTER, status: 'active' })).toEqual({ isCompleted: false })
    expect(toApiFilter({ ...EMPTY_FILTER, status: 'completed' })).toEqual({ isCompleted: true })
  })

  it('trims search and drops whitespace-only search', () => {
    expect(toApiFilter({ ...EMPTY_FILTER, search: '  รายงาน ' })).toEqual({ search: 'รายงาน' })
    expect(toApiFilter({ ...EMPTY_FILTER, search: '   ' })).toEqual({})
  })

  it('converts categoryId from string to number and passes priority', () => {
    expect(toApiFilter({ ...EMPTY_FILTER, priority: 'high', categoryId: '12' })).toEqual({
      priority: 'high',
      categoryId: 12,
    })
  })
})
