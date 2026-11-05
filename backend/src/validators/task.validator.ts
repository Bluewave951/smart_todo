import { AppError } from '../errors/app-error.ts';
import type { ErrorDetail } from '../errors/app-error.ts';
import { DEFAULT_PRIORITY, PRIORITIES } from '../types/task.types.ts';
import type { CreateTaskInput, Priority, TaskListFilter, UpdateTaskInput } from '../types/task.types.ts';
import {
  INT_MAX,
  checkBodyObject,
  checkIdString,
  checkRequiredText,
  checkUnknownFields,
} from './common.validator.ts';

export { parseIdParam } from './common.validator.ts';

const SEARCH_MAX_LENGTH = 100;
const TITLE_MAX_LENGTH = 200;
const DESCRIPTION_MAX_LENGTH = 1000;
const PRIORITY_MESSAGE = `priority must be one of: ${PRIORITIES.join(', ')}`;

const CREATE_ALLOWED_FIELDS = new Set(['title', 'description', 'priority', 'dueDate', 'categoryId']);
const UPDATE_ALLOWED_FIELDS = new Set([...CREATE_ALLOWED_FIELDS, 'isCompleted']);

/* ------------------------------------------------------------------ */
/* Field-level helpers: push errors into `details`, return parsed value */
/* ------------------------------------------------------------------ */

/** Optional: undefined / null / blank -> null; otherwise trimmed string up to 1000 chars. */
function checkDescription(raw: unknown, details: ErrorDetail[]): string | null | undefined {
  if (raw === undefined || raw === null) return null;
  if (typeof raw !== 'string') {
    details.push({ field: 'description', message: 'description must be a string or null' });
    return undefined;
  }
  const description = raw.trim();
  if (description.length > DESCRIPTION_MAX_LENGTH) {
    details.push({
      field: 'description',
      message: `description must be at most ${DESCRIPTION_MAX_LENGTH} characters`,
    });
    return undefined;
  }
  return description.length === 0 ? null : description;
}

function checkIsCompleted(raw: unknown, details: ErrorDetail[]): boolean | undefined {
  if (raw === undefined) {
    details.push({ field: 'isCompleted', message: 'isCompleted is required' });
    return undefined;
  }
  if (typeof raw !== 'boolean') {
    details.push({ field: 'isCompleted', message: 'isCompleted must be a boolean' });
    return undefined;
  }
  return raw;
}

function isPriority(raw: unknown): raw is Priority {
  return typeof raw === 'string' && (PRIORITIES as readonly string[]).includes(raw);
}

/** Optional: omitted -> 'medium'. Exact lower-case value only (no null). */
function checkPriority(raw: unknown, details: ErrorDetail[]): Priority | undefined {
  if (raw === undefined) return DEFAULT_PRIORITY;
  if (isPriority(raw)) return raw;
  details.push({ field: 'priority', message: PRIORITY_MESSAGE });
  return undefined;
}

/** true when `value` is "YYYY-MM-DD" and a real calendar date (rejects 2026-02-30). */
export function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/** Optional: undefined / null -> null; otherwise a "YYYY-MM-DD" calendar date. */
function checkDueDate(raw: unknown, details: ErrorDetail[]): string | null | undefined {
  if (raw === undefined || raw === null) return null;
  if (typeof raw === 'string' && isIsoDate(raw)) return raw;
  details.push({ field: 'dueDate', message: 'dueDate must be a date in YYYY-MM-DD format or null' });
  return undefined;
}

/** Optional: undefined / null -> null; otherwise a positive integer (existence checked by the DB FK). */
function checkCategoryId(raw: unknown, details: ErrorDetail[]): number | null | undefined {
  if (raw === undefined || raw === null) return null;
  if (typeof raw === 'number' && Number.isInteger(raw) && raw >= 1 && raw <= INT_MAX) return raw;
  details.push({ field: 'categoryId', message: 'categoryId must be a positive integer or null' });
  return undefined;
}

/** Fields shared by POST and PUT; returns undefined if any of them is invalid. */
function checkTaskFields(obj: Record<string, unknown>, details: ErrorDetail[]): CreateTaskInput | undefined {
  const title = checkRequiredText(obj.title, 'title', TITLE_MAX_LENGTH, details);
  const description = checkDescription(obj.description, details);
  const priority = checkPriority(obj.priority, details);
  const dueDate = checkDueDate(obj.dueDate, details);
  const categoryId = checkCategoryId(obj.categoryId, details);

  if (
    title === undefined ||
    description === undefined ||
    priority === undefined ||
    dueDate === undefined ||
    categoryId === undefined
  ) {
    return undefined;
  }
  return { title, description, priority, dueDate, categoryId };
}

/* ------------------------------------------------------------------ */
/* Public parsers - each throws AppError(400) listing every problem     */
/* ------------------------------------------------------------------ */

/** GET /api/tasks query string (API_DESIGN.md 4.1). */
export function parseListQuery(query: Record<string, unknown>): TaskListFilter {
  const details: ErrorDetail[] = [];
  const filter: TaskListFilter = {};

  const isCompleted = query.isCompleted;
  if (isCompleted !== undefined) {
    if (isCompleted === 'true') filter.isCompleted = true;
    else if (isCompleted === 'false') filter.isCompleted = false;
    else details.push({ field: 'isCompleted', message: "isCompleted must be 'true' or 'false'" });
  }

  const search = query.search;
  if (search !== undefined) {
    if (typeof search !== 'string') {
      details.push({ field: 'search', message: 'search must be a single string' });
    } else {
      const trimmed = search.trim();
      if (trimmed.length > SEARCH_MAX_LENGTH) {
        details.push({ field: 'search', message: `search must be at most ${SEARCH_MAX_LENGTH} characters` });
      } else if (trimmed.length > 0) {
        filter.search = trimmed;
      }
    }
  }

  if (query.priority !== undefined) {
    if (isPriority(query.priority)) filter.priority = query.priority;
    else details.push({ field: 'priority', message: PRIORITY_MESSAGE });
  }

  if (query.categoryId !== undefined) {
    const categoryId = checkIdString(query.categoryId, 'categoryId', details);
    if (categoryId !== undefined) filter.categoryId = categoryId;
  }

  if (details.length > 0) throw AppError.validation(details);
  return filter;
}

/**
 * POST /api/tasks body: `title` (required, trimmed 1-200) plus optional
 * `description`, `priority`, `dueDate`, `categoryId`. Any other field (including isCompleted) -> 400.
 */
export function parseCreateBody(body: unknown): CreateTaskInput {
  const details: ErrorDetail[] = [];
  const obj = checkBodyObject(body, details);
  if (!obj) throw AppError.validation(details);

  checkUnknownFields(obj, CREATE_ALLOWED_FIELDS, details);
  const input = checkTaskFields(obj, details);

  if (details.length > 0 || input === undefined) throw AppError.validation(details);
  return input;
}

/**
 * PUT /api/tasks/:id - validates id AND body together so the client sees
 * every problem in one response. title and isCompleted are required;
 * omitted optional fields are reset (description/dueDate/categoryId -> null, priority -> 'medium').
 */
export function parseUpdateRequest(rawId: unknown, body: unknown): { id: number; input: UpdateTaskInput } {
  const details: ErrorDetail[] = [];
  const id = checkIdString(rawId, 'id', details);
  const obj = checkBodyObject(body, details);

  let fields: CreateTaskInput | undefined;
  let isCompleted: boolean | undefined;
  if (obj) {
    checkUnknownFields(obj, UPDATE_ALLOWED_FIELDS, details);
    fields = checkTaskFields(obj, details);
    isCompleted = checkIsCompleted(obj.isCompleted, details);
  }

  if (details.length > 0 || id === undefined || fields === undefined || isCompleted === undefined) {
    throw AppError.validation(details);
  }
  return { id, input: { ...fields, isCompleted } };
}
