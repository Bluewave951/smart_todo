/* =========================================================
   006_create_task_tags.sql
   Smart Todo - create table dbo.task_tags (many-to-many: tasks <-> tags)
   Requires: 004 (dbo.tasks), 005 (dbo.tags)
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

IF OBJECT_ID(N'dbo.task_tags', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.task_tags
    (
        task_id    INT          NOT NULL,
        tag_id     INT          NOT NULL,
        created_at DATETIME2(3) NOT NULL
            CONSTRAINT DF_task_tags_created_at DEFAULT (SYSUTCDATETIME()),

        -- Composite key: the same tag cannot be attached to a task twice.
        -- Clustered on (task_id, tag_id) => "tags of task X" is a range seek.
        CONSTRAINT PK_task_tags PRIMARY KEY CLUSTERED (task_id, tag_id),
        -- Deleting a task or a tag removes only the link rows
        CONSTRAINT FK_task_tags_tasks FOREIGN KEY (task_id)
            REFERENCES dbo.tasks (id) ON DELETE CASCADE,
        CONSTRAINT FK_task_tags_tags FOREIGN KEY (tag_id)
            REFERENCES dbo.tags (id) ON DELETE CASCADE
    );
END
GO

/* "Tasks with tag Y" + fast cascade when a tag is deleted */
IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name = N'IX_task_tags_tag_id' AND object_id = OBJECT_ID(N'dbo.task_tags')
)
BEGIN
    CREATE NONCLUSTERED INDEX IX_task_tags_tag_id ON dbo.task_tags (tag_id, task_id);
END
GO

SET NOEXEC OFF;
GO
