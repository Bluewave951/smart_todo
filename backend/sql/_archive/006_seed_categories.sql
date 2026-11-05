/* =========================================================
   006_seed_categories.sql
   Smart Todo - sample categories + link sample tasks (development only)
   Safe to run again: inserts only when dbo.categories is empty
   ========================================================= */

/* Target database guard: Azure SQL cannot switch DB with USE,
   so connect to [free-sql-db-smart-todo] first. Stops if run elsewhere. */
IF DB_NAME() <> N'free-sql-db-smart-todo'
BEGIN
    RAISERROR(N'Wrong database: connect to [free-sql-db-smart-todo] before running this script.', 16, 1);
    SET NOEXEC ON;
END
GO

IF NOT EXISTS (SELECT 1 FROM dbo.categories)
BEGIN
    INSERT INTO dbo.categories (name, color)
    VALUES (N'งาน', '#1E88E5'),
           (N'ส่วนตัว', '#43A047'),
           (N'เรียน', '#FB8C00');

    -- Give the seed tasks from 002 a category / priority / due date (only untouched rows)
    UPDATE t
    SET t.category_id = c.id,
        t.priority    = v.priority,
        t.due_date    = v.due_date,
        t.updated_at  = SYSUTCDATETIME()
    FROM dbo.tasks AS t
    JOIN (VALUES
            (N'เขียนรายงานประจำสัปดาห์',      N'งาน', 'high',   CAST('2026-11-07' AS DATE)),
            (N'Set up SQL Server on Docker', N'เรียน', 'medium', NULL),
            (N'Review Express API contract', N'งาน', 'low',    CAST('2026-11-10' AS DATE))
         ) AS v (title, category, priority, due_date)
        ON v.title = t.title
    JOIN dbo.categories AS c ON c.name = v.category
    WHERE t.category_id IS NULL;
END
GO

-- Check result
SELECT t.id, t.title, t.priority, t.due_date, c.name AS category, t.is_completed
FROM dbo.tasks AS t
LEFT JOIN dbo.categories AS c ON c.id = t.category_id
ORDER BY t.id;

SET NOEXEC OFF;
GO
