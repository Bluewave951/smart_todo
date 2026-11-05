import type { ApiFailure, ApiSuccess, FieldError } from '../types/api'

/** ข้อผิดพลาดจาก API (หรือเครือข่าย) ในรูปแบบเดียวกันทั้งแอป */
export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly details: FieldError[]

  constructor(status: number, code: string, message: string, details: FieldError[] = []) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.details = details
  }

  /** แปลง details เป็น { field: message } ไว้แสดงใต้ช่องในฟอร์ม */
  fieldErrors(): Record<string, string> {
    const result: Record<string, string> = {}
    for (const d of this.details) result[d.field] ??= d.message
    return result
  }
}

export const API_BASE_URL: string = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '')

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE'
  body?: unknown
  signal?: AbortSignal
}

export function isAbortError(err: unknown): boolean {
  return err instanceof DOMException && err.name === 'AbortError'
}

/**
 * เรียก API แล้วคืน envelope ที่สำเร็จ (`{ success, data, meta }`)
 * - ใส่ Content-Type: application/json เมื่อมี body (ไม่งั้น API ตอบ 415)
 * - 204 No Content -> คืน undefined
 * - status ไม่ใช่ 2xx -> throw ApiError(code, message, details) จาก body ของ API
 * - เชื่อมต่อไม่ได้ -> throw ApiError(0, 'NETWORK_ERROR')
 */
export async function request<T>(path: string, options: RequestOptions = {}): Promise<ApiSuccess<T> | undefined> {
  const { method = 'GET', body, signal } = options
  const headers: Record<string, string> = { Accept: 'application/json' }
  const init: RequestInit = { method, signal, headers }
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json'
    init.body = JSON.stringify(body)
  }

  let res: Response
  try {
    res = await fetch(`${API_BASE_URL}${path}`, init)
  } catch (err) {
    if (isAbortError(err)) throw err
    throw new ApiError(0, 'NETWORK_ERROR', 'เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาตรวจสอบว่า backend ทำงานอยู่')
  }

  if (res.status === 204) return undefined

  const payload: unknown = await res.json().catch(() => null)

  if (!res.ok) {
    const error = (payload as Partial<ApiFailure> | null)?.error
    // proxy ของ Vite ตอบ 502/504 (ไม่มี body ของ API) เมื่อ backend ไม่ได้รัน
    if (!error && (res.status === 502 || res.status === 503 || res.status === 504)) {
      throw new ApiError(res.status, 'NETWORK_ERROR', 'เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาตรวจสอบว่า backend ทำงานอยู่')
    }
    throw new ApiError(
      res.status,
      error?.code ?? 'HTTP_ERROR',
      error?.message ?? `Request failed with status ${res.status}`,
      error?.details ?? [],
    )
  }

  return payload as ApiSuccess<T>
}

/** ใช้กับ endpoint ที่ต้องมี data เสมอ (GET / POST / PUT) */
export async function requestData<T>(path: string, options?: RequestOptions): Promise<T> {
  const envelope = await request<T>(path, options)
  if (!envelope) throw new ApiError(500, 'EMPTY_RESPONSE', 'Server returned no data')
  return envelope.data
}
