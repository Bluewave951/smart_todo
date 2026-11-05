import { useCallback, useEffect, useState } from 'react'
import { categoriesApi } from '../api/categories.api'
import { isAbortError } from '../api/client'
import type { Category, CategoryBody } from '../types/api'

/** API เรียงหมวดตาม name, id — ฝั่ง frontend เรียงแบบเดียวกันหลังเพิ่ม/แก้ */
function sortCategories(list: Category[]): Category[] {
  return [...list].sort((a, b) => a.name.localeCompare(b.name, 'th') || a.id - b.id)
}

interface CategoriesState {
  loaded: boolean
  categories: Category[]
  error: Error | null
}

async function fetchCategories(signal?: AbortSignal): Promise<Partial<CategoriesState> | null> {
  try {
    return { loaded: true, categories: await categoriesApi.list(signal), error: null }
  } catch (err) {
    if (isAbortError(err)) return null
    return { loaded: true, error: err instanceof Error ? err : new Error(String(err)) }
  }
}

export function useCategories() {
  const [state, setState] = useState<CategoriesState>({ loaded: false, categories: [], error: null })

  useEffect(() => {
    const controller = new AbortController()
    fetchCategories(controller.signal).then((next) => {
      if (next) setState((s) => ({ ...s, ...next }))
    })
    return () => controller.abort()
  }, [])

  const refetch = useCallback(async () => {
    const next = await fetchCategories()
    if (next) setState((s) => ({ ...s, ...next }))
  }, [])

  const setCategories = useCallback((update: (prev: Category[]) => Category[]) => {
    setState((s) => ({ ...s, categories: update(s.categories) }))
  }, [])

  const createCategory = useCallback(
    async (body: CategoryBody) => {
      const created = await categoriesApi.create(body)
      setCategories((prev) => sortCategories([...prev, created]))
      return created
    },
    [setCategories],
  )

  const updateCategory = useCallback(
    async (id: number, body: CategoryBody) => {
      const updated = await categoriesApi.update(id, body)
      setCategories((prev) => sortCategories(prev.map((c) => (c.id === id ? updated : c))))
      return updated
    },
    [setCategories],
  )

  const deleteCategory = useCallback(
    async (id: number) => {
      try {
        await categoriesApi.remove(id)
        setCategories((prev) => prev.filter((c) => c.id !== id))
      } catch (err) {
        await refetch() // เช่น 404 = ถูกลบไปแล้ว -> ซิงก์รายการใหม่
        throw err
      }
    },
    [refetch, setCategories],
  )

  return {
    categories: state.categories,
    loading: !state.loaded,
    error: state.error,
    refetch,
    createCategory,
    updateCategory,
    deleteCategory,
  }
}
