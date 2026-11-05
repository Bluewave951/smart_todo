import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { ConnectionPool } from 'mssql';
import { AppError } from '../errors/app-error.ts';
import { createMssqlCategoryRepository, mapRowToCategory } from './category.repository.ts';
import type { CategoryRow } from '../types/category.types.ts';

const row: CategoryRow = {
  id: 2,
  name: 'งาน',
  color: '#1E88E5',
  created_at: new Date(Date.UTC(2026, 10, 4)),
  updated_at: new Date(Date.UTC(2026, 10, 4, 1)),
};
const mapped = {
  id: 2,
  name: 'งาน',
  color: '#1E88E5',
  createdAt: '2026-11-04T00:00:00.000Z',
  updatedAt: '2026-11-04T01:00:00.000Z',
};

/** Fake pool that records SQL text and parameters instead of hitting SQL Server. */
function createFakePool(result: { recordset?: CategoryRow[]; rowsAffected?: number[]; error?: unknown }) {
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
  return { repo: createMssqlCategoryRepository(async () => pool as unknown as ConnectionPool), calls };
}

const normalize = (s: string) => s.replace(/\s+/g, ' ').trim();

/** Shape of the error mssql throws when UQ_categories_name is violated. */
const duplicateError = Object.assign(
  new Error("Violation of UNIQUE KEY constraint 'UQ_categories_name'. Cannot insert duplicate key."),
  { number: 2627 },
);

describe('CategoryRepository', () => {
  it('maps rows to camelCase', () => {
    assert.deepEqual(mapRowToCategory(row), mapped);
    assert.equal(mapRowToCategory({ ...row, color: null }).color, null);
  });

  it('findAll orders by name', async () => {
    const { repo, calls } = createFakePool({ recordset: [row] });
    assert.deepEqual(await repo.findAll(), [mapped]);
    assert.match(calls[0]?.query ?? '', /ORDER BY name, id/);
  });

  it('findById filters by id parameter and returns null when missing', async () => {
    const { repo, calls } = createFakePool({ recordset: [] });
    assert.equal(await repo.findById(5), null);
    assert.match(calls[0]?.query ?? '', /WHERE id = @id/);
    assert.deepEqual(calls[0]?.inputs, { id: 5 });
  });

  it('create uses parameters and OUTPUT INSERTED', async () => {
    const { repo, calls } = createFakePool({ recordset: [row] });
    const name = "x'); DROP TABLE dbo.categories; --";
    assert.deepEqual(await repo.create({ name, color: null }), mapped);
    assert.match(normalize(calls[0]?.query ?? ''), /^INSERT INTO dbo\.categories \(name, color\) OUTPUT INSERTED\.id/);
    assert.equal(calls[0]?.query.includes('DROP TABLE'), false);
    assert.deepEqual(calls[0]?.inputs, { name, color: null });
  });

  it('create turns a duplicate name into 409', async () => {
    const { repo } = createFakePool({ error: duplicateError });
    await assert.rejects(
      repo.create({ name: 'งาน', color: null }),
      (err: unknown) => err instanceof AppError && err.status === 409 && err.code === 'CATEGORY_NAME_TAKEN',
    );
  });

  it('update bumps updated_at and returns null when no row matched', async () => {
    const { repo, calls } = createFakePool({ recordset: [] });
    assert.equal(await repo.update(9, { name: 'x', color: '#000000' }), null);
    assert.match(normalize(calls[0]?.query ?? ''), /updated_at = SYSUTCDATETIME\(\) .* WHERE id = @id;$/);
    assert.deepEqual(calls[0]?.inputs, { id: 9, name: 'x', color: '#000000' });
  });

  it('update turns a duplicate name into 409', async () => {
    const { repo } = createFakePool({ error: duplicateError });
    await assert.rejects(
      repo.update(2, { name: 'งาน', color: null }),
      (err: unknown) => err instanceof AppError && err.status === 409,
    );
  });

  it('rethrows other database errors unchanged', async () => {
    const other = Object.assign(new Error('timeout'), { number: -2 });
    const { repo } = createFakePool({ error: other });
    await assert.rejects(repo.create({ name: 'x', color: null }), (err: unknown) => err === other);
  });

  it('delete returns whether a row was deleted', async () => {
    assert.equal(await createFakePool({ rowsAffected: [1] }).repo.delete(2), true);
    assert.equal(await createFakePool({ rowsAffected: [0] }).repo.delete(2), false);
    assert.equal(await createFakePool({ rowsAffected: [] }).repo.delete(2), false);
  });

  it('update returns the mapped category when a row matched', async () => {
    const { repo } = createFakePool({ recordset: [row] });
    assert.deepEqual(await repo.update(2, { name: 'งาน', color: '#1E88E5' }), mapped);
  });

  it('create throws when INSERT returns no row', async () => {
    const { repo } = createFakePool({ recordset: [] });
    await assert.rejects(repo.create({ name: 'x', color: null }), /INSERT did not return/);
  });

  it('a unique violation on another constraint is not reported as a duplicate name', async () => {
    const other = Object.assign(new Error("Violation of UNIQUE KEY constraint 'UQ_other'."), { number: 2627 });
    const { repo } = createFakePool({ error: other });
    await assert.rejects(repo.create({ name: 'x', color: null }), (err: unknown) => err === other);
  });

  it('non-object errors (e.g. a thrown string) are rethrown unchanged', async () => {
    const { repo } = createFakePool({ error: 'boom' });
    await assert.rejects(repo.update(1, { name: 'x', color: null }), (err: unknown) => err === 'boom');
  });
});
