/* =========================================================
   003_add_description_updated_at.sql
   Smart Todo - add description + updated_at to dbo.tasks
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

/* description: optional text (API stores blank as NULL) */
IF COL_LENGTH(N'dbo.tasks', N'description') IS NULL
BEGIN
    ALTER TABLE dbo.tasks ADD description NVARCHAR(1000) NULL;
END
GO

/* updated_at: set by DB on INSERT, set by API on every UPDATE */
IF COL_LENGTH(N'dbo.tasks', N'updated_at') IS NULL
BEGIN
    ALTER TABLE dbo.tasks ADD updated_at DATETIME2(3) NOT NULL
        CONSTRAINT DF_tasks_updated_at DEFAULT (SYSUTCDATETIME());

    -- Backfill existing rows only once (right after the column is created):
    -- "never updated" => updated_at = created_at.
    -- Dynamic SQL because the new column is not visible at compile time of this batch.
    EXEC (N'UPDATE dbo.tasks SET updated_at = created_at;');
END
GO

SET NOEXEC OFF;
GO
