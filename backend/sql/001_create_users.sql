/* =========================================================
   001_create_users.sql
   Smart Todo - create table dbo.users (owners of tasks / projects / tags)
   Must run first: projects, tasks and tags reference this table
   Safe to run again: skips if the table already exists

   No password column on purpose: sign-in is planned via an external
   identity provider (e.g. Microsoft Entra ID). Add credentials in a later
   migration only if the API will handle passwords itself.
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

IF OBJECT_ID(N'dbo.users', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.users
    (
        id           INT            IDENTITY(1,1) NOT NULL,
        -- 254 = max length of an e-mail address (RFC 5321)
        email        NVARCHAR(254)  NOT NULL,
        display_name NVARCHAR(100)  NOT NULL,
        -- Soft delete: deactivate instead of deleting (user FKs are NO ACTION)
        is_active    BIT            NOT NULL
            CONSTRAINT DF_users_is_active DEFAULT (1),
        created_at   DATETIME2(3)   NOT NULL
            CONSTRAINT DF_users_created_at DEFAULT (SYSUTCDATETIME()),
        updated_at   DATETIME2(3)   NOT NULL
            CONSTRAINT DF_users_updated_at DEFAULT (SYSUTCDATETIME()),

        CONSTRAINT PK_users PRIMARY KEY CLUSTERED (id),
        -- One account per e-mail (collation is case-insensitive)
        CONSTRAINT UQ_users_email UNIQUE (email),
        CONSTRAINT CK_users_email_format CHECK (email LIKE N'%_@_%._%' AND email NOT LIKE N'% %'),
        CONSTRAINT CK_users_display_name_not_blank CHECK (LEN(LTRIM(display_name)) > 0)
    );
END
GO

SET NOEXEC OFF;
GO
