import { Search } from 'lucide-react'
import { PRIORITIES } from '../types/api'
import type { Category, Priority } from '../types/api'
import { EMPTY_FILTER, STATUS_LABEL } from '../utils/filter'
import type { FilterState, StatusFilter } from '../utils/filter'
import { PRIORITY_LABEL } from '../utils/task'

interface TaskFilterBarProps {
  value: FilterState
  categories: Category[]
  onChange: (next: FilterState) => void
}

export function TaskFilterBar({ value, categories, onChange }: TaskFilterBarProps) {
  const set = <K extends keyof FilterState>(key: K, v: FilterState[K]) => onChange({ ...value, [key]: v })
  const isFiltered =
    value.status !== EMPTY_FILTER.status || value.search !== '' || value.priority !== '' || value.categoryId !== ''

  return (
    <div className="filter-bar">
      <div className="segmented" role="group" aria-label="กรองตามสถานะ">
        {(Object.keys(STATUS_LABEL) as StatusFilter[]).map((s) => (
          <button
            key={s}
            type="button"
            className={value.status === s ? 'active' : ''}
            aria-pressed={value.status === s}
            onClick={() => set('status', s)}
          >
            {STATUS_LABEL[s]}
          </button>
        ))}
      </div>

      <div className="filter-controls">
        <label className="search">
          <Search size={16} aria-hidden="true" />
          <span className="sr-only">ค้นหาชื่องาน</span>
          <input
            type="search"
            value={value.search}
            maxLength={100}
            placeholder="ค้นหาชื่องาน…"
            onChange={(e) => set('search', e.target.value)}
          />
        </label>

        <label>
          <span className="sr-only">กรองตามความสำคัญ</span>
          <select value={value.priority} onChange={(e) => set('priority', e.target.value as Priority | '')}>
            <option value="">ทุกความสำคัญ</option>
            {PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {PRIORITY_LABEL[p]}
              </option>
            ))}
          </select>
        </label>

        <label>
          <span className="sr-only">กรองตามหมวดหมู่</span>
          <select value={value.categoryId} onChange={(e) => set('categoryId', e.target.value)}>
            <option value="">ทุกหมวด</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>

        {isFiltered && (
          <button type="button" className="btn ghost" onClick={() => onChange(EMPTY_FILTER)}>
            ล้างตัวกรอง
          </button>
        )}
      </div>
    </div>
  )
}
