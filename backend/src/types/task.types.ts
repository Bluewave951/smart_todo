export const PRIORITIES = ['high', 'medium', 'low'] as const;
export type Priority = (typeof PRIORITIES)[number];
export const DEFAULT_PRIORITY: Priority = 'medium';

/** Row shape returned by SQL Server (snake_case, matches dbo.tasks). */
export interface TaskRow {
  id: number;
  title: string;
  description: string | null;
  is_completed: boolean;
  priority: Priority;
  due_date: Date | null; // DATE column -> JS Date at 00:00 UTC (useUTC: true)
  category_id: number | null;
  created_at: Date;
  updated_at: Date;
}

/** Task shape exposed by the API (camelCase, see API_DESIGN.md). */
export interface Task {
  id: number;
  title: string;
  description: string | null;
  isCompleted: boolean;
  priority: Priority;
  dueDate: string | null; // "YYYY-MM-DD"
  categoryId: number | null;
  createdAt: string; // ISO 8601 UTC
  updatedAt: string; // ISO 8601 UTC
}

/** Validated filters for GET /api/tasks. */
export interface TaskListFilter {
  isCompleted?: boolean;
  search?: string;
  priority?: Priority;
  categoryId?: number;
}

/**
 * Validated body of POST /api/tasks.
 * is_completed, created_at, updated_at come from DB defaults.
 */
export interface CreateTaskInput {
  title: string;
  description: string | null; // omitted / blank -> null
  priority: Priority; // omitted -> 'medium'
  dueDate: string | null; // "YYYY-MM-DD"; omitted -> null
  categoryId: number | null; // omitted -> null
}

/** Validated body of PUT /api/tasks/:id (full replace: omitted optional fields reset to defaults). */
export interface UpdateTaskInput extends CreateTaskInput {
  isCompleted: boolean;
}
