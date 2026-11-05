import sql from 'mssql';
import type { GetPool } from '../config/db.ts';
import { AppError } from '../errors/app-error.ts';
import { SQL_UNIQUE_VIOLATION, isConstraintViolation } from '../errors/sql-error.ts';
import type { Category, CategoryInput, CategoryRow } from '../types/category.types.ts';

/** Data access only - returns API-shaped Category, or null / false when not found. */
export interface CategoryRepository {
  findAll(): Promise<Category[]>;
  findById(id: number): Promise<Category | null>;
  create(input: CategoryInput): Promise<Category>;
  update(id: number, input: CategoryInput): Promise<Category | null>;
  delete(id: number): Promise<boolean>;
}

const COLUMN_NAMES = ['id', 'name', 'color', 'created_at', 'updated_at'];
const COLUMNS = COLUMN_NAMES.join(', ');
const INSERTED_COLUMNS = COLUMN_NAMES.map((c) => `INSERTED.${c}`).join(', ');

/** Convert a DB row (snake_case) into the API shape (camelCase). */
export function mapRowToCategory(row: CategoryRow): Category {
  return {
    id: row.id,
    name: row.name,
    color: row.color ?? null,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

/** Duplicate name -> 409 instead of 500. */
function rethrowDuplicateName(err: unknown): never {
  if (isConstraintViolation(err, SQL_UNIQUE_VIOLATION, 'UQ_categories_name')) {
    throw AppError.categoryNameTaken();
  }
  throw err;
}

/** All queries are parameterized - user input is never concatenated into SQL. */
export function createMssqlCategoryRepository(getPool: GetPool): CategoryRepository {
  return {
    async findAll() {
      const result = await (await getPool())
        .request()
        .query<CategoryRow>(`SELECT ${COLUMNS} FROM dbo.categories ORDER BY name, id;`);
      return result.recordset.map(mapRowToCategory);
    },

    async findById(id) {
      const result = await (await getPool())
        .request()
        .input('id', sql.Int, id)
        .query<CategoryRow>(`SELECT ${COLUMNS} FROM dbo.categories WHERE id = @id;`);
      const row = result.recordset[0];
      return row ? mapRowToCategory(row) : null;
    },

    async create(input) {
      const result = await (await getPool())
        .request()
        .input('name', sql.NVarChar(100), input.name)
        .input('color', sql.Char(7), input.color)
        .query<CategoryRow>(`
          INSERT INTO dbo.categories (name, color)
          OUTPUT ${INSERTED_COLUMNS}
          VALUES (@name, @color);`)
        .catch(rethrowDuplicateName);
      const row = result.recordset[0];
      if (!row) throw new Error('INSERT did not return the created row');
      return mapRowToCategory(row);
    },

    async update(id, input) {
      const result = await (await getPool())
        .request()
        .input('id', sql.Int, id)
        .input('name', sql.NVarChar(100), input.name)
        .input('color', sql.Char(7), input.color)
        .query<CategoryRow>(`
          UPDATE dbo.categories
          SET name = @name,
              color = @color,
              updated_at = SYSUTCDATETIME()
          OUTPUT ${INSERTED_COLUMNS}
          WHERE id = @id;`)
        .catch(rethrowDuplicateName);
      const row = result.recordset[0];
      return row ? mapRowToCategory(row) : null;
    },

    // Tasks in this category keep existing: FK_tasks_categories is ON DELETE SET NULL.
    async delete(id) {
      const result = await (await getPool())
        .request()
        .input('id', sql.Int, id)
        .query('DELETE FROM dbo.categories WHERE id = @id;');
      return (result.rowsAffected[0] ?? 0) > 0;
    },
  };
}
