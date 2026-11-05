import type { NextFunction, Request, RequestHandler, Response } from 'express';

/** 415 when a request with a body is not sent as application/json. */
export function requireJson(req: Request, res: Response, next: NextFunction): void {
  if (req.is('application/json')) {
    next();
    return;
  }
  res.status(415).json({
    success: false,
    error: {
      code: 'UNSUPPORTED_MEDIA_TYPE',
      message: 'Content-Type must be application/json',
    },
  });
}

/** 405 for methods a route does not support; sets the Allow header. */
export function methodNotAllowed(allowed: string[]): RequestHandler {
  const allowHeader = allowed.join(', ');
  return (req: Request, res: Response) => {
    res.set('Allow', allowHeader).status(405).json({
      success: false,
      error: {
        code: 'METHOD_NOT_ALLOWED',
        message: `Method ${req.method} is not allowed. Allowed: ${allowHeader}`,
      },
    });
  };
}
