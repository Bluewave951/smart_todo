/* =========================================================
   004_create_tasks.sql
   Smart Todo - dbo.tasks: complete definition in one file
   Requires: 001 (users), 002 (categories), 003 (projects)
   Safe to run again: skips objects that already exist

   Part 1 creates the full table on a NEW database.
   Part 2 upgrades an EXISTING table (adds user_id / project_id) - no-op on a new database.

   NOTE: replaces the old 001 + 003 + 005 migrations (sql/_archive/).
   A database created with ONLY the old 001 file must run the archived
   003 + 005 files once first.
   ========================================================= */

/* Target database guard: Azure SQL cannot switch DB with USE,
   so connect to [db_smart_todo] first. Stops if run elsewhere. */
IF DB_NAME() <> N'db_smart_todo'
BEGIN
    RAISERROR(N'Wrong database: connect to [db_smart_todo] before running this script.', 16, 1);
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
        -- Optional text (API stores blank as NULL)
        description  NVARCHAR(1000) NULL,
        is_completed BIT            NOT NULL
            CONSTRAINT DF_tasks_is_completed DEFAULT (0),
        -- high / medium / low (matches UI colour bar: red / orange / green)
        priority     VARCHAR(10)    NOT NULL
            CONSTRAINT DF_tasks_priority DEFAULT ('medium'),
        -- Optional calendar date (no time part => no timezone ambiguity)
        due_date     DATE           NULL,
        -- Optional; deleting a category keeps its tasks (set to NULL)
        category_id  INT            NULL,
        -- Optional; deleting a project keeps its tasks (set to NULL)
        project_id   INT            NULL,
        -- Owner; NULL until sign-in exists. NO ACTION: deactivate users instead of deleting
        user_id      INT            NULL,
        created_at   DATETIME2(3)   NOT NULL
            CONSTRAINT DF_tasks_created_at DEFAULT (SYSUTCDATETIME()),
        -- Set by DB on INSERT, set by API on every UPDATE
        updated_at   DATETIME2(3)   NOT NULL
            CONSTRAINT DF_tasks_updated_at DEFAULT (SYSUTCDATETIME()),

        CONSTRAINT PK_tasks PRIMARY KEY CLUSTERED (id),
        -- Defense in depth: API trims title, DB still rejects blank values
        CONSTRAINT CK_tasks_title_not_blank CHECK (LEN(LTRIM(title)) > 0),
        CONSTRAINT CK_tasks_priority CHECK (priority IN ('high', 'medium', 'low')),
        CONSTRAINT FK_tasks_categories FOREIGN KEY (category_id)
            REFERENCES dbo.categories (id) ON DELETE SET NULL,
        CONSTRAINT FK_tasks_projects FOREIGN KEY (project_id)
            REFERENCES dbo.projects (id) ON DELETE SET NULL,
        CONSTRAINT FK_tasks_users FOREIGN KEY (user_id)
            REFERENCES dbo.users (id)
    );
END
GO

/* ---------- Part 2: upgrade an existing dbo.tasks ---------- */

IF COL_LENGTH(N'dbo.tasks', N'project_id') IS NULL
BEGIN
    ALTER TABLE dbo.tasks ADD project_id INT NULL;
END
GO

IF COL_LENGTH(N'dbo.tasks', N'user_id') IS NULL
BEGIN
    ALTER TABLE dbo.tasks ADD user_id INT NULL;
END
GO

IF OBJECT_ID(N'dbo.FK_tasks_projects', N'F') IS NULL
BEGIN
    ALTER TABLE dbo.tasks
        ADD CONSTRAINT FK_tasks_projects FOREIGN KEY (project_id)
        REFERENCES dbo.projects (id) ON DELETE SET NULL;
END
GO

IF OBJECT_ID(N'dbo.FK_tasks_users', N'F') IS NULL
BEGIN
    ALTER TABLE dbo.tasks
        ADD CONSTRAINT FK_tasks_users FOREIGN KEY (user_id) REFERENCES dbo.users (id);
END
GO

/* ---------- Indexes ---------- */

/* GET /api/tasks?isCompleted=... ordered by created_at DESC */
IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name = N'IX_tasks_is_completed_created_at' AND object_id = OBJECT_ID(N'dbo.tasks')
)
BEGIN
    CREATE NONCLUSTERED INDEX IX_tasks_is_completed_created_at
        ON dbo.tasks (is_completed, created_at DESC)
        INCLUDE (title);
END
GO

/* GET /api/tasks?categoryId=... (also speeds up FK checks when deleting a category) */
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

/* Open tasks ordered by due date (overdue / due soon) - filtered index stays small */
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

/* Tasks of a project (also speeds up FK checks when deleting a project) */
IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name = N'IX_tasks_project_id' AND object_id = OBJECT_ID(N'dbo.tasks')
)
BEGIN
    CREATE NONCLUSTERED INDEX IX_tasks_project_id
        ON dbo.tasks (project_id, is_completed, created_at DESC)
        INCLUDE (title, priority, due_date);
END
GO

/* Tasks of a user - every query will filter by user_id once sign-in exists */
IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name = N'IX_tasks_user_id' AND object_id = OBJECT_ID(N'dbo.tasks')
)
BEGIN
    CREATE NONCLUSTERED INDEX IX_tasks_user_id
        ON dbo.tasks (user_id, is_completed, created_at DESC)
        INCLUDE (title, priority, due_date);
END
GO

SET NOEXEC OFF;
GO
