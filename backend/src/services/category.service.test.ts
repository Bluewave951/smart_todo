import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { AppError } from '../errors/app-error.ts';
import type { CategoryRepository } from '../repositories/category.repository.ts';
import type { Category } from '../types/category.types.ts';
import { createCategoryService } from './category.service.ts';

const category: Category = {
  id: 1,
  name: 'งาน',
  color: null,
  createdAt: '2026-11-04T00:00:00.000Z',
  updatedAt: '2026-11-04T00:00:00.000Z',
};

function repo(overrides: Partial<CategoryRepository>): CategoryRepository {
  const fail = async (): Promise<never> => {
    throw new Error('not mocked');
  };
  return { findAll: fail, findById: fail, create: fail, update: fail, delete: fail, ...overrides };
}

function isNotFound(id: number) {
  return (err: unknown) =>
    err instanceof AppError && err.status === 404 && err.code === 'CATEGORY_NOT_FOUND' && err.message.includes(String(id));
}

describe('CategoryService', () => {
  it('listCategories returns what the repository returns', async () => {
    const service = createCategoryService(repo({ findAll: async () => [category] }));
    assert.deepEqual(await service.listCategories(), [category]);
  });

  it('updateCategory returns the updated category when found', async () => {
    let received: unknown[] = [];
    const service = createCategoryService(repo({ update: async (...args) => ((received = args), category) }));
    assert.deepEqual(await service.updateCategory(1, { name: 'งาน', color: '#FFFFFF' }), category);
    assert.deepEqual(received, [1, { name: 'งาน', color: '#FFFFFF' }]);
  });

  it('deleteCategory resolves when a row was deleted', async () => {
    const service = createCategoryService(repo({ delete: async () => true }));
    await service.deleteCategory(1);
  });

  it('getCategory returns the category when found', async () => {
    const service = createCategoryService(repo({ findById: async () => category }));
    assert.deepEqual(await service.getCategory(1), category);
  });

  it('createCategory passes input to the repository', async () => {
    let received: unknown;
    const service = createCategoryService(repo({ create: async (input) => ((received = input), category) }));
    await service.createCategory({ name: 'งาน', color: null });
    assert.deepEqual(received, { name: 'งาน', color: null });
  });

  it('throws 404 when getCategory / updateCategory / deleteCategory find nothing', async () => {
    const service = createCategoryService(
      repo({ findById: async () => null, update: async () => null, delete: async () => false }),
    );
    await assert.rejects(service.getCategory(3), isNotFound(3));
    await assert.rejects(service.updateCategory(4, { name: 'x', color: null }), isNotFound(4));
    await assert.rejects(service.deleteCategory(5), isNotFound(5));
  });
});
