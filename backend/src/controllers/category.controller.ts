import type { Request, Response } from 'express';
import type { CategoryService } from '../services/category.service.ts';
import {
  parseCategoryBody,
  parseCategoryUpdateRequest,
  parseIdParam,
} from '../validators/category.validator.ts';

/** HTTP layer - parse/validate request, call service, shape response. */
export function createCategoryController(service: CategoryService) {
  return {
    // GET /api/categories
    async list(_req: Request, res: Response): Promise<void> {
      const categories = await service.listCategories();
      res.status(200).json({ success: true, data: categories, meta: { total: categories.length } });
    },

    // GET /api/categories/:id
    async getById(req: Request, res: Response): Promise<void> {
      const id = parseIdParam(req.params.id);
      const category = await service.getCategory(id);
      res.status(200).json({ success: true, data: category });
    },

    // POST /api/categories
    async create(req: Request, res: Response): Promise<void> {
      const input = parseCategoryBody(req.body);
      const category = await service.createCategory(input);
      res.status(201).location(`/api/categories/${category.id}`).json({ success: true, data: category });
    },

    // PUT /api/categories/:id
    async update(req: Request, res: Response): Promise<void> {
      const { id, input } = parseCategoryUpdateRequest(req.params.id, req.body);
      const category = await service.updateCategory(id, input);
      res.status(200).json({ success: true, data: category });
    },

    // DELETE /api/categories/:id - tasks in it get categoryId = null
    async remove(req: Request, res: Response): Promise<void> {
      const id = parseIdParam(req.params.id);
      await service.deleteCategory(id);
      res.status(204).end();
    },
  };
}

export type CategoryController = ReturnType<typeof createCategoryController>;
