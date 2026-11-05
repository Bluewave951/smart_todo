/* =========================================================
   007_create_checklist_items.sql
   Smart Todo - create table dbo.checklist_items (sub-steps inside one task)
   Requires: 004 (dbo.tasks)
   Safe to run again: skips objects that already exist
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

IF OBJECT_ID(N'dbo.checklist_items', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.checklist_items
    (
        id           INT           IDENTITY(1,1) NOT NULL,
        task_id      INT           NOT NULL,
        title        NVARCHAR(200) NOT NULL,
        is_completed BIT           NOT NULL
            CONSTRAINT DF_checklist_items_is_completed DEFAULT (0),
        -- Display order inside the task (0, 1, 2, ...); duplicates allowed, ties broken by id
        sort_order   INT           NOT NULL
            CONSTRAINT DF_checklist_items_sort_order DEFAULT (0),
        created_at   DATETIME2(3)  NOT NULL
            CONSTRAINT DF_checklist_items_created_at DEFAULT (SYSUTCDATETIME()),
        updated_at   DATETIME2(3)  NOT NULL
            CONSTRAINT DF_checklist_items_updated_at DEFAULT (SYSUTCDATETIME()),

        CONSTRAINT PK_checklist_items PRIMARY KEY CLUSTERED (id),
        -- Items belong to the task: deleting the task deletes its checklist
        CONSTRAINT FK_checklist_items_tasks FOREIGN KEY (task_id)
            REFERENCES dbo.tasks (id) ON DELETE CASCADE,
        CONSTRAINT CK_checklist_items_title_not_blank CHECK (LEN(LTRIM(title)) > 0),
        CONSTRAINT CK_checklist_items_sort_order CHECK (sort_order >= 0)
    );
END
GO

/* Checklist of task X in display order (also used by the cascade delete) */
IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name = N'IX_checklist_items_task_id' AND object_id = OBJECT_ID(N'dbo.checklist_items')
)
BEGIN
    CREATE NONCLUSTERED INDEX IX_checklist_items_task_id
        ON dbo.checklist_items (task_id, sort_order, id)
        INCLUDE (title, is_completed);
END
GO

SET NOEXEC OFF;
GO
