import { useEffect, useState } from 'react'

/** คืนค่าที่หน่วงไว้ delay ms — ใช้กับช่องค้นหาเพื่อไม่ยิง API ทุกตัวอักษร */
export function useDebouncedValue<T>(value: T, delay = 300): T {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay)
    return () => clearTimeout(timer)
  }, [value, delay])
  return debounced
}
