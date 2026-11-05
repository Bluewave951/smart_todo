/* =========================================================
   003_create_projects.sql
   Smart Todo - create table dbo.projects (a goal that groups many tasks)
   Requires: 001 (dbo.users). Must run before 004 (dbo.tasks references it)
   Safe to run again: skips if the table already exists

   projects vs categories:
   - category = a label for the kind of work (งาน / ส่วนตัว / เรียน)
   - project  = a piece of work with an end (e.g. "Smart Todo App")
   A task can have both, each optional.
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

IF OBJECT_ID(N'dbo.projects', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.projects
    (
        id          INT            IDENTITY(1,1) NOT NULL,
        -- NULL until sign-in exists; NO ACTION: deactivate users instead of deleting
        user_id     INT            NULL,
        name        NVARCHAR(100)  NOT NULL,
        description NVARCHAR(1000) NULL,
        -- Optional UI colour as #RRGGBB
        color       CHAR(7)        NULL,
        -- Hide finished projects without deleting their tasks
        is_archived BIT            NOT NULL
            CONSTRAINT DF_projects_is_archived DEFAULT (0),
        created_at  DATETIME2(3)   NOT NULL
            CONSTRAINT DF_projects_created_at DEFAULT (SYSUTCDATETIME()),
        updated_at  DATETIME2(3)   NOT NULL
            CONSTRAINT DF_projects_updated_at DEFAULT (SYSUTCDATETIME()),

        CONSTRAINT PK_projects PRIMARY KEY CLUSTERED (id),
        CONSTRAINT FK_projects_users FOREIGN KEY (user_id) REFERENCES dbo.users (id),
        -- Project names are unique per user (the index also serves "projects of user X")
        CONSTRAINT UQ_projects_user_name UNIQUE (user_id, name),
        CONSTRAINT CK_projects_name_not_blank CHECK (LEN(LTRIM(name)) > 0),
        CONSTRAINT CK_projects_color_hex CHECK (
            color IS NULL
            OR color LIKE '#[0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f]'
        )
    );
END
GO

SET NOEXEC OFF;
GO
