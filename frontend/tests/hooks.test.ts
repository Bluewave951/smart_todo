import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useDebouncedValue } from '../src/hooks/useDebouncedValue'
import { useToast } from '../src/hooks/useToast'

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
})

describe('useDebouncedValue', () => {
  it('returns the initial value immediately', () => {
    const { result } = renderHook(() => useDebouncedValue('a', 300))
    expect(result.current).toBe('a')
  })

  it('updates only after the delay', () => {
    const { result, rerender } = renderHook(({ v }) => useDebouncedValue(v, 300), { initialProps: { v: 'a' } })
    rerender({ v: 'ab' })
    act(() => vi.advanceTimersByTime(299))
    expect(result.current).toBe('a')
    act(() => vi.advanceTimersByTime(1))
    expect(result.current).toBe('ab')
  })

  it('restarts the timer on every change (only the last value wins)', () => {
    const { result, rerender } = renderHook(({ v }) => useDebouncedValue(v, 300), { initialProps: { v: 'a' } })
    rerender({ v: 'ab' })
    act(() => vi.advanceTimersByTime(200))
    rerender({ v: 'abc' })
    act(() => vi.advanceTimersByTime(200))
    expect(result.current).toBe('a')
    act(() => vi.advanceTimersByTime(100))
    expect(result.current).toBe('abc')
  })
})

describe('useToast', () => {
  it('shows toasts with unique ids', () => {
    const { result } = renderHook(() => useToast())
    act(() => {
      result.current.show('success', 'เพิ่มงานแล้ว')
      result.current.show('error', 'ผิดพลาด')
    })
    expect(result.current.toasts).toEqual([
      { id: 1, kind: 'success', text: 'เพิ่มงานแล้ว' },
      { id: 2, kind: 'error', text: 'ผิดพลาด' },
    ])
  })

  it('dismisses a toast automatically after 3.5 seconds', () => {
    const { result } = renderHook(() => useToast())
    act(() => result.current.show('success', 'x'))
    act(() => vi.advanceTimersByTime(3499))
    expect(result.current.toasts).toHaveLength(1)
    act(() => vi.advanceTimersByTime(1))
    expect(result.current.toasts).toHaveLength(0)
  })

  it('dismiss removes only the given toast and clears its timer', () => {
    const { result } = renderHook(() => useToast())
    act(() => {
      result.current.show('success', 'a')
      result.current.show('success', 'b')
    })
    act(() => result.current.dismiss(1))
    expect(result.current.toasts.map((t) => t.text)).toEqual(['b'])
    expect(vi.getTimerCount()).toBe(1)
  })

  it('clears pending timers on unmount', () => {
    const { result, unmount } = renderHook(() => useToast())
    act(() => result.current.show('success', 'a'))
    unmount()
    expect(vi.getTimerCount()).toBe(0)
  })
})
