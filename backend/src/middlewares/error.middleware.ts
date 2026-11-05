import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../errors/app-error.ts';

/** 404 - registered after all routes, runs only when no route matched. */
export function notFoundHandler(req: Request, res: Response): void {
  res.status(404).json({
    success: false,
    error: {
      code: 'ROUTE_NOT_FOUND',
      message: `Route ${req.method} ${req.originalUrl} not found`,
    },
  });
}

/**
 * Central error handler - Express recognizes it by the 4 parameters.
 * - AppError        -> its own status / code (thrown by validators and services)
 * - invalid JSON    -> 400 INVALID_JSON
 * - body > limit    -> 413 PAYLOAD_TOO_LARGE
 * - anything else   -> 500, logged internally; SQL / stack details never reach the client
 */
export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof AppError) {
    res.status(err.status).json({
      success: false,
      error: {
        code: err.code,
        message: err.message,
        ...(err.details ? { details: err.details } : {}),
      },
    });
    return;
  }

  const bodyError = BODY_PARSER_ERRORS.get(bodyParserErrorType(err) ?? '');
  if (bodyError) {
    res.status(bodyError.status).json({
      success: false,
      error: { code: bodyError.code, message: bodyError.message },
    });
    return;
  }

  console.error('[error]', err instanceof Error ? err.message : err);
  res.status(500).json({
    success: false,
    error: { code: 'INTERNAL_ERROR', message: 'Internal server error' },
  });
}

/** express.json() (body-parser) errors that are the client's fault, keyed by err.type. */
const BODY_PARSER_ERRORS = new Map<string, { status: number; code: string; message: string }>([
  ['entity.parse.failed', { status: 400, code: 'INVALID_JSON', message: 'Request body is not valid JSON' }],
  ['entity.too.large', { status: 413, code: 'PAYLOAD_TOO_LARGE', message: 'Request body is too large' }],
]);

function bodyParserErrorType(err: unknown): string | undefined {
  if (typeof err !== 'object' || err === null || !('type' in err)) return undefined;
  const { type } = err as { type: unknown };
  return typeof type === 'string' ? type : undefined;
}
