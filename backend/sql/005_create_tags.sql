/* =========================================================
   005_create_tags.sql
   Smart Todo - create table dbo.tags (free labels, many per task via dbo.task_tags)
   Requires: 001 (dbo.users)
   Safe to run again: skips if the table already exists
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

IF OBJECT_ID(N'dbo.tags', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.tags
    (
        id         INT           IDENTITY(1,1) NOT NULL,
        -- NULL until sign-in exists; NO ACTION: deactivate users instead of deleting
        user_id    INT           NULL,
        name       NVARCHAR(50)  NOT NULL,
        -- Optional UI colour as #RRGGBB
        color      CHAR(7)       NULL,
        created_at DATETIME2(3)  NOT NULL
            CONSTRAINT DF_tags_created_at DEFAULT (SYSUTCDATETIME()),

        CONSTRAINT PK_tags PRIMARY KEY CLUSTERED (id),
        CONSTRAINT FK_tags_users FOREIGN KEY (user_id) REFERENCES dbo.users (id),
        -- Tag names are unique per user (the index also serves "tags of user X")
        CONSTRAINT UQ_tags_user_name UNIQUE (user_id, name),
        CONSTRAINT CK_tags_name_not_blank CHECK (LEN(LTRIM(name)) > 0),
        CONSTRAINT CK_tags_color_hex CHECK (
            color IS NULL
            OR color LIKE '#[0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f]'
        )
    );
END
GO

SET NOEXEC OFF;
GO
