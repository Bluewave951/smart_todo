import { AppError } from '../errors/app-error.ts';
import type { ErrorDetail } from '../errors/app-error.ts';
import type { CategoryInput } from '../types/category.types.ts';
import { checkBodyObject, checkIdString, checkRequiredText, checkUnknownFields } from './common.validator.ts';

export { parseIdParam } from './common.validator.ts';

const NAME_MAX_LENGTH = 100;
const ALLOWED_FIELDS = new Set(['name', 'color']);

/** Optional: undefined / null -> null; otherwise "#RRGGBB" (stored upper-case). */
function checkColor(raw: unknown, details: ErrorDetail[]): string | null | undefined {
  if (raw === undefined || raw === null) return null;
  if (typeof raw === 'string' && /^#[0-9A-Fa-f]{6}$/.test(raw)) return raw.toUpperCase();
  details.push({ field: 'color', message: 'color must be a hex colour like #1E88E5 or null' });
  return undefined;
}

function checkCategoryFields(body: unknown, details: ErrorDetail[]): CategoryInput | undefined {
  const obj = checkBodyObject(body, details);
  if (!obj) return undefined;

  checkUnknownFields(obj, ALLOWED_FIELDS, details);
  const name = checkRequiredText(obj.name, 'name', NAME_MAX_LENGTH, details);
  const color = checkColor(obj.color, details);
  if (name === undefined || color === undefined) return undefined;
  return { name, color };
}

/** POST /api/categories body: `name` (required, trimmed 1-100) and optional `color`. */
export function parseCategoryBody(body: unknown): CategoryInput {
  const details: ErrorDetail[] = [];
  const input = checkCategoryFields(body, details);
  if (details.length > 0 || input === undefined) throw AppError.validation(details);
  return input;
}

/** PUT /api/categories/:id - full replace; omitting color sets it to null. */
export function parseCategoryUpdateRequest(rawId: unknown, body: unknown): { id: number; input: CategoryInput } {
  const details: ErrorDetail[] = [];
  const id = checkIdString(rawId, 'id', details);
  const input = checkCategoryFields(body, details);
  if (details.length > 0 || id === undefined || input === undefined) throw AppError.validation(details);
  return { id, input };
}
