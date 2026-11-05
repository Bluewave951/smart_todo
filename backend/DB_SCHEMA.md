# Smart Todo — SQL Server Schema Design

> อ้างอิง: [API_DESIGN.md](./API_DESIGN.md)
> ไฟล์ SQL (รันตามลำดับ): [001_create_users](./sql/001_create_users.sql) → [002_create_categories](./sql/002_create_categories.sql) → [003_create_projects](./sql/003_create_projects.sql) → [004_create_tasks](./sql/004_create_tasks.sql) → [005_create_tags](./sql/005_create_tags.sql) → [006_create_task_tags](./sql/006_create_task_tags.sql) → [007_create_checklist_items](./sql/007_create_checklist_items.sql) → [008_create_reminders](./sql/008_create_reminders.sql) → [009_seed_dev](./sql/009_seed_dev.sql) (seed = dev เท่านั้น)
> migration เดิมแบบทีละขั้น (001–006) เก็บไว้ที่ [sql/_archive/](./sql/_archive/) เพื่อดูประวัติ — `npm run db:migrate` ไม่รันโฟลเดอร์นี้
> ฐานข้อมูลเป้าหมาย: Azure SQL Database `db_smart_todo` — รันทั้งหมดด้วย `npm run db:migrate` (ทุกไฟล์รันซ้ำได้)

---

## 0. ภาพรวม Schema (ER Diagram)

```mermaid
erDiagram
    users      |o--o{ projects        : "เป็นเจ้าของ"
    users      |o--o{ tasks           : "เป็นเจ้าของ"
    users      |o--o{ tags            : "เป็นเจ้าของ"
    categories |o--o{ tasks           : "จัดหมวด"
    projects   |o--o{ tasks           : "อยู่ในโปรเจกต์"
    tasks      ||--o{ task_tags       : ""
    tags       ||--o{ task_tags       : ""
    tasks      ||--o{ checklist_items : "มีขั้นตอนย่อย"
    tasks      ||--o{ reminders       : "มีการแจ้งเตือน"

    users {
        INT id PK
        NVARCHAR(254) email UK
        NVARCHAR(100) display_name
        BIT is_active "DEFAULT 1"
    }
    categories {
        INT id PK
        NVARCHAR(100) name UK
        CHAR(7) color "NULL"
    }
    projects {
        INT id PK
        INT user_id FK "NULL"
        NVARCHAR(100) name "UK ต่อ user"
        NVARCHAR(1000) description "NULL"
        CHAR(7) color "NULL"
        BIT is_archived "DEFAULT 0"
    }
    tasks {
        INT id PK
        NVARCHAR(200) title
        NVARCHAR(1000) description "NULL"
        BIT is_completed "DEFAULT 0"
        VARCHAR(10) priority "high | medium | low"
        DATE due_date "NULL"
        INT category_id FK "NULL, SET NULL"
        INT project_id FK "NULL, SET NULL"
        INT user_id FK "NULL"
    }
    tags {
        INT id PK
        INT user_id FK "NULL"
        NVARCHAR(50) name "UK ต่อ user"
        CHAR(7) color "NULL"
    }
    task_tags {
        INT task_id PK,FK "CASCADE"
        INT tag_id PK,FK "CASCADE"
    }
    checklist_items {
        INT id PK
        INT task_id FK "CASCADE"
        NVARCHAR(200) title
        BIT is_completed "DEFAULT 0"
        INT sort_order "DEFAULT 0"
    }
    reminders {
        INT id PK
        INT task_id FK "CASCADE"
        DATETIME2 remind_at "UTC"
        BIT is_sent "DEFAULT 0"
        DATETIME2 sent_at "NULL"
    }
```

> ทุกตารางมี `created_at` (และตารางที่แก้ไขได้มี `updated_at`) เป็น `DATETIME2(3)` UTC — ละไว้ในแผนภาพเพื่อให้อ่านง่าย
> ชื่อตารางใช้ snake_case ตัวพิมพ์เล็ก (SQL Server ไม่สนตัวพิมพ์ใหญ่/เล็กของชื่อ: `Tasks` = `tasks`)

| ความสัมพันธ์ | ลบฝั่ง "1" แล้วเกิดอะไรขึ้น |
| ------------ | ------------------------ |
| category / project → tasks | task **ยังอยู่**, `category_id` / `project_id` → `NULL` (`ON DELETE SET NULL`) |
| task → checklist_items, reminders, task_tags | ถูกลบตาม (`ON DELETE CASCADE`) — เป็นส่วนหนึ่งของ task |
| tag → task_tags | ลบเฉพาะการผูก ตัว task ไม่หาย (`CASCADE`) |
| user → projects, tasks, tags | **ลบไม่ได้** ถ้ายังมีข้อมูล (`NO ACTION`) → ใช้ `is_active = 0` แทน |


## 1. ตาราง `dbo.tasks`

| Column         | Type            | Null | Default              | หมายเหตุ                                   |
| -------------- | --------------- | ---- | -------------------- | ------------------------------------------ |
| `id`           | `INT IDENTITY(1,1)` | NO | auto               | Primary Key (clustered)                    |
| `title`        | `NVARCHAR(200)` | NO   | –                    | `NVARCHAR` รองรับภาษาไทย; CHECK ห้ามเป็นค่าว่าง |
| `description`  | `NVARCHAR(1000)`| YES  | `NULL`               | รายละเอียดเพิ่มเติม                           |
| `is_completed` | `BIT`           | NO   | `0`                  | `0` = ยังไม่เสร็จ, `1` = เสร็จแล้ว            |
| `priority`     | `VARCHAR(10)`   | NO   | `'medium'`           | `high` / `medium` / `low` (หัวข้อ 2.3)       |
| `due_date`     | `DATE`          | YES  | `NULL`               | วันครบกำหนด (หัวข้อ 2.3)                      |
| `category_id`  | `INT`           | YES  | `NULL`               | FK → `categories.id` `ON DELETE SET NULL`     |
| `project_id`   | `INT`           | YES  | `NULL`               | FK → `projects.id` `ON DELETE SET NULL` (หัวข้อ 2.4) |
| `user_id`      | `INT`           | YES  | `NULL`               | FK → `users.id` (NO ACTION) เจ้าของ task (หัวข้อ 2.4) |
| `created_at`   | `DATETIME2(3)`  | NO   | `SYSUTCDATETIME()`   | เวลา UTC ความละเอียดระดับมิลลิวินาที          |
| `updated_at`   | `DATETIME2(3)`  | NO   | `SYSUTCDATETIME()`   | API ตั้งเป็น `SYSUTCDATETIME()` ทุกครั้งที่ UPDATE |

### เหตุผลการออกแบบ
- **`SYSUTCDATETIME()`** แทน `GETDATE()` → ได้เวลา UTC เสมอ ไม่ขึ้นกับ timezone ของเครื่อง server
- **`DATETIME2(3)`** → ความละเอียดตรงกับ JavaScript `Date` (มิลลิวินาที) และใช้พื้นที่น้อยกว่า `DATETIME2(7)`
- **ตั้งชื่อ constraint เอง** (`PK_tasks`, `DF_tasks_*`, `CK_tasks_*`, `FK_tasks_categories`) → แก้ไข / ลบภายหลังได้ง่าย และ API ใช้ชื่อเหล่านี้แปลง SQL error เป็น 400 / 409
- **CHECK `title` ไม่ว่าง** → ป้องกันซ้ำอีกชั้นนอกเหนือจาก validation ของ API
- **Index `(is_completed, created_at DESC)`** → รองรับ `GET /api/tasks?isCompleted=false` ที่เรียงตามวันที่สร้างล่าสุด
- **สคริปต์รันซ้ำได้** (`IF OBJECT_ID ... IS NULL`) → เหมาะกับ CI/CD
- **นิยามตารางอยู่ในไฟล์เดียว** (`004_create_tasks.sql`) → อ่านโครงสร้างได้ในที่เดียว เหมาะกับการสร้างฐานข้อมูลใหม่

> ⚠️ Part 1 ของ `004_create_tasks.sql` **ข้าม** การสร้างถ้ามีตารางอยู่แล้ว (Part 2 เพิ่มเฉพาะ `project_id` / `user_id`) — ฐานข้อมูลที่สร้างจาก `_archive/001_create_tasks.sql` อย่างเดียวต้องรัน `_archive/003` → `004` → `005` ครั้งเดียวก่อน
> ต่อไปถ้าต้องแก้ตารางที่มีข้อมูลจริงแล้ว ให้เพิ่มไฟล์ใหม่ (เช่น `004_add_xxx.sql`) ที่ใช้ `IF COL_LENGTH(...) IS NULL ALTER TABLE ...` หรือเพิ่มใน Part 2 ของไฟล์ 004

---

## 2. CREATE TABLE (`004_create_tasks.sql`)

```sql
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

-- + index: IX_tasks_is_completed_created_at, IX_tasks_category_id, IX_tasks_open_due_date,
--           IX_tasks_project_id, IX_tasks_user_id
```

**ตรวจแล้ว:** สร้างจากไฟล์ `001`–`008` ใหม่ใน schema ชั่วคราวบน Azure (ใน transaction แล้ว rollback) เทียบกับตาราง `dbo` ที่สร้างจาก migration เดิม — คอลัมน์ / default / constraint / FK / index **ตรงกันทุกจุด**

---

## 2.2 ตาราง `dbo.categories` (`002_create_categories.sql`)

| Column       | Type                | Null | Default            | หมายเหตุ                                      |
| ------------ | ------------------- | ---- | ------------------ | --------------------------------------------- |
| `id`         | `INT IDENTITY(1,1)` | NO   | auto               | Primary Key (`PK_categories`)                 |
| `name`       | `NVARCHAR(100)`     | NO   | –                  | `UQ_categories_name` ห้ามซ้ำ (ไม่สนตัวพิมพ์เล็ก/ใหญ่ตาม collation), `CK_categories_name_not_blank` |
| `color`      | `CHAR(7)`           | YES  | `NULL`             | สีสำหรับ UI รูปแบบ `#RRGGBB` (`CK_categories_color_hex`) |
| `created_at` | `DATETIME2(3)`      | NO   | `SYSUTCDATETIME()` | UTC                                           |
| `updated_at` | `DATETIME2(3)`      | NO   | `SYSUTCDATETIME()` | API ตั้งใหม่ทุกครั้งที่ UPDATE                   |

## 2.3 คอลัมน์ `priority`, `due_date`, `category_id` และ index ของ `dbo.tasks`

| Column        | Type          | Null | Default    | หมายเหตุ                                                 |
| ------------- | ------------- | ---- | ---------- | -------------------------------------------------------- |
| `priority`    | `VARCHAR(10)` | NO   | `'medium'` | `CK_tasks_priority`: `high` / `medium` / `low` ตรงกับแถบสีใน UI (แดง/ส้ม/เขียว) |
| `due_date`    | `DATE`        | YES  | `NULL`     | วันครบกำหนด (เก็บเฉพาะวัน ไม่มีเวลา → ไม่มีปัญหา timezone)  |
| `category_id` | `INT`         | YES  | `NULL`     | `FK_tasks_categories` → `categories.id`, `ON DELETE SET NULL` |

**Index เพิ่มเติม**

| Index | คอลัมน์ | ใช้กับ |
| ----- | ------- | ------ |
| `IX_tasks_category_id` | `(category_id, is_completed, created_at DESC)` INCLUDE `(title, priority, due_date)` | ดู task ตามหมวด + ทำให้ตรวจ FK ตอนลบ category เร็ว |
| `IX_tasks_open_due_date` | `(due_date)` INCLUDE `(title, priority, category_id)` **filtered** `WHERE is_completed = 0 AND due_date IS NOT NULL` | หา task ที่ยังไม่เสร็จและใกล้ครบกำหนด / เลยกำหนด — index เล็กเพราะเก็บเฉพาะแถวที่ต้องใช้ |

### เหตุผลการออกแบบ
- **`priority` เป็น `VARCHAR` + CHECK** แทนตารางแยกหรือตัวเลข → อ่านค่าตรง ๆ ได้ทั้งใน DB และ JSON, มีแค่ 3 ค่าที่ไม่เปลี่ยนบ่อย; ถ้าต้องเรียงตามความสำคัญใช้ `ORDER BY CASE priority WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END`
- **`due_date` เป็น `DATE`** → requirement คือ "วันครบกำหนด" ถ้าอนาคตต้องการเวลาด้วยให้เพิ่มไฟล์ migration ใหม่เปลี่ยนเป็น `DATETIME2(3)` (UTC)
- **`ON DELETE SET NULL`** → ลบหมวดผิดก็ไม่ทำให้งานของผู้ใช้หาย
- **ตาราง `categories` ยังไม่มี `user_id`** → เมื่อทำระบบหลายผู้ใช้ (หัวข้อ 5) ต้องเพิ่ม `user_id` ให้ `categories` ด้วย และเปลี่ยน UNIQUE เป็น `(user_id, name)`

### ตัวอย่าง Query

```sql
-- task ที่ยังไม่เสร็จและเลยกำหนดแล้ว (ใช้ IX_tasks_open_due_date)
SELECT id, title, priority, due_date
FROM dbo.tasks
WHERE is_completed = 0 AND due_date IS NOT NULL
  AND due_date < CAST(SYSUTCDATETIME() AS DATE)
ORDER BY due_date;

-- จำนวน task ต่อหมวด (รวม task ที่ไม่มีหมวด)
SELECT ISNULL(c.name, N'(ไม่มีหมวด)') AS category,
       COUNT(*) AS total,
       SUM(CASE WHEN t.is_completed = 0 THEN 1 ELSE 0 END) AS open_tasks
FROM dbo.tasks AS t
LEFT JOIN dbo.categories AS c ON c.id = t.category_id
GROUP BY c.name;
```

> ⚠️ "วันนี้" ใน query ข้างบนคือวันตามเวลา UTC — ถ้าผู้ใช้อยู่ไทย (UTC+7) ให้ API ส่งวันที่ปัจจุบันของผู้ใช้เป็น parameter แทน

**ทดสอบแล้วบน Azure SQL (`db_smart_todo`)**: priority ผิดค่า / `category_id` ที่ไม่มีอยู่ / สีผิดรูปแบบ / ชื่อหมวดซ้ำหรือว่าง ถูกปฏิเสธทั้งหมด; ลบ category แล้ว task ยังอยู่และ `category_id = NULL`; รัน `npm run db:migrate` ซ้ำได้โดยข้อมูลไม่ซ้ำ

---

## 2.4 ตารางเพิ่มเติม: users, projects, tags, task_tags, checklist_items, reminders

| ตาราง | ใช้ทำอะไร | จุดสำคัญ |
| ----- | -------- | ------- |
| `users` (001) | เจ้าของข้อมูล | `email` UNIQUE + CHECK รูปแบบ, `display_name` ห้ามว่าง, `is_active` สำหรับ soft delete; **ไม่มีคอลัมน์รหัสผ่าน** (วางแผนใช้ Microsoft Entra ID / ผู้ให้บริการ login ภายนอก) |
| `projects` (003) | กลุ่มงานที่มีเป้าหมาย/จบได้ เช่น "Smart Todo App" | ต่างจาก category (ประเภทงาน) — task มีได้ทั้งคู่; ชื่อห้ามซ้ำ**ต่อ user** (`UQ_projects_user_name`); `is_archived` ซ่อนโปรเจกต์ที่จบแล้ว |
| `tags` (005) | ป้ายกำกับอิสระ 1 task มีได้หลาย tag | ชื่อห้ามซ้ำต่อ user (`UQ_tags_user_name`) |
| `task_tags` (006) | ตารางเชื่อม many-to-many | PK `(task_id, tag_id)` กันผูกซ้ำ; index `(tag_id, task_id)` สำหรับ "task ที่มี tag นี้" |
| `checklist_items` (007) | ขั้นตอนย่อยใน task | `sort_order` ≥ 0 เรียงลำดับ; index `(task_id, sort_order, id)` |
| `reminders` (008) | แจ้งเตือน task ตามเวลา | `remind_at` เป็น **UTC** (08:00 ไทย = 01:00 UTC); CHECK ให้ `sent_at` มีค่าเมื่อ `is_sent = 1` เท่านั้น; filtered index `IX_reminders_pending` (`WHERE is_sent = 0`) สำหรับ background job |

**`tasks` เพิ่ม** `project_id` (FK → projects, `SET NULL`) และ `user_id` (FK → users, `NO ACTION`) พร้อม index `IX_tasks_project_id`, `IX_tasks_user_id`
— ไฟล์ `004_create_tasks.sql` ยังเป็นนิยามตาราง tasks ไฟล์เดียว: Part 1 สร้างตารางครบบนฐานข้อมูลใหม่, Part 2 เพิ่ม 2 คอลัมน์นี้ให้ตารางที่มีอยู่แล้ว (`IF COL_LENGTH ... IS NULL`)

### เหตุผลการออกแบบ
- **`user_id` เป็น `NULL` ได้** → API ปัจจุบันยังไม่มี login จึงยังสร้าง task ได้ตามเดิม; เมื่อมี login ค่อยเพิ่ม migration เปลี่ยนเป็น `NOT NULL` (ดูหัวข้อ 5)
- **FK ไปที่ `users` เป็น `NO ACTION`** → SQL Server ไม่อนุญาตให้มี cascade หลายเส้นทางมาที่ตารางเดียวกัน (เช่น users→tasks→task_tags และ users→tags→task_tags = error 1785) และการลบ user ทีเดียวแล้วข้อมูลหายหมดเสี่ยงเกินไป
- **`UNIQUE (user_id, name)`** → ผู้ใช้ต่างคนตั้งชื่อ project / tag ซ้ำกันได้ (SQL Server นับ `NULL` เป็นค่าเดียวกันใน UNIQUE จึงกันชื่อซ้ำของข้อมูลที่ยังไม่มีเจ้าของด้วย)
- **`reminders` แยกตาราง** แทนคอลัมน์ใน tasks → 1 task เตือนได้หลายครั้ง และ job ค้นหาเฉพาะที่ยังไม่ส่งได้เร็ว
- **`categories` ยังไม่มี `user_id`** → ตอนนี้ใช้ร่วมกันทุกคน (API `/api/categories` ทำงานเหมือนเดิม)

### ตัวอย่าง Query
```sql
-- task ของ user พร้อม tag ทั้งหมด (คั่นด้วย comma)
SELECT t.id, t.title,
       (SELECT STRING_AGG(g.name, N', ') FROM dbo.task_tags tt JOIN dbo.tags g ON g.id = tt.tag_id
         WHERE tt.task_id = t.id) AS tags
FROM dbo.tasks t
WHERE t.user_id = @userId;

-- ความคืบหน้า checklist ของแต่ละ task
SELECT task_id, SUM(CAST(is_completed AS INT)) AS done, COUNT(*) AS total
FROM dbo.checklist_items
GROUP BY task_id;

-- background job: แจ้งเตือนที่ถึงเวลาแล้วและยังไม่ส่ง (ใช้ IX_reminders_pending)
SELECT r.id, r.task_id, r.remind_at
FROM dbo.reminders r
WHERE r.is_sent = 0 AND r.remind_at <= SYSUTCDATETIME();
```

**ทดสอบแล้วบน Azure SQL** (ใน transaction แล้ว rollback): email ซ้ำ (ต่างตัวพิมพ์) / email ผิดรูปแบบ / ชื่อ project ซ้ำใน user เดียวกัน / ผูก tag ซ้ำ / checklist ว่าง / reminder `is_sent=1` ไม่มี `sent_at` → ถูกปฏิเสธ; ชื่อ tag เดียวกันต่าง user → ได้; ลบ user ที่มีข้อมูล → ถูกปฏิเสธ; ลบ project → task อยู่ครบ `project_id = NULL`; ลบ tag → ลบแค่การผูก; ลบ task → checklist / reminders / การผูก tag หายตาม
สร้างใหม่จาก 001–008 ใน schema ชั่วคราว เทียบกับ `dbo` ที่อัปเกรดจริง → **ตรงกันทุกจุด**

---

## 3. ตัวอย่าง INSERT 3 แถว

```sql
-- 1) ใช้ค่า default ทั้งหมด (is_completed = 0, created_at = เวลาปัจจุบันแบบ UTC)
INSERT INTO dbo.tasks (title)
VALUES (N'เขียนรายงานประจำสัปดาห์');

-- 2) task ที่ทำเสร็จแล้ว
INSERT INTO dbo.tasks (title, is_completed)
VALUES (N'Set up SQL Server on Docker', 1);

-- 3) ระบุ created_at เอง (ต้องเป็นเวลา UTC)
INSERT INTO dbo.tasks (title, is_completed, created_at)
VALUES (N'Review Express API contract', 0, '2026-11-01T02:30:00.000');
```

> ต้องใส่ prefix **`N'...'`** ทุกครั้งที่เป็นข้อความภาษาไทย ไม่เช่นนั้นจะถูกบันทึกเป็น `???`
> ใน API ให้ใช้ `OUTPUT INSERTED.*` เพื่อได้แถวที่สร้างกลับมาในคำสั่งเดียว (ไม่ต้อง SELECT ซ้ำ)

**ผลลัพธ์ที่คาดหวัง**

| id | title                         | is_completed | created_at               |
| -- | ----------------------------- | ------------ | ------------------------ |
| 1  | เขียนรายงานประจำสัปดาห์          | 0            | 2026-11-03 09:00:00.000  |
| 2  | Set up SQL Server on Docker   | 1            | 2026-11-03 09:00:00.010  |
| 3  | Review Express API contract   | 0            | 2026-11-01 02:30:00.000  |

---

## 4. การแมประหว่าง DB ⇄ API JSON

| SQL Server (snake_case) | API JSON (camelCase) | การแปลง                                   |
| ----------------------- | -------------------- | ----------------------------------------- |
| `id`                    | `id`                 | –                                         |
| `title`                 | `title`              | –                                         |
| `is_completed`          | `isCompleted`        | `BIT` → `boolean` (driver `mssql` แปลงให้) |
| `created_at`            | `createdAt`          | `DATETIME2` → ISO string (`toISOString()`) |
| `description`           | `description`        | `NULL` → `null`                            |
| `updated_at`            | `updatedAt`          | `DATETIME2` → ISO string (`toISOString()`) |
| `priority`              | `priority`           | –                                          |
| `due_date`              | `dueDate`            | `DATE` → `"YYYY-MM-DD"` (`toISOString().slice(0, 10)`); รับเข้าแปลงเป็น `Date` เวลา 00:00 UTC |
| `category_id`           | `categoryId`         | `NULL` → `null`                            |
| `categories.*`          | `Category`           | `id`, `name`, `color`, `createdAt`, `updatedAt` (`mapRowToCategory`) |

> ไลบรารี `mssql` ตั้งค่า `options.useUTC = true` เป็นค่าเริ่มต้น → ค่า `DATETIME2` / `DATE` ถูกตีความเป็น UTC ถูกต้อง ไม่ควรปิด (ถ้าปิด `dueDate` อาจเลื่อนไป 1 วัน)
> แนะนำทำการแปลงใน repository layer ที่เดียว (ฟังก์ชัน `mapRowToTask`, `mapRowToCategory`) เพื่อไม่ให้ชื่อ snake_case หลุดออกไปถึง controller

---

## 5. การเพิ่ม `user_id` ในอนาคต (รองรับหลายผู้ใช้)

> **สถานะ (2026-11-04):** ตาราง `users` และคอลัมน์ `user_id` (แบบ `NULL` ได้) ใน `tasks` / `projects` / `tags` สร้างแล้ว (หัวข้อ 2.4) — ขั้นตอนด้านล่างที่ยังเหลือคือ backfill, เปลี่ยนเป็น `NOT NULL`, เพิ่ม `user_id` ให้ `categories` และแก้ API ให้กรองด้วย `user_id` จาก token

เมื่อระบบมี login แต่ละ task ต้องเป็นของผู้ใช้คนใดคนหนึ่ง ควรทำเป็น **migration ใหม่** (ไม่แก้ไฟล์ 001 เดิม) เพราะฐานข้อมูลจริงอาจมีข้อมูลอยู่แล้ว

### 5.1 ขั้นตอน Migration (`004_add_user_id_to_tasks.sql`)

```sql
-- Step 1: สร้างตาราง users (ถ้ายังไม่มี)
CREATE TABLE dbo.users
(
    id         INT            IDENTITY(1,1) NOT NULL,
    email      NVARCHAR(254)  NOT NULL,
    created_at DATETIME2(3)   NOT NULL
        CONSTRAINT DF_users_created_at DEFAULT (SYSUTCDATETIME()),
    CONSTRAINT PK_users PRIMARY KEY CLUSTERED (id),
    CONSTRAINT UQ_users_email UNIQUE (email)
);
GO

-- Step 2: เพิ่มคอลัมน์แบบ NULL ก่อน (ตารางที่มีข้อมูลอยู่แล้วจะเพิ่ม NOT NULL ทันทีไม่ได้)
ALTER TABLE dbo.tasks ADD user_id INT NULL;
GO

-- Step 3: Backfill — ย้าย task เดิมทั้งหมดให้เป็นของผู้ใช้ตั้งต้น
INSERT INTO dbo.users (email) VALUES (N'legacy-owner@example.local');
UPDATE dbo.tasks
SET user_id = (SELECT id FROM dbo.users WHERE email = N'legacy-owner@example.local')
WHERE user_id IS NULL;
GO

-- Step 4: บังคับ NOT NULL เมื่อทุกแถวมีค่าแล้ว
ALTER TABLE dbo.tasks ALTER COLUMN user_id INT NOT NULL;
GO

-- Step 5: Foreign Key — ลบ user แล้ว task ของเขาถูกลบตาม
ALTER TABLE dbo.tasks
    ADD CONSTRAINT FK_tasks_users
    FOREIGN KEY (user_id) REFERENCES dbo.users (id)
    ON DELETE CASCADE;
GO

-- Step 6: ปรับ index ให้ขึ้นต้นด้วย user_id (ทุก query จะกรองด้วย user_id เสมอ)
DROP INDEX IX_tasks_is_completed_created_at ON dbo.tasks;
CREATE NONCLUSTERED INDEX IX_tasks_user_is_completed_created_at
    ON dbo.tasks (user_id, is_completed, created_at DESC)
    INCLUDE (title);
GO
```

### 5.2 ข้อควรพิจารณา

| หัวข้อ | คำแนะนำ |
| ------ | ------- |
| **ชนิดข้อมูล** | `user_id` ต้องเป็นชนิดเดียวกับ `users.id` — ถ้าใช้ระบบยืนยันตัวตนภายนอก (เช่น Azure AD / Auth0) ที่ id เป็น GUID ให้ใช้ `UNIQUEIDENTIFIER` หรือ `NVARCHAR(128)` แทน `INT` |
| **ON DELETE** | `CASCADE` = ลบ user แล้ว task หายด้วย; ถ้าต้องเก็บประวัติให้ใช้ `NO ACTION` แล้วทำ soft delete user แทน |
| **ทำใน transaction** | ควรครอบ Step 2–6 ด้วย `BEGIN TRAN ... COMMIT` และทดสอบบนฐานข้อมูล staging ก่อน production |
| **Downtime** | ตารางใหญ่มาก: backfill เป็นชุด ๆ (`UPDATE TOP (5000) ...` วนลูป) เพื่อไม่ให้ lock ตารางนาน |

### 5.3 ผลกระทบต่อ API Contract

- **ไม่เพิ่ม `userId` ใน request body** — server อ่าน `user_id` จาก token ที่ยืนยันตัวตนแล้ว (เช่น JWT) เท่านั้น ป้องกันการปลอมเป็นผู้ใช้อื่น (กฎ "ห้ามส่งฟิลด์ที่ไม่รู้จัก" ใน API_DESIGN.md รองรับอยู่แล้ว)
- **ทุก query ต้องมี `WHERE user_id = @userId`** รวมถึง UPDATE และ DELETE เช่น
  ```sql
  UPDATE dbo.tasks
  SET title = @title, description = @description,
      is_completed = @isCompleted, updated_at = SYSUTCDATETIME()
  OUTPUT INSERTED.*
  WHERE id = @id AND user_id = @userId;
  ```
- **task ของผู้อื่นให้ตอบ `404 TASK_NOT_FOUND`** (ไม่ใช่ `403`) เพื่อไม่เปิดเผยว่า id นั้นมีอยู่จริง
- เพิ่ม status `401 UNAUTHORIZED` ให้ทุก endpoint เมื่อไม่มี token หรือ token ไม่ถูกต้อง
