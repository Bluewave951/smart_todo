import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { AppError } from '../errors/app-error.ts';
import type { TaskService } from '../services/task.service.ts';
import { createFakeTaskService, startTestServer } from '../test-utils/test-server.ts';
import type { Task } from '../types/task.types.ts';

interface ErrorBody {
  success: false;
  error: { code: string; message: string; details?: { field: string; message: string }[] };
}

const sampleTask: Task = {
  id: 5,
  title: 'Write weekly report',
  description: null,
  isCompleted: false,
  priority: 'medium',
  dueDate: null,
  categoryId: null,
  createdAt: '2026-11-03T09:00:00.000Z',
  updatedAt: '2026-11-03T09:00:00.000Z',
};

/**
 * One server for all tests; each test swaps in the service behaviour it needs.
 * `calls` records what the controller passed to the service.
 */
/** Values the validator fills in when optional fields are omitted. */
const DEFAULTS = { priority: 'medium', dueDate: null, categoryId: null } as const;

let current: TaskService = createFakeTaskService();
let calls: { method: string; args: unknown[] }[] = [];

const proxyService: TaskService = {
  listTasks: (...args) => (calls.push({ method: 'listTasks', args }), current.listTasks(...args)),
  getTask: (...args) => (calls.push({ method: 'getTask', args }), current.getTask(...args)),
  createTask: (...args) => (calls.push({ method: 'createTask', args }), current.createTask(...args)),
  updateTask: (...args) => (calls.push({ method: 'updateTask', args }), current.updateTask(...args)),
  deleteTask: (...args) => (calls.push({ method: 'deleteTask', args }), current.deleteTask(...args)),
};

let baseUrl: string;
let close: () => Promise<void>;

before(async () => {
  ({ baseUrl, close } = await startTestServer(proxyService));
});
after(() => close());
beforeEach(() => {
  current = createFakeTaskService();
  calls = [];
});

function sendJson(method: string, path: string, body: unknown) {
  return fetch(`${baseUrl}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

function fieldsOf(body: ErrorBody): string[] {
  return (body.error.details ?? []).map((d) => d.field);
}

/* ------------------------------------------------------------------ */

describe('GET /api/tasks', () => {
  it('returns 200 with data: [] when there are no tasks', async () => {
    current = createFakeTaskService({ listTasks: async () => [] });
    const res = await fetch(`${baseUrl}/api/tasks`);

    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { success: true, data: [], meta: { total: 0 } });
    assert.deepEqual(calls[0]?.args, [{}]);
  });

  it('returns tasks in the order given by the service', async () => {
    const older = { ...sampleTask, id: 1, createdAt: '2026-11-01T00:00:00.000Z' };
    current = createFakeTaskService({ listTasks: async () => [sampleTask, older] });

    const res = await fetch(`${baseUrl}/api/tasks`);
    assert.deepEqual(await res.json(), { success: true, data: [sampleTask, older], meta: { total: 2 } });
  });

  it('passes validated filters to the service', async () => {
    current = createFakeTaskService({ listTasks: async () => [] });
    await fetch(`${baseUrl}/api/tasks?isCompleted=false&search=%20report%20`);
    assert.deepEqual(calls[0]?.args, [{ isCompleted: false, search: 'report' }]);
  });

  it('returns 400 listing every invalid query field', async () => {
    const res = await fetch(`${baseUrl}/api/tasks?isCompleted=yes&search=${'x'.repeat(101)}`);
    const body = (await res.json()) as ErrorBody;

    assert.equal(res.status, 400);
    assert.equal(body.error.code, 'VALIDATION_ERROR');
    assert.deepEqual(fieldsOf(body), ['isCompleted', 'search']);
    assert.equal(calls.length, 0, 'service must not be called');
  });

  it('returns 400 when search is sent more than once (array)', async () => {
    const res = await fetch(`${baseUrl}/api/tasks?search=a&search=b`);
    const body = (await res.json()) as ErrorBody;
    assert.equal(res.status, 400);
    assert.deepEqual(body.error.details, [{ field: 'search', message: 'search must be a single string' }]);
    assert.equal(calls.length, 0);
  });

  it('passes SQL-looking search text through as plain data', async () => {
    current = createFakeTaskService({ listTasks: async () => [] });
    const injection = "' OR 1=1; DROP TABLE dbo.tasks; --";
    const res = await fetch(`${baseUrl}/api/tasks?search=${encodeURIComponent(injection)}`);
    assert.equal(res.status, 200);
    assert.deepEqual(calls[0]?.args, [{ search: injection }]);
  });

  it('returns 500 without leaking database error details', async () => {
    current = createFakeTaskService({
      listTasks: async () => {
        throw new Error('Login failed for user sa on server 10.0.0.5');
      },
    });
    const originalError = console.error;
    console.error = () => {};
    try {
      const res = await fetch(`${baseUrl}/api/tasks`);
      const text = await res.text();
      assert.equal(res.status, 500);
      assert.deepEqual(JSON.parse(text), {
        success: false,
        error: { code: 'INTERNAL_ERROR', message: 'Internal server error' },
      });
      assert.equal(text.includes('Login failed'), false);
    } finally {
      console.error = originalError;
    }
  });
});

describe('GET /api/tasks/:id', () => {
  it('returns 200 with the task', async () => {
    current = createFakeTaskService({ getTask: async () => sampleTask });
    const res = await fetch(`${baseUrl}/api/tasks/5`);

    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { success: true, data: sampleTask });
    assert.deepEqual(calls[0]?.args, [5]);
  });

  for (const badId of ['abc', '0', '-1', '1.5', '2147483648', '01']) {
    it(`returns 400 for id "${badId}"`, async () => {
      const res = await fetch(`${baseUrl}/api/tasks/${badId}`);
      const body = (await res.json()) as ErrorBody;
      assert.equal(res.status, 400);
      assert.deepEqual(fieldsOf(body), ['id']);
      assert.equal(calls.length, 0);
    });
  }

  it('returns 404 TASK_NOT_FOUND', async () => {
    current = createFakeTaskService({ getTask: async (id) => Promise.reject(AppError.taskNotFound(id)) });
    const res = await fetch(`${baseUrl}/api/tasks/99`);
    const body = (await res.json()) as ErrorBody;

    assert.equal(res.status, 404);
    assert.deepEqual(body, {
      success: false,
      error: { code: 'TASK_NOT_FOUND', message: 'Task with id 99 not found' },
    });
  });
});

describe('POST /api/tasks', () => {
  it('returns 201 with Location header and passes only the trimmed title', async () => {
    current = createFakeTaskService({ createTask: async () => sampleTask });
    const res = await sendJson('POST', '/api/tasks', { title: '  Write weekly report  ' });

    assert.equal(res.status, 201);
    assert.equal(res.headers.get('location'), '/api/tasks/5');
    assert.deepEqual(await res.json(), { success: true, data: sampleTask });
    assert.deepEqual(calls[0]?.args, [{ title: 'Write weekly report', description: null, ...DEFAULTS }]);
  });

  it('accepts optional description (trimmed)', async () => {
    current = createFakeTaskService({ createTask: async () => sampleTask });
    const res = await sendJson('POST', '/api/tasks', { title: 'a', description: '  รายละเอียด  ' });
    assert.equal(res.status, 201);
    assert.deepEqual(calls[0]?.args, [{ title: 'a', description: 'รายละเอียด', ...DEFAULTS }]);
  });

  for (const [label, description] of [['null', null], ['blank', '   ']] as const) {
    it(`stores ${label} description as null`, async () => {
      current = createFakeTaskService({ createTask: async () => sampleTask });
      await sendJson('POST', '/api/tasks', { title: 'a', description });
      assert.deepEqual(calls[0]?.args, [{ title: 'a', description: null, ...DEFAULTS }]);
    });
  }

  const badDescriptions: [string, unknown, string][] = [
    ['1001 chars', 'x'.repeat(1001), 'description must be at most 1000 characters'],
    ['number', 5, 'description must be a string or null'],
    ['boolean', true, 'description must be a string or null'],
  ];
  for (const [label, description, message] of badDescriptions) {
    it(`returns 400 when description is ${label}`, async () => {
      const res = await sendJson('POST', '/api/tasks', { title: 'a', description });
      const body = (await res.json()) as ErrorBody;
      assert.equal(res.status, 400);
      assert.deepEqual(body.error.details, [{ field: 'description', message }]);
    });
  }

  it('returns 400 when any field other than title is sent (e.g. isCompleted)', async () => {
    const res = await sendJson('POST', '/api/tasks', { title: 'ok', isCompleted: true });
    const body = (await res.json()) as ErrorBody;

    assert.equal(res.status, 400);
    assert.deepEqual(body.error.details, [{ field: 'isCompleted', message: 'isCompleted is not allowed' }]);
    assert.equal(calls.length, 0);
  });

  it('returns 400 listing every invalid field', async () => {
    const res = await sendJson('POST', '/api/tasks', { title: '   ', id: 10, createdAt: 'x' });
    const body = (await res.json()) as ErrorBody;

    assert.equal(res.status, 400);
    assert.equal(body.success, false);
    assert.equal(body.error.code, 'VALIDATION_ERROR');
    assert.equal(body.error.message, 'Request validation failed');
    assert.deepEqual(fieldsOf(body).sort(), ['createdAt', 'id', 'title']);
    assert.equal(calls.length, 0);
  });

  const badTitles: [string, unknown, string][] = [
    ['missing', undefined, 'title is required'],
    ['empty', '', 'title must be 1-200 characters'],
    ['whitespace only', '   \t  ', 'title must be 1-200 characters'],
    ['201 chars', 'x'.repeat(201), 'title must be 1-200 characters'],
    ['number', 123, 'title must be a string'],
    ['null', null, 'title must be a string'],
    ['array', ['a'], 'title must be a string'],
  ];
  for (const [label, title, message] of badTitles) {
    it(`returns 400 when title is ${label}`, async () => {
      const res = await sendJson('POST', '/api/tasks', title === undefined ? {} : { title });
      const body = (await res.json()) as ErrorBody;
      assert.equal(res.status, 400);
      assert.deepEqual(body.error.details, [{ field: 'title', message }]);
    });
  }

  it('accepts 200 chars after trimming surrounding spaces', async () => {
    current = createFakeTaskService({ createTask: async () => sampleTask });
    const res = await sendJson('POST', '/api/tasks', { title: `  ${'x'.repeat(200)}  ` });
    assert.equal(res.status, 201);
    assert.deepEqual(calls[0]?.args, [{ title: 'x'.repeat(200), description: null, ...DEFAULTS }]);
  });

  it('accepts a title of exactly 200 characters', async () => {
    current = createFakeTaskService({ createTask: async () => sampleTask });
    const res = await sendJson('POST', '/api/tasks', { title: 'ก'.repeat(200) });
    assert.equal(res.status, 201);
  });

  it('returns 400 when body is an array', async () => {
    const res = await sendJson('POST', '/api/tasks', [{ title: 'x' }]);
    assert.equal(res.status, 400);
    assert.deepEqual(fieldsOf((await res.json()) as ErrorBody), ['body']);
  });

  it('returns 400 INVALID_JSON for malformed JSON', async () => {
    const res = await fetch(`${baseUrl}/api/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{bad',
    });
    assert.equal(res.status, 400);
    assert.equal(((await res.json()) as ErrorBody).error.code, 'INVALID_JSON');
  });

  it('returns 413 PAYLOAD_TOO_LARGE when the body exceeds 100kb', async () => {
    const res = await sendJson('POST', '/api/tasks', { title: 'x'.repeat(150_000) });
    assert.equal(res.status, 413);
    assert.deepEqual(await res.json(), {
      success: false,
      error: { code: 'PAYLOAD_TOO_LARGE', message: 'Request body is too large' },
    });
    assert.equal(calls.length, 0);
  });

  it('returns 415 when Content-Type is not application/json', async () => {
    const res = await fetch(`${baseUrl}/api/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: 'title=x',
    });
    assert.equal(res.status, 415);
    assert.equal(((await res.json()) as ErrorBody).error.code, 'UNSUPPORTED_MEDIA_TYPE');
  });
});

describe('PUT /api/tasks/:id', () => {
  it('returns 200 with the updated task', async () => {
    const updated = { ...sampleTask, title: 'v2', isCompleted: true, description: 'd' };
    current = createFakeTaskService({ updateTask: async () => updated });
    const res = await sendJson('PUT', '/api/tasks/5', { title: ' v2 ', isCompleted: true, description: ' d ' });

    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { success: true, data: updated });
    assert.deepEqual(calls[0]?.args, [5, { title: 'v2', isCompleted: true, description: 'd', ...DEFAULTS }]);
  });

  it('sets description to null when omitted (full replace)', async () => {
    current = createFakeTaskService({ updateTask: async () => sampleTask });
    await sendJson('PUT', '/api/tasks/5', { title: 'v2', isCompleted: false });
    assert.deepEqual(calls[0]?.args, [5, { title: 'v2', isCompleted: false, description: null, ...DEFAULTS }]);
  });

  it('returns 400 when description is too long', async () => {
    const res = await sendJson('PUT', '/api/tasks/5', {
      title: 'v2',
      isCompleted: false,
      description: 'x'.repeat(1001),
    });
    assert.equal(res.status, 400);
    assert.deepEqual(fieldsOf((await res.json()) as ErrorBody), ['description']);
  });

  it('returns 400 when isCompleted is missing (both fields required)', async () => {
    const res = await sendJson('PUT', '/api/tasks/5', { title: 'Only title' });
    const body = (await res.json()) as ErrorBody;

    assert.equal(res.status, 400);
    assert.deepEqual(body.error.details, [{ field: 'isCompleted', message: 'isCompleted is required' }]);
    assert.equal(calls.length, 0);
  });

  for (const value of ['true', 1, null]) {
    it(`returns 400 when isCompleted is ${JSON.stringify(value)} (must be a boolean)`, async () => {
      const res = await sendJson('PUT', '/api/tasks/5', { title: 'a', isCompleted: value });
      const body = (await res.json()) as ErrorBody;
      assert.equal(res.status, 400);
      assert.deepEqual(body.error.details, [{ field: 'isCompleted', message: 'isCompleted must be a boolean' }]);
      assert.equal(calls.length, 0);
    });
  }

  it('returns 413 when the body exceeds 100kb', async () => {
    const res = await sendJson('PUT', '/api/tasks/5', { title: 'x'.repeat(150_000), isCompleted: false });
    assert.equal(res.status, 413);
    assert.equal(((await res.json()) as ErrorBody).error.code, 'PAYLOAD_TOO_LARGE');
  });

  it('returns 400 when title is missing', async () => {
    const res = await sendJson('PUT', '/api/tasks/5', { isCompleted: false });
    assert.deepEqual(fieldsOf((await res.json()) as ErrorBody), ['title']);
  });

  it('reports invalid id and invalid body together', async () => {
    const res = await sendJson('PUT', '/api/tasks/abc', { createdAt: 'x', updatedAt: 'y' });
    const body = (await res.json()) as ErrorBody;
    assert.equal(res.status, 400);
    assert.deepEqual(fieldsOf(body).sort(), ['createdAt', 'id', 'isCompleted', 'title', 'updatedAt']);
  });

  it('returns 404 when the task does not exist', async () => {
    current = createFakeTaskService({ updateTask: async (id) => Promise.reject(AppError.taskNotFound(id)) });
    const res = await sendJson('PUT', '/api/tasks/99', { title: 'x', isCompleted: false });
    assert.equal(res.status, 404);
  });

  it('returns 415 without JSON Content-Type', async () => {
    const res = await fetch(`${baseUrl}/api/tasks/5`, { method: 'PUT', body: 'x' });
    assert.equal(res.status, 415);
  });
});

describe('DELETE /api/tasks/:id', () => {
  it('returns 204 with no body', async () => {
    current = createFakeTaskService({ deleteTask: async () => {} });
    const res = await fetch(`${baseUrl}/api/tasks/5`, { method: 'DELETE' });

    assert.equal(res.status, 204);
    assert.equal(await res.text(), '');
    assert.deepEqual(calls[0]?.args, [5]);
  });

  it('returns 400 for invalid id', async () => {
    const res = await fetch(`${baseUrl}/api/tasks/abc`, { method: 'DELETE' });
    assert.equal(res.status, 400);
  });

  it('returns 404 when the task does not exist', async () => {
    current = createFakeTaskService({ deleteTask: async (id) => Promise.reject(AppError.taskNotFound(id)) });
    const res = await fetch(`${baseUrl}/api/tasks/99`, { method: 'DELETE' });
    assert.equal(res.status, 404);
  });
});

describe('Unsupported methods', () => {
  it('returns 405 with Allow header on /api/tasks', async () => {
    const res = await fetch(`${baseUrl}/api/tasks`, { method: 'DELETE' });
    assert.equal(res.status, 405);
    assert.equal(res.headers.get('allow'), 'GET, POST');
    assert.equal(((await res.json()) as ErrorBody).error.code, 'METHOD_NOT_ALLOWED');
  });

  it('returns 405 with Allow header on /api/tasks/:id', async () => {
    const res = await fetch(`${baseUrl}/api/tasks/5`, { method: 'PATCH' });
    assert.equal(res.status, 405);
    assert.equal(res.headers.get('allow'), 'GET, PUT, DELETE');
  });
});

describe('Task fields: priority, dueDate, categoryId', () => {
  it('POST passes priority / dueDate / categoryId to the service', async () => {
    current = createFakeTaskService({ createTask: async () => sampleTask });
    const res = await sendJson('POST', '/api/tasks', {
      title: 'a',
      priority: 'high',
      dueDate: '2026-11-07',
      categoryId: 2,
    });
    assert.equal(res.status, 201);
    assert.deepEqual(calls[0]?.args, [
      { title: 'a', description: null, priority: 'high', dueDate: '2026-11-07', categoryId: 2 },
    ]);
  });

  it('POST accepts explicit null for dueDate and categoryId', async () => {
    current = createFakeTaskService({ createTask: async () => sampleTask });
    await sendJson('POST', '/api/tasks', { title: 'a', dueDate: null, categoryId: null });
    assert.deepEqual(calls[0]?.args, [{ title: 'a', description: null, ...DEFAULTS }]);
  });

  const PRIORITY_MSG = 'priority must be one of: high, medium, low';
  const DUE_MSG = 'dueDate must be a date in YYYY-MM-DD format or null';
  const CATEGORY_MSG = 'categoryId must be a positive integer or null';
  const badValues: [string, Record<string, unknown>, string, string][] = [
    ['priority "urgent"', { priority: 'urgent' }, 'priority', PRIORITY_MSG],
    ['priority "HIGH"', { priority: 'HIGH' }, 'priority', PRIORITY_MSG],
    ['priority null', { priority: null }, 'priority', PRIORITY_MSG],
    ['dueDate 2026-02-30', { dueDate: '2026-02-30' }, 'dueDate', DUE_MSG],
    ['dueDate with time', { dueDate: '2026-11-07T10:00:00Z' }, 'dueDate', DUE_MSG],
    ['dueDate number', { dueDate: 20261107 }, 'dueDate', DUE_MSG],
    ['categoryId "2"', { categoryId: '2' }, 'categoryId', CATEGORY_MSG],
    ['categoryId 0', { categoryId: 0 }, 'categoryId', CATEGORY_MSG],
    ['categoryId 1.5', { categoryId: 1.5 }, 'categoryId', CATEGORY_MSG],
  ];
  for (const [label, extra, field, message] of badValues) {
    it(`POST returns 400 for ${label}`, async () => {
      const res = await sendJson('POST', '/api/tasks', { title: 'a', ...extra });
      const body = (await res.json()) as ErrorBody;
      assert.equal(res.status, 400);
      assert.deepEqual(body.error.details, [{ field, message }]);
      assert.equal(calls.length, 0);
    });
  }

  it('POST returns 400 when categoryId does not exist (reported by the repository)', async () => {
    current = createFakeTaskService({ createTask: async () => Promise.reject(AppError.unknownCategory()) });
    const res = await sendJson('POST', '/api/tasks', { title: 'a', categoryId: 999 });
    const body = (await res.json()) as ErrorBody;
    assert.equal(res.status, 400);
    assert.deepEqual(body.error.details, [{ field: 'categoryId', message: 'categoryId does not exist' }]);
  });

  it('PUT resets omitted optional fields to defaults (full replace)', async () => {
    current = createFakeTaskService({ updateTask: async () => sampleTask });
    await sendJson('PUT', '/api/tasks/5', { title: 'v2', isCompleted: true });
    assert.deepEqual(calls[0]?.args, [5, { title: 'v2', isCompleted: true, description: null, ...DEFAULTS }]);
  });

  it('PUT passes all new fields', async () => {
    current = createFakeTaskService({ updateTask: async () => sampleTask });
    await sendJson('PUT', '/api/tasks/5', {
      title: 'v2',
      isCompleted: false,
      priority: 'low',
      dueDate: '2026-12-31',
      categoryId: 3,
    });
    assert.deepEqual(calls[0]?.args, [
      5,
      { title: 'v2', isCompleted: false, description: null, priority: 'low', dueDate: '2026-12-31', categoryId: 3 },
    ]);
  });

  it('GET passes priority and categoryId filters', async () => {
    current = createFakeTaskService({ listTasks: async () => [] });
    await fetch(`${baseUrl}/api/tasks?priority=high&categoryId=2`);
    assert.deepEqual(calls[0]?.args, [{ priority: 'high', categoryId: 2 }]);
  });

  it('GET returns 400 for invalid priority and categoryId filters', async () => {
    const res = await fetch(`${baseUrl}/api/tasks?priority=urgent&categoryId=abc`);
    const body = (await res.json()) as ErrorBody;
    assert.equal(res.status, 400);
    assert.deepEqual(fieldsOf(body), ['priority', 'categoryId']);
    assert.equal(calls.length, 0);
  });
});
