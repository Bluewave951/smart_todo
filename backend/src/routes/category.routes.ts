import { Router } from 'express';
import type { CategoryController } from '../controllers/category.controller.ts';
import { methodNotAllowed, requireJson } from '../middlewares/http.middleware.ts';

/** Mounted at /api/categories. Express 5 forwards rejected promises to the error handler. */
export function createCategoryRouter(controller: CategoryController): Router {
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
