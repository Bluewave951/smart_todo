import express from 'express';
import type { Express } from 'express';
import { createCategoryController } from './controllers/category.controller.ts';
import { createTaskController } from './controllers/task.controller.ts';
import { cors } from './middlewares/cors.middleware.ts';
import { errorHandler, notFoundHandler } from './middlewares/error.middleware.ts';
import { requestLogger } from './middlewares/logger.middleware.ts';
import type { LogFn } from './middlewares/logger.middleware.ts';
import { createCategoryRouter } from './routes/category.routes.ts';
import { healthRouter } from './routes/health.routes.ts';
import { createTaskRouter } from './routes/task.routes.ts';
import { createTestDbRouter } from './routes/testdb.routes.ts';
import type { DbPing } from './routes/testdb.routes.ts';
import type { CategoryService } from './services/category.service.ts';
import type { TaskService } from './services/task.service.ts';

export interface AppDependencies {
  taskService: TaskService;
  categoryService: CategoryService;
  /** Optional DB connectivity check exposed at GET /testdb */
  dbPing?: DbPing;
  /** Optional request logger output; omitted in tests to keep output quiet */
  log?: LogFn;
  /** Exact origins allowed to call the API cross-origin (empty = same-origin only) */
  corsOrigins?: string[];
}

/**
 * Build the Express application (no network listening here).
 * Dependencies are injected so tests can pass a fake service without SQL Server.
 *
 * Request flow: middleware -> route -> controller -> service -> repository -> DB
 */
export function createApp(deps: AppDependencies): Express {
  const app = express();

  app.disable('x-powered-by');

  // 1) Middlewares that run for every request
  if (deps.log) app.use(requestLogger(deps.log));
  if (deps.corsOrigins?.length) app.use(cors(deps.corsOrigins));
  app.use(express.json({ limit: '100kb' }));

  // 2) Operational endpoints (outside /api, not part of the API contract)
  app.use(healthRouter);
  if (deps.dbPing) app.use(createTestDbRouter(deps.dbPing));

  // 3) API routes
  app.use('/api/tasks', createTaskRouter(createTaskController(deps.taskService)));
  app.use('/api/categories', createCategoryRouter(createCategoryController(deps.categoryService)));

  // 4) Fallbacks - must be registered last
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
