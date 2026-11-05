import { Router } from 'express';
import type { Request, Response } from 'express';
import type { GetPool } from '../config/db.ts';

/** Runs a trivial query; resolves when the database answers, rejects otherwise. */
export type DbPing = () => Promise<void>;

/** Build a DbPing that executes `SELECT 1` on the shared pool. */
export function createDbPing(getPool: GetPool): DbPing {
  return async () => {
    const pool = await getPool();
    await pool.request().query('SELECT 1 AS ok');
  };
}

/**
 * Database connectivity probe: GET /testdb
 * 200 { status: "ok", database: "connected", latencyMs }
 * 503 { status: "error", database: "unreachable" }
 * Error details are logged server-side only (never sent to the client).
 */
export function createTestDbRouter(ping: DbPing): Router {
  const router = Router();

  router.get('/testdb', async (_req: Request, res: Response) => {
    res.set('Cache-Control', 'no-store');
    const started = Date.now();
    try {
      await ping();
      res.status(200).json({ status: 'ok', database: 'connected', latencyMs: Date.now() - started });
    } catch (err) {
      console.error('[testdb] connection failed:', err instanceof Error ? err.message : err);
      res.status(503).json({ status: 'error', database: 'unreachable' });
    }
  });

  return router;
}
