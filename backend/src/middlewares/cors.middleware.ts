import type { NextFunction, Request, RequestHandler, Response } from 'express';

const ALLOWED_METHODS = 'GET, POST, PUT, PATCH, DELETE, OPTIONS';
const ALLOWED_HEADERS = 'Content-Type';

/**
 * Parse CORS_ORIGINS ("https://a.com, https://b.com") into a list of exact origins.
 * Empty / missing -> [] (CORS disabled: same-origin only, e.g. Vite proxy in dev).
 */
export function parseCorsOrigins(raw: string | undefined = process.env.CORS_ORIGINS): string[] {
  if (!raw) return [];
  return raw
    .split(',')
    .map((origin) => origin.trim().replace(/\/$/, ''))
    .filter((origin) => origin.length > 0);
}

/**
 * Minimal CORS for an allow-list of exact origins (no wildcard, no credentials).
 * Needed when the frontend is hosted on another domain (Azure Static Web Apps -> App Service).
 */
export function cors(allowedOrigins: string[]): RequestHandler {
  const allowed = new Set(allowedOrigins);

  return (req: Request, res: Response, next: NextFunction) => {
    const origin = req.headers.origin;
    if (origin && allowed.has(origin)) {
      res.vary('Origin');
      res.set('Access-Control-Allow-Origin', origin);

      if (req.method === 'OPTIONS') {
        res
          .set('Access-Control-Allow-Methods', ALLOWED_METHODS)
          .set('Access-Control-Allow-Headers', ALLOWED_HEADERS)
          .set('Access-Control-Max-Age', '600')
          .status(204)
          .end();
        return;
      }
    }
    next();
  };
}
