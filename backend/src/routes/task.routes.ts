import { Router } from 'express';
import type { TaskController } from '../controllers/task.controller.ts';
import { methodNotAllowed, requireJson } from '../middlewares/http.middleware.ts';

/** Mounted at /api/tasks. Express 5 forwards rejected promises to the error handler. */
export function createTaskRouter(controller: TaskController): Router {
  const router = Router();

  router
    .route('/')
    .get(controller.list)
    .post(requireJson, controller.create)
    .all(methodNotAllowed(['GET', 'POST']));

  router
    .route('/:id')
    .get(controller.getById)
    .put(requireJson, controller.update)
    .delete(controller.remove)
    .all(methodNotAllowed(['GET', 'PUT', 'DELETE']));

  return router;
}
