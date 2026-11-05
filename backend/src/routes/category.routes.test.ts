import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { AppError } from '../errors/app-error.ts';
import type { CategoryService } from '../services/category.service.ts';
import { createFakeCategoryService, createFakeTaskService, startTestServer } from '../test-utils/test-server.ts';
import type { Category } from '../types/category.types.ts';

interface ErrorBody {
  success: false;
  error: { code: string; message: string; details?: { field: string; message: string }[] };
}

const sample: Category = {
  id: 2,
  name: 'งาน',
  color: '#1E88E5',
  createdAt: '2026-11-04T00:00:00.000Z',
  updatedAt: '2026-11-04T00:00:00.000Z',
};

/** One server for all tests; each test swaps in the behaviour it needs. */
let current: CategoryService = createFakeCategoryService();
let calls: { method: string; args: unknown[] }[] = [];
const proxy: CategoryService = {
  listCategories: (...a) => (calls.push({ method: 'list', args: a }), current.listCategories(...a)),
  getCategory: (...a) => (calls.push({ method: 'get', args: a }), current.getCategory(...a)),
  createCategory: (...a) => (calls.push({ method: 'create', args: a }), current.createCategory(...a)),
  updateCategory: (...a) => (calls.push({ method: 'update', args: a }), current.updateCategory(...a)),
  deleteCategory: (...a) => (calls.push({ method: 'delete', args: a }), current.deleteCategory(...a)),
};

let baseUrl: string;
let close: () => Promise<void>;
before(async () => {
  ({ baseUrl, close } = await startTestServer(createFakeTaskService(), { categoryService: proxy }));
});
after(() => close());
beforeEach(() => {
  current = createFakeCategoryService();
  calls = [];
});

function sendJson(method: string, path: string, body: unknown) {
  return fetch(`${baseUrl}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

const fieldsOf = (body: ErrorBody) => (body.error.details ?? []).map((d) => d.field).sort();

describe('GET /api/categories', () => {
  it('returns 200 with data and meta.total', async () => {
    current = createFakeCategoryService({ listCategories: async () => [sample] });
    const res = await fetch(`${baseUrl}/api/categories`);
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { success: true, data: [sample], meta: { total: 1 } });
  });
});

describe('GET /api/categories/:id', () => {
  it('returns 200 with the category', async () => {
    current = createFakeCategoryService({ getCategory: async () => sample });
    const res = await fetch(`${baseUrl}/api/categories/2`);
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { success: true, data: sample });
    assert.deepEqual(calls[0]?.args, [2]);
  });

  it('returns 400 for an invalid id', async () => {
    const res = await fetch(`${baseUrl}/api/categories/abc`);
    assert.equal(res.status, 400);
    assert.equal(calls.length, 0);
  });

  it('returns 404 CATEGORY_NOT_FOUND', async () => {
    current = createFakeCategoryService({
      getCategory: async (id) => Promise.reject(AppError.categoryNotFound(id)),
    });
    const res = await fetch(`${baseUrl}/api/categories/99`);
    assert.equal(res.status, 404);
    assert.deepEqual(await res.json(), {
      success: false,
      error: { code: 'CATEGORY_NOT_FOUND', message: 'Category with id 99 not found' },
    });
  });
});

describe('POST /api/categories', () => {
  it('returns 201 with Location, trims name and upper-cases color', async () => {
    current = createFakeCategoryService({ createCategory: async () => sample });
    const res = await sendJson('POST', '/api/categories', { name: '  งาน  ', color: '#1e88e5' });
    assert.equal(res.status, 201);
    assert.equal(res.headers.get('location'), '/api/categories/2');
    assert.deepEqual(calls[0]?.args, [{ name: 'งาน', color: '#1E88E5' }]);
  });

  it('stores omitted color as null', async () => {
    current = createFakeCategoryService({ createCategory: async () => sample });
    await sendJson('POST', '/api/categories', { name: 'x' });
    assert.deepEqual(calls[0]?.args, [{ name: 'x', color: null }]);
  });

  it('returns 400 listing every invalid field', async () => {
    const res = await sendJson('POST', '/api/categories', { name: '  ', color: 'blue', id: 1 });
    assert.equal(res.status, 400);
    assert.deepEqual(fieldsOf((await res.json()) as ErrorBody), ['color', 'id', 'name']);
    assert.equal(calls.length, 0);
  });

  it('returns 400 when name is longer than 100 characters', async () => {
    const res = await sendJson('POST', '/api/categories', { name: 'x'.repeat(101) });
    const body = (await res.json()) as ErrorBody;
    assert.deepEqual(body.error.details, [{ field: 'name', message: 'name must be 1-100 characters' }]);
  });

  it('returns 400 when body is an array', async () => {
    const res = await sendJson('POST', '/api/categories', [{ name: 'x' }]);
    assert.equal(res.status, 400);
    assert.deepEqual(fieldsOf((await res.json()) as ErrorBody), ['body']);
  });

  it('returns 409 CATEGORY_NAME_TAKEN for a duplicate name', async () => {
    current = createFakeCategoryService({
      createCategory: async () => Promise.reject(AppError.categoryNameTaken()),
    });
    const res = await sendJson('POST', '/api/categories', { name: 'งาน' });
    assert.equal(res.status, 409);
    assert.equal(((await res.json()) as ErrorBody).error.code, 'CATEGORY_NAME_TAKEN');
  });

  it('returns 415 without JSON Content-Type', async () => {
    const res = await fetch(`${baseUrl}/api/categories`, { method: 'POST', body: 'name=x' });
    assert.equal(res.status, 415);
  });
});

describe('PUT /api/categories/:id', () => {
  it('returns 200 and sets color to null when omitted (full replace)', async () => {
    current = createFakeCategoryService({ updateCategory: async () => sample });
    const res = await sendJson('PUT', '/api/categories/2', { name: 'Work' });
    assert.equal(res.status, 200);
    assert.deepEqual(calls[0]?.args, [2, { name: 'Work', color: null }]);
  });

  it('reports invalid id and invalid body together', async () => {
    const res = await sendJson('PUT', '/api/categories/0', { color: '#12345' });
    assert.equal(res.status, 400);
    assert.deepEqual(fieldsOf((await res.json()) as ErrorBody), ['color', 'id', 'name']);
  });

  it('returns 404 when the category does not exist', async () => {
    current = createFakeCategoryService({
      updateCategory: async (id) => Promise.reject(AppError.categoryNotFound(id)),
    });
    const res = await sendJson('PUT', '/api/categories/99', { name: 'x' });
    assert.equal(res.status, 404);
  });
});

describe('DELETE /api/categories/:id', () => {
  it('returns 204 with no body', async () => {
    current = createFakeCategoryService({ deleteCategory: async () => {} });
    const res = await fetch(`${baseUrl}/api/categories/2`, { method: 'DELETE' });
    assert.equal(res.status, 204);
    assert.equal(await res.text(), '');
    assert.deepEqual(calls[0]?.args, [2]);
  });

  it('returns 404 when the category does not exist', async () => {
    current = createFakeCategoryService({
      deleteCategory: async (id) => Promise.reject(AppError.categoryNotFound(id)),
    });
    const res = await fetch(`${baseUrl}/api/categories/99`, { method: 'DELETE' });
    assert.equal(res.status, 404);
  });
});

describe('Unsupported methods on /api/categories', () => {
  it('returns 405 with Allow header', async () => {
    const list = await fetch(`${baseUrl}/api/categories`, { method: 'DELETE' });
    assert.equal(list.status, 405);
    assert.equal(list.headers.get('allow'), 'GET, POST');

    const item = await fetch(`${baseUrl}/api/categories/2`, { method: 'PATCH' });
    assert.equal(item.status, 405);
    assert.equal(item.headers.get('allow'), 'GET, PUT, DELETE');
  });
});
