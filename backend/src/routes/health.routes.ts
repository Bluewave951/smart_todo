import { Router } from 'express';
import type { Request, Response } from 'express';

/**
 * Liveness probe for Docker / Azure App Service / load balancers.
 * Mounted at the app root (not under /api) and returns a fixed body only:
 * no env values, versions, hostnames or database details are exposed.
 */
export const healthRouter = Router();

healthRouter.get('/health', (_req: Request, res: Response) => {
  res.set('Cache-Control', 'no-store');
  res.status(200).json({ status: 'ok' });
});
