import { AppError } from '../errors/app-error.ts';
import type { CategoryRepository } from '../repositories/category.repository.ts';
import type { Category, CategoryInput } from '../types/category.types.ts';

/** Business logic layer - no HTTP and no SQL here. Turns "not found" into 404. */
export interface CategoryService {
  listCategories(): Promise<Category[]>;
  getCategory(id: number): Promise<Category>;
  createCategory(input: CategoryInput): Promise<Category>;
  updateCategory(id: number, input: CategoryInput): Promise<Category>;
  deleteCategory(id: number): Promise<void>;
}

export function createCategoryService(repository: CategoryRepository): CategoryService {
  return {
    async listCategories() {
      return repository.findAll();
    },

    async getCategory(id) {
      const category = await repository.findById(id);
      if (!category) throw AppError.categoryNotFound(id);
      return category;
    },

    async createCategory(input) {
      return repository.create(input);
    },

    async updateCategory(id, input) {
      const category = await repository.update(id, input);
      if (!category) throw AppError.categoryNotFound(id);
      return category;
    },

    async deleteCategory(id) {
      const deleted = await repository.delete(id);
      if (!deleted) throw AppError.categoryNotFound(id);
    },
  };
}
