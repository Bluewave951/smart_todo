import { useCallback, useEffect, useRef, useState } from 'react'

export type ToastKind = 'success' | 'error'

export interface ToastMessage {
  id: number
  kind: ToastKind
  text: string
}

/** แจ้งเตือนสั้น ๆ ที่หายไปเองหลัง 3.5 วินาที */
export function useToast() {
  const [toasts, setToasts] = useState<ToastMessage[]>([])
  const nextId = useRef(1)
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>())

  const dismiss = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id))
    clearTimeout(timers.current.get(id))
    timers.current.delete(id)
  }, [])

  const show = useCallback(
    (kind: ToastKind, text: string) => {
      const id = nextId.current++
      setToasts((prev) => [...prev, { id, kind, text }])
      timers.current.set(id, setTimeout(() => dismiss(id), 3500))
    },
    [dismiss],
  )

  useEffect(() => {
    const map = timers.current
    return () => map.forEach(clearTimeout)
  }, [])

  return { toasts, show, dismiss }
}
