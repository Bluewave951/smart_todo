import { createApp } from './app.ts';
import { createPoolProvider, loadDbConfig } from './config/db.ts';
import { readPort } from './config/port.ts';
import { parseCorsOrigins } from './middlewares/cors.middleware.ts';
import { createDbPing } from './routes/testdb.routes.ts';
import { createMssqlCategoryRepository } from './repositories/category.repository.ts';
import { createMssqlTaskRepository } from './repositories/task.repository.ts';
import { createCategoryService } from './services/category.service.ts';
import { createTaskService } from './services/task.service.ts';

const port = readPort();

// Wire dependencies: pool -> repositories -> services -> app
// Fails fast if DB_* variables are missing; connects lazily on first query.
const { getPool, closePool } = createPoolProvider(loadDbConfig());
const taskService = createTaskService(createMssqlTaskRepository(getPool));
const categoryService = createCategoryService(createMssqlCategoryRepository(getPool));
const app = createApp({
  taskService,
  categoryService,
  dbPing: createDbPing(getPool),
  log: console.log,
  corsOrigins: parseCorsOrigins(),
});

const server = app.listen(port, (error?: Error) => {
  if (error) {
    console.error(`Failed to start server: ${error.message}`);
    process.exit(1);
  }
  console.log(`Smart Todo API listening on http://localhost:${port}`);
});

// Graceful shutdown (Ctrl+C locally, SIGTERM from Docker / Kubernetes)
function shutdown(signal: NodeJS.Signals): void {
  console.log(`${signal} received, closing server...`);
  server.close(async () => {
    await closePool();
    console.log('Server closed');
    process.exit(0);
  });
  // Force exit if connections do not close in time
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
