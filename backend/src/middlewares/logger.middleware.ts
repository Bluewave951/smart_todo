import type { NextFunction, Request, RequestHandler, Response } from 'express';

/** Where log lines go. console.log in production, a spy in tests. */
export type LogFn = (line: string) => void;

/**
 * Log one line per request after the response is sent:
 *   GET /api/tasks?search=abc 200 12.3ms
 * Uses the 'finish' event so the final status code (incl. errors) is known.
 */
export function requestLogger(log: LogFn = console.log): RequestHandler {
  return (req: Request, res: Response, next: NextFunction) => {
    const start = process.hrtime.bigint();

    res.on('finish', () => {
      const ms = Number(process.hrtime.bigint() - start) / 1_000_000;
      log(`${req.method} ${req.originalUrl} ${res.statusCode} ${ms.toFixed(1)}ms`);
    });

    next();
  };
}
