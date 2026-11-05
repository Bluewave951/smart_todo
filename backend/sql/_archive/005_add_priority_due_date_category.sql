/* =========================================================
   005_add_priority_due_date_category.sql
   Smart Todo - add priority, due_date, category_id to dbo.tasks
   Requires: 001 (dbo.tasks), 004 (dbo.categories)
   Safe to run again: each step checks whether it is already applied
   ========================================================= */

/* Target database guard: Azure SQL cannot switch DB with USE,
   so connect to [free-sql-db-smart-todo] first. Stops if run elsewhere. */
IF DB_NAME() <> N'free-sql-db-smart-todo'
BEGIN
    RAISERROR(N'Wrong database: connect to [free-sql-db-smart-todo] before running this script.', 16, 1);
    SET NOEXEC ON;
END
GO

SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

/* priority: high / medium / low (matches UI colour bar). Existing rows get 'medium'. */
IF COL_LENGTH(N'dbo.tasks', N'priority') IS NULL
BEGIN
    ALTER TABLE dbo.tasks ADD priority VARCHAR(10) NOT NULL
        CONSTRAINT DF_tasks_priority DEFAULT ('medium')
        CONSTRAINT CK_tasks_priority CHECK (priority IN ('high', 'medium', 'low'));
END
GO

/* due_date: optional calendar date (no time part => no timezone ambiguity) */
IF COL_LENGTH(N'dbo.tasks', N'due_date') IS NULL
BEGIN
    ALTER TABLE dbo.tasks ADD due_date DATE NULL;
END
GO

/* category_id: optional; deleting a category keeps its tasks (set to NULL) */
IF COL_LENGTH(N'dbo.tasks', N'category_id') IS NULL
BEGIN
    ALTER TABLE dbo.tasks ADD category_id INT NULL;
END
GO

IF OBJECT_ID(N'dbo.FK_tasks_categories', N'F') IS NULL
BEGIN
    ALTER TABLE dbo.tasks
        ADD CONSTRAINT FK_tasks_categories
        FOREIGN KEY (category_id) REFERENCES dbo.categories (id)
        ON DELETE SET NULL;
END
GO

/* Supports GET tasks by category (and fast FK checks when deleting a category) */
IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name = N'IX_tasks_category_id' AND object_id = OBJECT_ID(N'dbo.tasks')
)
BEGIN
    CREATE NONCLUSTERED INDEX IX_tasks_category_id
        ON dbo.tasks (category_id, is_completed, created_at DESC)
        INCLUDE (title, priority, due_date);
END
GO

/* Supports "open tasks ordered by due date" (overdue / due soon) */
IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name = N'IX_tasks_open_due_date' AND object_id = OBJECT_ID(N'dbo.tasks')
)
BEGIN
    CREATE NONCLUSTERED INDEX IX_tasks_open_due_date
        ON dbo.tasks (due_date)
        INCLUDE (title, priority, category_id)
        WHERE is_completed = 0 AND due_date IS NOT NULL;
END
GO

SET NOEXEC OFF;
GO
