/* =========================================================
   008_create_reminders.sql
   Smart Todo - create table dbo.reminders (notify the user about a task at a time)
   Requires: 004 (dbo.tasks)
   Safe to run again: skips objects that already exist

   A background job (e.g. Azure Function timer) is expected to:
     SELECT ... WHERE is_sent = 0 AND remind_at <= SYSUTCDATETIME()
   send the notification, then set is_sent = 1, sent_at = SYSUTCDATETIME().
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

IF OBJECT_ID(N'dbo.reminders', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.reminders
    (
        id         INT          IDENTITY(1,1) NOT NULL,
        task_id    INT          NOT NULL,
        -- When to notify, always UTC (API converts from the user's time zone)
        remind_at  DATETIME2(3) NOT NULL,
        is_sent    BIT          NOT NULL
            CONSTRAINT DF_reminders_is_sent DEFAULT (0),
        sent_at    DATETIME2(3) NULL,
        created_at DATETIME2(3) NOT NULL
            CONSTRAINT DF_reminders_created_at DEFAULT (SYSUTCDATETIME()),

        CONSTRAINT PK_reminders PRIMARY KEY CLUSTERED (id),
        -- Reminders belong to the task: deleting the task deletes its reminders
        CONSTRAINT FK_reminders_tasks FOREIGN KEY (task_id)
            REFERENCES dbo.tasks (id) ON DELETE CASCADE,
        -- sent_at is filled exactly when is_sent = 1
        CONSTRAINT CK_reminders_sent_state CHECK (
            (is_sent = 0 AND sent_at IS NULL) OR (is_sent = 1 AND sent_at IS NOT NULL)
        )
    );
END
GO

/* Reminders of task X (also used by the cascade delete) */
IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name = N'IX_reminders_task_id' AND object_id = OBJECT_ID(N'dbo.reminders')
)
BEGIN
    CREATE NONCLUSTERED INDEX IX_reminders_task_id ON dbo.reminders (task_id, remind_at);
END
GO

/* Background job: "pending reminders that are due" - filtered index keeps only unsent rows */
IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name = N'IX_reminders_pending' AND object_id = OBJECT_ID(N'dbo.reminders')
)
BEGIN
    CREATE NONCLUSTERED INDEX IX_reminders_pending
        ON dbo.reminders (remind_at)
        INCLUDE (task_id)
        WHERE is_sent = 0;
END
GO

SET NOEXEC OFF;
GO
