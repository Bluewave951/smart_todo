import sql from 'mssql';
import type { GetPool } from '../config/db.ts';
import { AppError } from '../errors/app-error.ts';
import { SQL_FOREIGN_KEY_VIOLATION, isConstraintViolation } from '../errors/sql-error.ts';
import type {
  CreateTaskInput,
  Task,
  TaskListFilter,
  TaskRow,
  UpdateTaskInput,
} from '../types/task.types.ts';

/** Data access only - returns API-shaped Task, or null / false when not found. */
export interface TaskRepository {
  findAll(filter: TaskListFilter): Promise<Task[]>;
  findById(id: number): Promise<Task | null>;
  create(input: CreateTaskInput): Promise<Task>;
  update(id: number, input: UpdateTaskInput): Promise<Task | null>;
  delete(id: number): Promise<boolean>;
}

const COLUMN_NAMES = [
  'id',
  'title',
  'description',
  'is_completed',
  'priority',
  'due_date',
  'category_id',
  'created_at',
  'updated_at',
];
const COLUMNS = COLUMN_NAMES.join(', ');
const INSERTED_COLUMNS = COLUMN_NAMES.map((c) => `INSERTED.${c}`).join(', ');

/** Convert a DB row (snake_case) into the API shape (camelCase). */
export function mapRowToTask(row: TaskRow): Task {
  return {
    id: row.id,
    title: row.title,
    description: row.description ?? null,
    isCompleted: Boolean(row.is_completed),
    priority: row.priority,
    // DATE is read as 00:00 UTC (useUTC: true) -> keep the calendar date only
    dueDate: row.due_date ? row.due_date.toISOString().slice(0, 10) : null,
    categoryId: row.category_id ?? null,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

/** "YYYY-MM-DD" -> Date at 00:00 UTC for a sql.Date parameter. */
export function toSqlDate(value: string | null): Date | null {
  return value === null ? null : new Date(`${value}T00:00:00.000Z`);
}

/** Escape LIKE wildcards so user input is matched literally. */
export function escapeLike(value: string): string {
  return value.replace(/[\\%_[]/g, (ch) => `\\${ch}`);
}

/** Unknown categoryId -> 400 instead of 500. */
function rethrowCategoryFk(err: unknown): never {
  if (isConstraintViolation(err, [SQL_FOREIGN_KEY_VIOLATION], 'FK_tasks_categories')) {
    throw AppError.unknownCategory();
  }
  throw err;
}

/** All queries are parameterized - user input is never concatenated into SQL. */
export function createMssqlTaskRepository(getPool: GetPool): TaskRepository {
  return {
    async findAll(filter) {
      const request = (await getPool()).request();
      const where: string[] = [];

      if (filter.isCompleted !== undefined) {
        request.input('isCompleted', sql.Bit, filter.isCompleted);
        where.push('is_completed = @isCompleted');
      }
      if (filter.search !== undefined) {
        request.input('search', sql.NVarChar(400), `%${escapeLike(filter.search)}%`);
        where.push("title LIKE @search ESCAPE '\\'");
      }
      if (filter.priority !== undefined) {
        request.input('priority', sql.VarChar(10), filter.priority);
        where.push('priority = @priority');
      }
      if (filter.categoryId !== undefined) {
        request.input('categoryId', sql.Int, filter.categoryId);
        where.push('category_id = @categoryId');
      }

      const result = await request.query<TaskRow>(`
        SELECT ${COLUMNS}
        FROM dbo.tasks
        ${where.length > 0 ? `WHERE ${where.join(' AND ')}` : ''}
        ORDER BY created_at DESC, id DESC;`);
      return result.recordset.map(mapRowToTask);
    },

    async findById(id) {
      const result = await (await getPool())
        .request()
        .input('id', sql.Int, id)
        .query<TaskRow>(`SELECT ${COLUMNS} FROM dbo.tasks WHERE id = @id;`);
      const row = result.recordset[0];
      return row ? mapRowToTask(row) : null;
    },

    async create(input) {
      // is_completed / created_at / updated_at use DB defaults.
      // OUTPUT INSERTED returns the row exactly as stored (real id + defaults).
      const request = (await getPool())
        .request()
        .input('title', sql.NVarChar(200), input.title)
        .input('description', sql.NVarChar(1000), input.description)
        .input('priority', sql.VarChar(10), input.priority)
        .input('dueDate', sql.Date, toSqlDate(input.dueDate))
        .input('categoryId', sql.Int, input.categoryId);

      const result = await request
        .query<TaskRow>(`
          INSERT INTO dbo.tasks (title, description, priority, due_date, category_id)
          OUTPUT ${INSERTED_COLUMNS}
          VALUES (@title, @description, @priority, @dueDate, @categoryId);`)
        .catch(rethrowCategoryFk);
      const row = result.recordset[0];
      if (!row) throw new Error('INSERT did not return the created row');
      return mapRowToTask(row);
    },

    async update(id, input) {
      const request = (await getPool())
        .request()
        .input('id', sql.Int, id)
        .input('title', sql.NVarChar(200), input.title)
        .input('description', sql.NVarChar(1000), input.description)
        .input('isCompleted', sql.Bit, input.isCompleted)
        .input('priority', sql.VarChar(10), input.priority)
        .input('dueDate', sql.Date, toSqlDate(input.dueDate))
        .input('categoryId', sql.Int, input.categoryId);

      const result = await request
        .query<TaskRow>(`
          UPDATE dbo.tasks
          SET title = @title,
              description = @description,
              is_completed = @isCompleted,
              priority = @priority,
              due_date = @dueDate,
              category_id = @categoryId,
              updated_at = SYSUTCDATETIME()
          OUTPUT ${INSERTED_COLUMNS}
          WHERE id = @id;`)
        .catch(rethrowCategoryFk);
      const row = result.recordset[0];
      return row ? mapRowToTask(row) : null;
    },

    async delete(id) {
      const result = await (await getPool())
        .request()
        .input('id', sql.Int, id)
        .query('DELETE FROM dbo.tasks WHERE id = @id;');
      return (result.rowsAffected[0] ?? 0) > 0;
    },
  };
}
