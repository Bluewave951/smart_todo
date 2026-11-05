/* =========================================================
   009_seed_dev.sql
   Smart Todo - sample data for every table (development only)
   Safe to run again: each table is seeded only when it is empty
   ========================================================= */

/* Target database guard: Azure SQL cannot switch DB with USE,
   so connect to [db_smart_todo] first. Stops if run elsewhere. */
IF DB_NAME() <> N'db_smart_todo'
BEGIN
    RAISERROR(N'Wrong database: connect to [db_smart_todo] before running this script.', 16, 1);
    SET NOEXEC ON;
END
GO

IF NOT EXISTS (SELECT 1 FROM dbo.categories)
BEGIN
    INSERT INTO dbo.categories (name, color)
    VALUES (N'งาน', '#1E88E5'),
           (N'ส่วนตัว', '#43A047'),
           (N'เรียน', '#FB8C00');
END
GO

IF NOT EXISTS (SELECT 1 FROM dbo.tasks)
BEGIN
    INSERT INTO dbo.tasks (title, is_completed, priority, due_date, category_id, created_at, updated_at)
    SELECT v.title, v.is_completed, v.priority, v.due_date, c.id, v.created_at, v.created_at
    FROM (VALUES
            (N'เขียนรายงานประจำสัปดาห์',      CAST(0 AS BIT), 'high',   CAST('2026-11-07' AS DATE), N'งาน',
             CAST('2026-11-03T09:00:00.000' AS DATETIME2(3))),
            (N'Set up SQL Server on Docker', CAST(1 AS BIT), 'medium', NULL,                       N'เรียน',
             CAST('2026-11-02T09:00:00.000' AS DATETIME2(3))),
            (N'Review Express API contract', CAST(0 AS BIT), 'low',    CAST('2026-11-10' AS DATE), N'งาน',
             CAST('2026-11-01T02:30:00.000' AS DATETIME2(3)))
         ) AS v (title, is_completed, priority, due_date, category, created_at)
    LEFT JOIN dbo.categories AS c ON c.name = v.category;
END
GO

IF NOT EXISTS (SELECT 1 FROM dbo.users)
BEGIN
    INSERT INTO dbo.users (email, display_name)
    VALUES (N'demo@smart-todo.local', N'Demo User');
END
GO

/* Project owned by the demo user; the 3 sample tasks become the demo user's
   (only rows that are still unassigned, and only on the first run) */
IF NOT EXISTS (SELECT 1 FROM dbo.projects)
BEGIN
    DECLARE @demo INT = (SELECT id FROM dbo.users WHERE email = N'demo@smart-todo.local');

    INSERT INTO dbo.projects (user_id, name, description, color)
    VALUES (@demo, N'Smart Todo App', N'โปรเจกต์ฝึก DevOps: API + Azure SQL', '#8E24AA');

    UPDATE t
    SET t.user_id    = @demo,
        t.project_id = CASE WHEN t.title = N'เขียนรายงานประจำสัปดาห์' THEN NULL ELSE p.id END,
        t.updated_at = SYSUTCDATETIME()
    FROM dbo.tasks AS t
    CROSS JOIN dbo.projects AS p
    WHERE p.name = N'Smart Todo App' AND p.user_id = @demo
      AND t.user_id IS NULL AND t.project_id IS NULL
      AND t.title IN (N'เขียนรายงานประจำสัปดาห์', N'Set up SQL Server on Docker', N'Review Express API contract');
END
GO

IF NOT EXISTS (SELECT 1 FROM dbo.tags)
BEGIN
    INSERT INTO dbo.tags (user_id, name, color)
    SELECT u.id, v.name, v.color
    FROM dbo.users AS u
    CROSS JOIN (VALUES (N'ด่วน', '#E53935'), (N'backend', '#3949AB'), (N'database', '#00897B')) AS v (name, color)
    WHERE u.email = N'demo@smart-todo.local';
END
GO

IF NOT EXISTS (SELECT 1 FROM dbo.task_tags)
BEGIN
    INSERT INTO dbo.task_tags (task_id, tag_id)
    SELECT t.id, g.id
    FROM (VALUES
            (N'เขียนรายงานประจำสัปดาห์',      N'ด่วน'),
            (N'Set up SQL Server on Docker', N'database'),
            (N'Set up SQL Server on Docker', N'backend'),
            (N'Review Express API contract', N'backend')
         ) AS v (title, tag)
    JOIN dbo.tasks AS t ON t.title = v.title
    JOIN dbo.tags  AS g ON g.name = v.tag;
END
GO

IF NOT EXISTS (SELECT 1 FROM dbo.checklist_items)
BEGIN
    INSERT INTO dbo.checklist_items (task_id, title, is_completed, sort_order)
    SELECT t.id, v.title, v.is_completed, v.sort_order
    FROM (VALUES
            (N'ตรวจ status code ทุก endpoint',  CAST(1 AS BIT), 0),
            (N'ตรวจรูปแบบ error response',       CAST(0 AS BIT), 1),
            (N'อัปเดต API_DESIGN.md',            CAST(0 AS BIT), 2)
         ) AS v (title, is_completed, sort_order)
    JOIN dbo.tasks AS t ON t.title = N'Review Express API contract';
END
GO

IF NOT EXISTS (SELECT 1 FROM dbo.reminders)
BEGIN
    -- remind_at is UTC: 01:00 UTC = 08:00 in Thailand (UTC+7)
    INSERT INTO dbo.reminders (task_id, remind_at, is_sent, sent_at)
    SELECT t.id, v.remind_at, v.is_sent, v.sent_at
    FROM (VALUES
            (N'เขียนรายงานประจำสัปดาห์',      CAST('2026-11-07T01:00:00.000' AS DATETIME2(3)), CAST(0 AS BIT), CAST(NULL AS DATETIME2(3))),
            (N'Set up SQL Server on Docker', CAST('2026-11-02T01:00:00.000' AS DATETIME2(3)), CAST(1 AS BIT), CAST('2026-11-02T01:00:05.000' AS DATETIME2(3)))
         ) AS v (title, remind_at, is_sent, sent_at)
    JOIN dbo.tasks AS t ON t.title = v.title;
END
GO

-- Check result: one row per task with everything attached
SELECT t.id, t.title, t.priority, t.due_date,
       c.name AS category, p.name AS project, u.email AS owner,
       (SELECT STRING_AGG(g.name, N', ') FROM dbo.task_tags AS tt JOIN dbo.tags AS g ON g.id = tt.tag_id
         WHERE tt.task_id = t.id) AS tags,
       (SELECT COUNT(*) FROM dbo.checklist_items AS ci WHERE ci.task_id = t.id) AS checklist,
       (SELECT COUNT(*) FROM dbo.reminders AS r WHERE r.task_id = t.id AND r.is_sent = 0) AS pending_reminders
FROM dbo.tasks AS t
LEFT JOIN dbo.categories AS c ON c.id = t.category_id
LEFT JOIN dbo.projects   AS p ON p.id = t.project_id
LEFT JOIN dbo.users      AS u ON u.id = t.user_id
ORDER BY t.id;

SET NOEXEC OFF;
GO
