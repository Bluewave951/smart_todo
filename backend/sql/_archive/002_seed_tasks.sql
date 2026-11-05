/* =========================================================
   002_seed_tasks.sql
   Smart Todo - sample data (3 rows) for development only
   Safe to run again: inserts only when dbo.tasks is empty
   ========================================================= */

/* Target database guard: Azure SQL cannot switch DB with USE,
   so connect to [free-sql-db-smart-todo] first. Stops if run elsewhere. */
IF DB_NAME() <> N'free-sql-db-smart-todo'
BEGIN
    RAISERROR(N'Wrong database: connect to [free-sql-db-smart-todo] before running this script.', 16, 1);
    SET NOEXEC ON;
END
GO

IF NOT EXISTS (SELECT 1 FROM dbo.tasks)
BEGIN
-- Row 1: use all defaults (is_completed = 0, created_at = current UTC time)
INSERT INTO dbo.tasks (title)
OUTPUT INSERTED.id, INSERTED.title, INSERTED.is_completed, INSERTED.created_at
VALUES (N'เขียนรายงานประจำสัปดาห์');

-- Row 2: task that is already completed
INSERT INTO dbo.tasks (title, is_completed)
OUTPUT INSERTED.id, INSERTED.title, INSERTED.is_completed, INSERTED.created_at
VALUES (N'Set up SQL Server on Docker', 1);

-- Row 3: explicit created_at (must be a UTC value)
INSERT INTO dbo.tasks (title, is_completed, created_at)
OUTPUT INSERTED.id, INSERTED.title, INSERTED.is_completed, INSERTED.created_at
VALUES (N'Review Express API contract', 0, '2026-11-01T02:30:00.000');
END
GO

-- Check result
SELECT id, title, is_completed, created_at
FROM dbo.tasks
ORDER BY created_at DESC;

SET NOEXEC OFF;
GO
