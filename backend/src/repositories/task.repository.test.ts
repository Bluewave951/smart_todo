import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { ConnectionPool } from 'mssql';
import { AppError } from '../errors/app-error.ts';
import { createMssqlTaskRepository, escapeLike, mapRowToTask, toSqlDate } from './task.repository.ts';
import type { CreateTaskInput, TaskRow } from '../types/task.types.ts';

const row: TaskRow = {
  id: 7,
  title: 'เขียนรายงานประจำสัปดาห์',
  description: 'ส่งหัวหน้าก่อนวันศุกร์',
  is_completed: true,
  priority: 'high',
  due_date: new Date(Date.UTC(2026, 10, 7)),
  category_id: 2,
  created_at: new Date(Date.UTC(2026, 10, 3, 9, 0, 0)),
  updated_at: new Date(Date.UTC(2026, 10, 3, 10, 15, 0)),
};
const mapped = {
  id: 7,
  title: 'เขียนรายงานประจำสัปดาห์',
  description: 'ส่งหัวหน้าก่อนวันศุกร์',
  isCompleted: true,
  priority: 'high',
  dueDate: '2026-11-07',
  categoryId: 2,
  createdAt: '2026-11-03T09:00:00.000Z',
  updatedAt: '2026-11-03T10:15:00.000Z',
};

const createInput: CreateTaskInput = {
  title: 'a',
  description: null,
  priority: 'medium',
  dueDate: null,
  categoryId: null,
};

const ALL_COLUMNS = 'id, title, description, is_completed, priority, due_date, category_id, created_at, updated_at';
const OUTPUT_COLUMNS = ALL_COLUMNS.split(', ')
  .map((c) => `INSERTED.${c}`)
  .join(', ');

describe('mapRowToTask', () => {
  it('maps snake_case row to camelCase task with ISO UTC dates and YYYY-MM-DD due date', () => {
    assert.deepEqual(mapRowToTask(row), mapped);
  });

  it('keeps null description / due_date / category_id as null', () => {
    const task = mapRowToTask({ ...row, description: null, due_date: null, category_id: null });
    assert.equal(task.description, null);
    assert.equal(task.dueDate, null);
    assert.equal(task.categoryId, null);
  });
});

describe('toSqlDate', () => {
  it('converts YYYY-MM-DD to midnight UTC (and null to null)', () => {
    assert.equal(toSqlDate('2026-11-07')?.toISOString(), '2026-11-07T00:00:00.000Z');
    assert.equal(toSqlDate(null), null);
  });
});

describe('escapeLike', () => {
  it('escapes LIKE wildcards so they match literally', () => {
    assert.equal(escapeLike('50%_[a]\\b'), '50\\%\\_\\[a]\\\\b');
  });
});

/** Fake pool that records SQL text and parameters instead of hitting SQL Server. */
function createFakePool(result: { recordset?: TaskRow[]; rowsAffected?: number[]; error?: unknown }) {
  const calls: { query: string; inputs: Record<string, unknown> }[] = [];
  const pool = {
    request() {
      const inputs: Record<string, unknown> = {};
      const request = {
        input(name: string, _type: unknown, value: unknown) {
          inputs[name] = value;
          return request;
        },
        async query(query: string) {
          calls.push({ query, inputs });
          if (result.error) throw result.error;
          return { recordset: result.recordset ?? [], rowsAffected: result.rowsAffected ?? [0] };
        },
      };
      return request;
    },
  };
  const repo = createMssqlTaskRepository(async () => pool as unknown as ConnectionPool);
  return { repo, calls };
}

const normalize = (s: string) => s.replace(/\s+/g, ' ').trim();

/** Shape of the error mssql throws when FK_tasks_categories is violated. */
const fkError = Object.assign(
  new Error('The INSERT statement conflicted with the FOREIGN KEY constraint "FK_tasks_categories".'),
  { number: 547 },
);

describe('findAll', () => {
  it('returns [] when the table is empty', async () => {
    const { repo } = createFakePool({ recordset: [] });
    assert.deepEqual(await repo.findAll({}), []);
  });

  it('orders by created_at DESC, id DESC and has no WHERE without filters', async () => {
    const { repo, calls } = createFakePool({});
    await repo.findAll({});
    assert.match(normalize(calls[0]?.query ?? ''), new RegExp(`^SELECT ${ALL_COLUMNS} FROM dbo\\.tasks`));
    assert.match(calls[0]?.query ?? '', /ORDER BY created_at DESC, id DESC/);
    assert.doesNotMatch(calls[0]?.query ?? '', /WHERE/);
    assert.deepEqual(calls[0]?.inputs, {});
  });

  it('uses parameters for filters (no user input in SQL text)', async () => {
    const { repo, calls } = createFakePool({});
    const search = "x'; DROP TABLE dbo.tasks; --";
    await repo.findAll({ isCompleted: false, search, priority: 'low', categoryId: 3 });

    const call = calls[0];
    assert.ok(call);
    assert.match(
      normalize(call.query),
      /WHERE is_completed = @isCompleted AND title LIKE @search ESCAPE '\\' AND priority = @priority AND category_id = @categoryId/,
    );
    assert.equal(call.query.includes('DROP TABLE'), false);
    assert.deepEqual(call.inputs, { isCompleted: false, search: `%${search}%`, priority: 'low', categoryId: 3 });
  });
});

describe('findById', () => {
  it('returns the mapped task', async () => {
    const { repo, calls } = createFakePool({ recordset: [row] });
    assert.deepEqual(await repo.findById(7), mapped);
    assert.match(normalize(calls[0]?.query ?? ''), /WHERE id = @id/);
    assert.deepEqual(calls[0]?.inputs, { id: 7 });
  });

  it('returns null when not found', async () => {
    const { repo } = createFakePool({ recordset: [] });
    assert.equal(await repo.findById(7), null);
  });
});

describe('create', () => {
  it('inserts every field as a parameter and returns the OUTPUT INSERTED row', async () => {
    const { repo, calls } = createFakePool({ recordset: [row] });
    const title = "a'); DROP TABLE dbo.tasks; --";
    const input: CreateTaskInput = { title, description: null, priority: 'high', dueDate: '2026-11-07', categoryId: 2 };
    assert.deepEqual(await repo.create(input), mapped);

    assert.equal(
      normalize(calls[0]?.query ?? ''),
      'INSERT INTO dbo.tasks (title, description, priority, due_date, category_id) ' +
        `OUTPUT ${OUTPUT_COLUMNS} VALUES (@title, @description, @priority, @dueDate, @categoryId);`,
    );
    assert.deepEqual(calls[0]?.inputs, {
      title,
      description: null,
      priority: 'high',
      dueDate: new Date('2026-11-07T00:00:00.000Z'),
      categoryId: 2,
    });
  });

  it('throws if INSERT returns no row', async () => {
    const { repo } = createFakePool({ recordset: [] });
    await assert.rejects(repo.create(createInput), /did not return/);
  });

  it('turns an unknown categoryId (FK violation) into 400 VALIDATION_ERROR', async () => {
    const { repo } = createFakePool({ error: fkError });
    await assert.rejects(
      repo.create({ ...createInput, categoryId: 999 }),
      (err: unknown) =>
        err instanceof AppError && err.status === 400 && err.details?.[0]?.field === 'categoryId',
    );
  });

  it('rethrows other database errors unchanged', async () => {
    const other = Object.assign(new Error('Login failed'), { number: 18456 });
    const { repo } = createFakePool({ error: other });
    await assert.rejects(repo.create(createInput), (err: unknown) => err === other);
  });
});

describe('update', () => {
  it('replaces every editable column, bumps updated_at, filtered by id', async () => {
    const { repo, calls } = createFakePool({ recordset: [row] });
    const input = { ...createInput, title: 'b', isCompleted: false, description: 'd', priority: 'low' as const };
    assert.deepEqual(await repo.update(7, input), mapped);

    assert.equal(
      normalize(calls[0]?.query ?? ''),
      'UPDATE dbo.tasks SET title = @title, description = @description, is_completed = @isCompleted, ' +
        'priority = @priority, due_date = @dueDate, category_id = @categoryId, ' +
        `updated_at = SYSUTCDATETIME() OUTPUT ${OUTPUT_COLUMNS} WHERE id = @id;`,
    );
    assert.deepEqual(calls[0]?.inputs, {
      id: 7,
      title: 'b',
      description: 'd',
      isCompleted: false,
      priority: 'low',
      dueDate: null,
      categoryId: null,
    });
  });

  it('returns null when no row matched', async () => {
    const { repo } = createFakePool({ recordset: [] });
    assert.equal(await repo.update(7, { ...createInput, isCompleted: false }), null);
  });

  it('turns an unknown categoryId (FK violation) into 400', async () => {
    const { repo } = createFakePool({ error: fkError });
    await assert.rejects(
      repo.update(7, { ...createInput, isCompleted: false, categoryId: 999 }),
      (err: unknown) => err instanceof AppError && err.status === 400,
    );
  });
});

describe('delete', () => {
  it('returns true when a row was deleted', async () => {
    const { repo, calls } = createFakePool({ rowsAffected: [1] });
    assert.equal(await repo.delete(7), true);
    assert.equal(normalize(calls[0]?.query ?? ''), 'DELETE FROM dbo.tasks WHERE id = @id;');
  });

  it('returns false when nothing matched', async () => {
    const { repo } = createFakePool({ rowsAffected: [0] });
    assert.equal(await repo.delete(7), false);
  });
});
