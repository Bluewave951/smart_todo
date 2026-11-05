/** SQL Server error numbers we translate into client errors. */
export const SQL_FOREIGN_KEY_VIOLATION = 547; // also used for CHECK violations
export const SQL_UNIQUE_VIOLATION = [2627, 2601] as const;

/**
 * true when `err` is a SQL Server error with one of `numbers` that mentions `constraint`.
 * mssql's RequestError exposes `number`; the message names the violated constraint.
 */
export function isConstraintViolation(err: unknown, numbers: readonly number[], constraint: string): boolean {
  if (typeof err !== 'object' || err === null) return false;
  const { number, message } = err as { number?: unknown; message?: unknown };
  return (
    typeof number === 'number' &&
    numbers.includes(number) &&
    typeof message === 'string' &&
    message.includes(constraint)
  );
}
