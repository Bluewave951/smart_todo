import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { createApp } from '../app.ts';
import type { LogFn } from '../middlewares/logger.middleware.ts';
import type { DbPing } from '../routes/testdb.routes.ts';
import type { CategoryService } from '../services/category.service.ts';
import type { TaskService } from '../services/task.service.ts';

const notMocked = (name: string) => async (): Promise<never> => {
  throw new Error(`${name} was called but not mocked`);
};

/** Service whose methods all fail unless a test overrides them. */
export function createFakeTaskService(overrides: Partial<TaskService> = {}): TaskService {
  return {
    listTasks: notMocked('TaskService.listTasks'),
    getTask: notMocked('TaskService.getTask'),
    createTask: notMocked('TaskService.createTask'),
    updateTask: notMocked('TaskService.updateTask'),
    deleteTask: notMocked('TaskService.deleteTask'),
    ...overrides,
  };
}

/** Service whose methods all fail unless a test overrides them. */
export function createFakeCategoryService(overrides: Partial<CategoryService> = {}): CategoryService {
  return {
    listCategories: notMocked('CategoryService.listCategories'),
    getCategory: notMocked('CategoryService.getCategory'),
    createCategory: notMocked('CategoryService.createCategory'),
    updateCategory: notMocked('CategoryService.updateCategory'),
    deleteCategory: notMocked('CategoryService.deleteCategory'),
    ...overrides,
  };
}

export interface TestServerOptions {
  categoryService?: CategoryService;
  dbPing?: DbPing;
  log?: LogFn;
}

/** Start the app on a random free port; returns base URL and a close function. */
export async function startTestServer(taskService: TaskService, options: TestServerOptions = {}) {
  const categoryService = options.categoryService ?? createFakeCategoryService();
  const server: Server = createApp({
    taskService,
    categoryService,
    dbPing: options.dbPing,
    log: options.log,
  }).listen(0);
  await new Promise<void>((resolve) => server.once('listening', () => resolve()));
  const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const close = () => new Promise<void>((resolve) => server.close(() => resolve()));
  return { baseUrl, close };
}
