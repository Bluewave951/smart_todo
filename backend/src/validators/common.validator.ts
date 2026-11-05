import { AppError } from '../errors/app-error.ts';
import type { ErrorDetail } from '../errors/app-error.ts';

export const INT_MAX = 2_147_483_647; // SQL Server INT

/* Field-level helpers shared by every validator:
   push errors into `details`, return the parsed value (or undefined). */

/** Positive SQL Server INT given as a string (path / query): "1".."2147483647", no leading zero. */
export function checkIdString(raw: unknown, field: string, details: ErrorDetail[]): number | undefined {
  if (typeof raw === 'string' && /^[1-9]\d*$/.test(raw)) {
    const id = Number(raw);
    if (id <= INT_MAX) return id;
  }
  details.push({ field, message: `${field} must be a positive integer` });
  return undefined;
}

/** Body must be a plain JSON object; returns undefined (and records an error) otherwise. */
export function checkBodyObject(body: unknown, details: ErrorDetail[]): Record<string, unknown> | undefined {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    details.push({ field: 'body', message: 'body must be a JSON object' });
    return undefined;
  }
  return body as Record<string, unknown>;
}

export function checkUnknownFields(
  body: Record<string, unknown>,
  allowed: ReadonlySet<string>,
  details: ErrorDetail[],
): void {
  for (const key of Object.keys(body)) {
    if (!allowed.has(key)) details.push({ field: key, message: `${key} is not allowed` });
  }
}

/** Required string, trimmed, length 1..max. */
export function checkRequiredText(
  raw: unknown,
  field: string,
  max: number,
  details: ErrorDetail[],
): string | undefined {
  if (raw === undefined) {
    details.push({ field, message: `${field} is required` });
    return undefined;
  }
  if (typeof raw !== 'string') {
    details.push({ field, message: `${field} must be a string` });
    return undefined;
  }
  const value = raw.trim();
  if (value.length < 1 || value.length > max) {
    details.push({ field, message: `${field} must be 1-${max} characters` });
    return undefined;
  }
  return value;
}

/** :id path parameter for GET / PUT / DELETE. */
export function parseIdParam(raw: unknown): number {
  const details: ErrorDetail[] = [];
  const id = checkIdString(raw, 'id', details);
  if (id === undefined) throw AppError.validation(details);
  return id;
}
