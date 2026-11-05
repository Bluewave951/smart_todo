/* =========================================================
   002_create_categories.sql
   Smart Todo - create table dbo.categories (task lists / groups)
   Must run before 004 (dbo.tasks references this table)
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

IF OBJECT_ID(N'dbo.categories', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.categories
    (
        id         INT            IDENTITY(1,1) NOT NULL,
        name       NVARCHAR(100)  NOT NULL,
        -- Optional UI colour as #RRGGBB, e.g. #1E88E5
        color      CHAR(7)        NULL,
        created_at DATETIME2(3)   NOT NULL
            CONSTRAINT DF_categories_created_at DEFAULT (SYSUTCDATETIME()),
        updated_at DATETIME2(3)   NOT NULL
            CONSTRAINT DF_categories_updated_at DEFAULT (SYSUTCDATETIME()),

        CONSTRAINT PK_categories PRIMARY KEY CLUSTERED (id),
        -- Category names are unique (default collation is case-insensitive)
        CONSTRAINT UQ_categories_name UNIQUE (name),
        CONSTRAINT CK_categories_name_not_blank CHECK (LEN(LTRIM(name)) > 0),
        CONSTRAINT CK_categories_color_hex CHECK (
            color IS NULL
            OR color LIKE '#[0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f]'
        )
    );
END
GO

SET NOEXEC OFF;
GO
