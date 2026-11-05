/* =========================================================
   001_create_tasks.sql
   Smart Todo - create table dbo.tasks (SQL Server 2016+)
   Run again safely: skips if the table already exists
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

IF OBJECT_ID(N'dbo.tasks', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.tasks
    (
        id           INT            IDENTITY(1,1) NOT NULL,
        title        NVARCHAR(200)  NOT NULL,
        is_completed BIT            NOT NULL
            CONSTRAINT DF_tasks_is_completed DEFAULT (0),
        created_at   DATETIME2(3)   NOT NULL
            CONSTRAINT DF_tasks_created_at   DEFAULT (SYSUTCDATETIME()),

        CONSTRAINT PK_tasks PRIMARY KEY CLUSTERED (id),

        -- Defense in depth: API trims title, DB still rejects blank values
        CONSTRAINT CK_tasks_title_not_blank CHECK (LEN(LTRIM(title)) > 0)
    );
END
GO

/* Supports GET /api/tasks?isCompleted=... ordered by createdAt DESC */
IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name = N'IX_tasks_is_completed_created_at'
      AND object_id = OBJECT_ID(N'dbo.tasks')
)
BEGIN
    CREATE NONCLUSTERED INDEX IX_tasks_is_completed_created_at
        ON dbo.tasks (is_completed, created_at DESC)
        INCLUDE (title);
END
GO

SET NOEXEC OFF;
GO
