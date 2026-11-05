# Smart Todo — REST API Design

> **สถานะ:** Implemented — เอกสารนี้ตรงกับโค้ดใน `src/` (อัปเดต 2026-11-04)
> **Stack:** Node.js 24 + Express 5 (TypeScript) + Microsoft SQL Server (`mssql`)
> **Base URL:** `/api/tasks`, `/api/categories`
> **Schema:** ดู [DB_SCHEMA.md](./DB_SCHEMA.md)

---

## 1. ภาพรวม Endpoint

| Method | Path              | หน้าที่                                     | Success Status   |
| ------ | ----------------- | ------------------------------------------- | ---------------- |
| GET    | `/api/tasks`      | ดึงรายการ task ทั้งหมด (กรองได้)             | `200 OK`         |
| GET    | `/api/tasks/:id`  | ดึง task ตาม id                             | `200 OK`         |
| POST   | `/api/tasks`      | สร้าง task ใหม่ (`title` + ฟิลด์ optional)   | `201 Created`    |
| PUT    | `/api/tasks/:id`  | แก้ไข task ทั้งก้อน (full replace)             | `200 OK`         |
| DELETE | `/api/tasks/:id`  | ลบ task                                     | `204 No Content` |
| GET    | `/api/categories`     | ดึงหมวดทั้งหมด (เรียงตามชื่อ)                | `200 OK`         |
| GET    | `/api/categories/:id` | ดึงหมวดตาม id                              | `200 OK`         |
| POST   | `/api/categories`     | สร้างหมวด (`name` + `color`)              | `201 Created`    |
| PUT    | `/api/categories/:id` | แก้ไขหมวดทั้งก้อน (full replace)             | `200 OK`         |
| DELETE | `/api/categories/:id` | ลบหมวด — task ในหมวดยังอยู่ (`categoryId` → `null`) | `204 No Content` |

นอกเหนือจาก API: `GET /health` → `200 { "status": "ok" }` (liveness probe) และ `GET /testdb` → `200 { "status": "ok", "database": "connected" }` / `503` (ตรวจการเชื่อมต่อฐานข้อมูล) — ทั้งสองไม่อยู่ใต้ `/api`

---

## 2. Data Model

### 2.1 ตาราง SQL Server: `dbo.tasks`

| Column         | Type                | Constraint                                     |
| -------------- | ------------------- | ---------------------------------------------- |
| `id`           | `INT IDENTITY(1,1)` | `PRIMARY KEY`                                  |
| `title`        | `NVARCHAR(200)`     | `NOT NULL`, CHECK ห้ามเป็นค่าว่าง               |
| `is_completed` | `BIT`               | `NOT NULL DEFAULT 0`                           |
| `description`  | `NVARCHAR(1000)`    | `NULL`                                         |
| `priority`     | `VARCHAR(10)`       | `NOT NULL DEFAULT 'medium'`, CHECK `high`/`medium`/`low` |
| `due_date`     | `DATE`              | `NULL`                                         |
| `category_id`  | `INT`               | `NULL`, FK → `dbo.categories(id)` `ON DELETE SET NULL` |
| `created_at`   | `DATETIME2(3)`      | `NOT NULL DEFAULT SYSUTCDATETIME()`            |
| `updated_at`   | `DATETIME2(3)`      | `NOT NULL DEFAULT SYSUTCDATETIME()`, API ตั้งใหม่ทุกครั้งที่ UPDATE |

ตาราง `dbo.categories`: `id` (PK), `name NVARCHAR(100)` (UNIQUE, ห้ามว่าง), `color CHAR(7) NULL` (`#RRGGBB`), `created_at`, `updated_at`

> ใช้ `NVARCHAR` เพื่อรองรับภาษาไทย และเก็บเวลาเป็น UTC เสมอ — รายละเอียดใน [DB_SCHEMA.md](./DB_SCHEMA.md)

### 2.2 Task Object (รูปแบบใน JSON — camelCase)

```ts
interface Task {
  id: number;
  title: string;
  description: string | null;
  isCompleted: boolean;
  priority: 'high' | 'medium' | 'low';
  dueDate: string | null;    // "YYYY-MM-DD" (วันที่อย่างเดียว ไม่มีเวลา)
  categoryId: number | null; // id ของ category หรือ null
  createdAt: string; // ISO 8601 UTC เช่น "2026-11-03T08:30:00.000Z"
  updatedAt: string; // ISO 8601 UTC — เท่ากับ createdAt จนกว่าจะถูก PUT
}

interface Category {
  id: number;
  name: string;
  color: string | null; // "#RRGGBB" ตัวพิมพ์ใหญ่
  createdAt: string;
  updatedAt: string;
}
```

| SQL Server     | JSON          | การแปลง                          |
| -------------- | ------------- | -------------------------------- |
| `id`           | `id`          | –                                |
| `title`        | `title`       | –                                |
| `description`  | `description` | `NULL` → `null`                  |
| `is_completed` | `isCompleted` | `BIT` → `boolean`                |
| `priority`     | `priority`    | –                                |
| `due_date`     | `dueDate`     | `DATE` → `"YYYY-MM-DD"`           |
| `category_id`  | `categoryId`  | `NULL` → `null`                  |
| `created_at`   | `createdAt`   | `DATETIME2` → ISO string (UTC)   |
| `updated_at`   | `updatedAt`   | `DATETIME2` → ISO string (UTC)   |

การแปลงทำที่เดียวใน repository (`mapRowToTask`, `mapRowToCategory`) — ชื่อ snake_case ไม่หลุดออกไปนอก repository

---

## 3. มาตรฐานร่วมทุก Endpoint

### 3.1 Headers
- Request ที่มี body (POST, PUT) ต้องส่ง `Content-Type: application/json` มิฉะนั้น → `415`
- Response ทั้งหมดเป็น `application/json; charset=utf-8` (ยกเว้น `204` ที่ไม่มี body)
- Server ไม่ส่ง header `X-Powered-By`

### 3.2 รูปแบบ Response สำเร็จ

```json
{
  "success": true,
  "data": { }
}
```

`GET /api/tasks` มี `meta` เพิ่ม: `{ "success": true, "data": [ ... ], "meta": { "total": 3 } }`

### 3.3 รูปแบบ Response ผิดพลาด

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed",
    "details": [
      { "field": "title", "message": "title is required" }
    ]
  }
}
```

```ts
interface ErrorResponse {
  success: false;
  error: {
    code: ErrorCode;
    message: string;
    details?: { field: string; message: string }[]; // มีเฉพาะ VALIDATION_ERROR
  };
}
```

### 3.4 Error Codes

| HTTP | `code`                    | ใช้เมื่อ                                          |
| ---- | ------------------------- | ------------------------------------------------- |
| 400  | `VALIDATION_ERROR`        | body / params / query ไม่ผ่าน validation          |
| 400  | `INVALID_JSON`            | body ไม่ใช่ JSON ที่ถูกต้อง                        |
| 404  | `TASK_NOT_FOUND`          | ไม่พบ task ตาม id                                 |
| 404  | `CATEGORY_NOT_FOUND`      | ไม่พบ category ตาม id                             |
| 409  | `CATEGORY_NAME_TAKEN`     | ชื่อ category ซ้ำกับที่มีอยู่ (ไม่สนตัวพิมพ์เล็ก/ใหญ่) |
| 404  | `ROUTE_NOT_FOUND`         | เรียก path ที่ไม่มีอยู่                              |
| 405  | `METHOD_NOT_ALLOWED`      | ใช้ method ที่ไม่รองรับ เช่น PATCH (มี header `Allow`) |
| 413  | `PAYLOAD_TOO_LARGE`       | body ของ POST/PUT ใหญ่เกิน 100kb                    |
| 415  | `UNSUPPORTED_MEDIA_TYPE`  | POST/PUT ไม่ได้ส่ง `Content-Type: application/json` |
| 500  | `INTERNAL_ERROR`          | ข้อผิดพลาดฝั่ง server / ฐานข้อมูล (ไม่เปิดเผยรายละเอียด SQL) |

### 3.5 Validation Rules กลาง

| Field         | Rule                                                                                   | ข้อความ error                                   |
| ------------- | -------------------------------------------------------------------------------------- | ----------------------------------------------- |
| `id` (param)  | จำนวนเต็มบวก `1 – 2147483647` ไม่มีเลข 0 นำหน้า (`"abc"`, `"0"`, `"-1"`, `"1.5"`, `"01"` → 400) | `id must be a positive integer`                 |
| `title`       | ต้องเป็น `string`                                                                       | `title must be a string`                        |
|               | trim แล้วยาว `1 – 200` ตัวอักษร (ช่องว่างล้วน = ว่าง)                                    | `title must be 1-200 characters`                |
|               | ต้องส่งมา                                                                               | `title is required`                             |
| `description` | optional: `string` หรือ `null`; trim แล้วไม่เกิน `1000` ตัวอักษร; ไม่ส่ง / `null` / ช่องว่างล้วน → เก็บเป็น `null` | `description must be a string or null` / `description must be at most 1000 characters` |
| `isCompleted` | ต้องเป็น `boolean` จริง — ไม่รับ `"true"`, `1`, `0`, `null` (ใช้เฉพาะ PUT)                 | `isCompleted must be a boolean` / `isCompleted is required` |
| `priority`    | optional: `"high"` / `"medium"` / `"low"` (ตัวพิมพ์เล็กเท่านั้น, ไม่รับ `null`); ไม่ส่ง → `"medium"` | `priority must be one of: high, medium, low` |
| `dueDate`     | optional: วันที่จริงรูปแบบ `"YYYY-MM-DD"` หรือ `null` (ไม่รับเวลา, `"2026-02-30"` → 400); ไม่ส่ง → `null` | `dueDate must be a date in YYYY-MM-DD format or null` |
| `categoryId`  | optional: จำนวนเต็มบวก (number ไม่ใช่ string) หรือ `null`; ไม่ส่ง → `null` | `categoryId must be a positive integer or null` |
|               | ต้องเป็น id ที่มีอยู่จริง (ตรวจโดย FK ของ SQL Server)                                       | `categoryId does not exist`                    |
| `name` (category) | ต้องส่ง, `string`, trim แล้วยาว `1 – 100`                                         | `name is required` / `name must be a string` / `name must be 1-100 characters` |
| `color` (category) | optional: `"#RRGGBB"` (hex 6 หลัก, เก็บเป็นตัวพิมพ์ใหญ่) หรือ `null`; ไม่ส่ง → `null` | `color must be a hex colour like #1E88E5 or null` |
| ฟิลด์อื่น      | ฟิลด์ที่ endpoint ไม่รับ (เช่น `id`, `createdAt`, `updatedAt`) → 400                    | `<field> is not allowed`                        |
| Body          | ต้องเป็น JSON object (ไม่ใช่ array)                                                     | `body must be a JSON object` (field = `body`)   |

> Validation รายงาน **ทุก field ที่ผิด** พร้อมกันใน `details` ไม่หยุดที่ error แรก
> ทุก query ไปยัง SQL Server ใช้ **parameterized query** (`request.input(...)`) เพื่อป้องกัน SQL Injection

---

## 4. รายละเอียดแต่ละ Endpoint

### 4.1 `GET /api/tasks` — ดึงรายการ task

**Query Parameters (ทั้งหมด optional)**

| Param         | Type   | Rule                                                            | Default  |
| ------------- | ------ | --------------------------------------------------------------- | -------- |
| `isCompleted` | string | ต้องเป็น `"true"` หรือ `"false"` เท่านั้น (ส่งซ้ำหลายค่า → 400)     | ไม่กรอง  |
| `search`      | string | ค้นใน `title` แบบ "มีคำนี้อยู่" ไม่เกิน 100 ตัวอักษร (trim); `%` `_` `[` ถูกค้นตามตัวอักษรจริง | ไม่กรอง  |
| `priority`    | string | `high` / `medium` / `low`                                       | ไม่กรอง  |
| `categoryId`  | string | จำนวนเต็มบวก เช่น `?categoryId=2`                                | ไม่กรอง  |

**การเรียงลำดับ:** คงที่ `created_at DESC, id DESC` (ใหม่ → เก่า) — query อื่นที่ไม่รู้จักจะถูกละเลย

**Request ตัวอย่าง**
```http
GET /api/tasks?isCompleted=false&search=report&priority=high&categoryId=1
```

**Response `200 OK`**
```json
{
  "success": true,
  "data": [
    {
      "id": 2,
      "title": "Write weekly report",
      "description": "Send to team lead before Friday",
      "isCompleted": false,
      "priority": "high",
      "dueDate": "2026-11-07",
      "categoryId": 1,
      "createdAt": "2026-11-03T08:30:00.000Z",
      "updatedAt": "2026-11-03T08:30:00.000Z"
    }
  ],
  "meta": { "total": 1 }
}
```
> ไม่พบข้อมูล → ยังคงเป็น `200` พร้อม `"data": []` และ `"meta": { "total": 0 }`

**Error Responses**

| Status | เมื่อ                                                   |
| ------ | ------------------------------------------------------ |
| 400    | `isCompleted` ไม่ใช่ `true`/`false`, `search` ยาวเกิน 100, `priority` / `categoryId` ไม่ถูกต้อง |
| 500    | ฐานข้อมูลผิดพลาด                                         |

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed",
    "details": [
      { "field": "isCompleted", "message": "isCompleted must be 'true' or 'false'" }
    ]
  }
}
```

---

### 4.2 `GET /api/tasks/:id` — ดึง task เดียว

**Path Parameter:** `id` — จำนวนเต็มบวก

**Request ตัวอย่าง**
```http
GET /api/tasks/2
```

**Response `200 OK`**
```json
{
  "success": true,
  "data": {
    "id": 2,
    "title": "Write weekly report",
    "description": "Send to team lead before Friday",
    "isCompleted": false,
    "priority": "high",
    "dueDate": "2026-11-07",
    "categoryId": 1,
    "createdAt": "2026-11-03T08:30:00.000Z",
    "updatedAt": "2026-11-03T08:30:00.000Z"
  }
}
```

**Error Responses**

| Status | เมื่อ                 | ตัวอย่าง `error`                                                       |
| ------ | -------------------- | ---------------------------------------------------------------------- |
| 400    | `id` ไม่ใช่จำนวนเต็มบวก | `{ "code": "VALIDATION_ERROR", "details": [{ "field": "id", "message": "id must be a positive integer" }] }` |
| 404    | ไม่พบ task           | `{ "code": "TASK_NOT_FOUND", "message": "Task with id 99 not found" }` |
| 500    | ฐานข้อมูลผิดพลาด      | `{ "code": "INTERNAL_ERROR", "message": "Internal server error" }`     |

---

### 4.3 `POST /api/tasks` — สร้าง task ใหม่

> **กฎสำคัญ:** รับ **`title`** (บังคับ) และ `description`, `priority`, `dueDate`, `categoryId` (ไม่บังคับ) เท่านั้น — ส่งฟิลด์อื่น (รวมถึง `isCompleted`) → `400`
> `isCompleted` เริ่มต้นเป็น `false`; `createdAt` และ `updatedAt` มาจาก default ของ SQL Server (ค่าเท่ากัน)
> ถ้าต้องการให้ task เป็น "เสร็จแล้ว" ให้สร้างก่อน แล้วใช้ `PUT`

**Headers:** `Content-Type: application/json`

**Request Body**

| Field         | Type           | Required | Rule                                                  | Default |
| ------------- | -------------- | -------- | ----------------------------------------------------- | ------- |
| `title`       | string         | ✅       | trim แล้วยาว 1–200 ตัวอักษร                            | –       |
| `description` | string \| null | ❌       | trim แล้วไม่เกิน 1000 ตัวอักษร; ช่องว่างล้วน → `null`     | `null`  |
| `priority`    | string         | ❌       | `high` / `medium` / `low`                             | `"medium"` |
| `dueDate`     | string \| null | ❌       | `"YYYY-MM-DD"`                                        | `null`  |
| `categoryId`  | number \| null | ❌       | id ของ category ที่มีอยู่จริง                            | `null`  |

```ts
interface CreateTaskRequest {
  title: string;
  description?: string | null;
  priority?: 'high' | 'medium' | 'low';
  dueDate?: string | null;
  categoryId?: number | null;
}
```

**SQL ที่ใช้** (parameter ของ `mssql` + `OUTPUT INSERTED` คืนแถวที่บันทึกจริง)
```sql
INSERT INTO dbo.tasks (title, description, priority, due_date, category_id)
OUTPUT INSERTED.id, INSERTED.title, INSERTED.description, INSERTED.is_completed,
       INSERTED.priority, INSERTED.due_date, INSERTED.category_id,
       INSERTED.created_at, INSERTED.updated_at
VALUES (@title, @description, @priority, @dueDate, @categoryId);
-- categoryId ไม่มีอยู่จริง -> SQL error 547 (FK_tasks_categories) -> แปลงเป็น 400 categoryId does not exist
```

**Request ตัวอย่าง**
```http
POST /api/tasks
Content-Type: application/json

{
  "title": "  Write weekly report  ",
  "description": "Send to team lead before Friday",
  "priority": "high",
  "dueDate": "2026-11-07",
  "categoryId": 1
}
```

**Response `201 Created`**
Header: `Location: /api/tasks/3`
```json
{
  "success": true,
  "data": {
    "id": 3,
    "title": "Write weekly report",
    "description": "Send to team lead before Friday",
    "isCompleted": false,
    "priority": "high",
    "dueDate": "2026-11-07",
    "categoryId": 1,
    "createdAt": "2026-11-03T09:00:00.000Z",
    "updatedAt": "2026-11-03T09:00:00.000Z"
  }
}
```

**Error Responses**

| Status | เมื่อ                                                                         |
| ------ | ---------------------------------------------------------------------------- |
| 400    | ไม่ส่ง `title`, `title` ไม่ใช่ string / ว่าง / ยาวเกิน 200, `description` ไม่ใช่ string/null หรือยาวเกิน 1000, `priority` / `dueDate` / `categoryId` ไม่ถูกต้อง, `categoryId` ไม่มีอยู่จริง, มีฟิลด์อื่น, body ไม่ใช่ object, JSON ผิดรูปแบบ (`INVALID_JSON`) |
| 415    | ไม่ได้ส่ง `Content-Type: application/json`                                     |
| 500    | ฐานข้อมูลผิดพลาด                                                               |

**ตัวอย่าง 400**
```json
// Request: { "title": "   ", "isCompleted": true, "id": 10 }
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed",
    "details": [
      { "field": "isCompleted", "message": "isCompleted is not allowed" },
      { "field": "id", "message": "id is not allowed" },
      { "field": "title", "message": "title must be 1-200 characters" }
    ]
  }
}
```

---

### 4.4 `PUT /api/tasks/:id` — แก้ไข task (Full Update)

> **กฎสำคัญ:** PUT คือการแทนที่ทั้งก้อน — **ต้องส่ง `title` และ `isCompleted` ครบทั้งคู่** ขาดตัวใดตัวหนึ่ง → `400`

**Headers:** `Content-Type: application/json`
**Path Parameter:** `id` — จำนวนเต็มบวก

**Request Body**

| Field         | Type           | Required | Rule                                                                 |
| ------------- | -------------- | -------- | -------------------------------------------------------------------- |
| `title`       | string         | ✅       | trim แล้วยาว 1–200 ตัวอักษร                                           |
| `isCompleted` | boolean        | ✅       | boolean จริงเท่านั้น                                                  |
| `description` | string \| null | ❌       | trim แล้วไม่เกิน 1000; **ถ้าไม่ส่ง จะถูกตั้งเป็น `null`** (ตามหลัก full replace) |
| `priority`    | string         | ❌       | **ถ้าไม่ส่ง จะถูกตั้งเป็น `"medium"`**                                 |
| `dueDate`     | string \| null | ❌       | **ถ้าไม่ส่ง จะถูกตั้งเป็น `null`**                                     |
| `categoryId`  | number \| null | ❌       | **ถ้าไม่ส่ง จะถูกตั้งเป็น `null`** (ต้องมีอยู่จริง)                       |

> ⚠️ Frontend ต้องส่งค่าเดิมของ `priority` / `dueDate` / `categoryId` มาทุกครั้งที่ PUT มิฉะนั้นค่าจะถูกรีเซ็ต

```ts
interface UpdateTaskRequest {
  title: string;
  isCompleted: boolean;
  description?: string | null;
  priority?: 'high' | 'medium' | 'low';
  dueDate?: string | null;
  categoryId?: number | null;
}
```

**SQL ที่ใช้**
```sql
UPDATE dbo.tasks
SET title = @title,
    description = @description,
    is_completed = @isCompleted,
    priority = @priority,
    due_date = @dueDate,
    category_id = @categoryId,
    updated_at = SYSUTCDATETIME()
OUTPUT INSERTED.id, INSERTED.title, INSERTED.description, INSERTED.is_completed,
       INSERTED.priority, INSERTED.due_date, INSERTED.category_id,
       INSERTED.created_at, INSERTED.updated_at
WHERE id = @id;   -- ไม่มีแถวถูกอัปเดต → 404
```

**Request ตัวอย่าง**
```http
PUT /api/tasks/3
Content-Type: application/json

{
  "title": "Write weekly report (v2)",
  "description": "Include sprint metrics",
  "isCompleted": true
}
```

**Response `200 OK`**
```json
{
  "success": true,
  "data": {
    "id": 3,
    "title": "Write weekly report (v2)",
    "description": "Include sprint metrics",
    "isCompleted": true,
    "priority": "medium",
    "dueDate": null,
    "categoryId": null,
    "createdAt": "2026-11-03T09:00:00.000Z",
    "updatedAt": "2026-11-03T10:15:00.000Z"
  }
}
```
> `updatedAt` ถูกตั้งเป็น `SYSUTCDATETIME()` ทุกครั้งที่ PUT สำเร็จ; `createdAt` ไม่เปลี่ยน

**ลำดับการตรวจสอบ**
1. `Content-Type` → 415
2. JSON ถูกต้อง → 400 `INVALID_JSON`
3. `id` และ body ผ่าน validation → 400 `VALIDATION_ERROR` (รายงาน error ของ `id` และ body รวมกัน)
4. พบ task ในฐานข้อมูล → 404 `TASK_NOT_FOUND`

**Error Responses**

| Status | เมื่อ                                                                 |
| ------ | -------------------------------------------------------------------- |
| 400    | `id` ไม่ถูกต้อง, **ขาด `title` หรือ `isCompleted`**, ชนิดข้อมูลผิด, ความยาวเกิน, มีฟิลด์อื่น |
| 404    | ไม่พบ task ตาม `id`                                                   |
| 415    | ไม่ได้ส่ง `Content-Type: application/json`                             |
| 500    | ฐานข้อมูลผิดพลาด                                                       |

**ตัวอย่าง 400 — ส่งไม่ครบ**
```json
// Request: PUT /api/tasks/3   { "title": "Only title" }
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed",
    "details": [
      { "field": "isCompleted", "message": "isCompleted is required" }
    ]
  }
}
```

**ตัวอย่าง 404**
```json
{
  "success": false,
  "error": {
    "code": "TASK_NOT_FOUND",
    "message": "Task with id 99 not found"
  }
}
```

---

### 4.5 `DELETE /api/tasks/:id` — ลบ task

**Path Parameter:** `id` — จำนวนเต็มบวก
**Request Body:** ไม่มี (ถ้าส่งมาจะถูกละเลย)

**Request ตัวอย่าง**
```http
DELETE /api/tasks/3
```

**Response `204 No Content`** — ไม่มี body

> ใช้ `DELETE FROM dbo.tasks WHERE id = @id` แล้วตรวจ `rowsAffected` — ถ้าเป็น `0` → `404`
> เป็น hard delete; การเรียกลบ id เดิมซ้ำจะได้ `404`; IDENTITY ไม่นำเลข id ที่ลบแล้วกลับมาใช้

**Error Responses**

| Status | เมื่อ                 | ตัวอย่าง `error`                                              |
| ------ | -------------------- | ------------------------------------------------------------- |
| 400    | `id` ไม่ใช่จำนวนเต็มบวก | `{ "code": "VALIDATION_ERROR", "details": [{ "field": "id", "message": "id must be a positive integer" }] }` |
| 404    | ไม่พบ task           | `{ "code": "TASK_NOT_FOUND", "message": "Task with id 3 not found" }` |
| 500    | ฐานข้อมูลผิดพลาด      | `{ "code": "INTERNAL_ERROR", "message": "Internal server error" }` |

---

### 4.6 `/api/categories` — จัดการหมวดหมู่

รูปแบบเหมือน `/api/tasks` ทุกอย่าง (response `{ success, data }`, validation รายงานทุกฟิลด์, `415` / `405` เหมือนกัน)

| Endpoint | Body | ผลลัพธ์ |
| -------- | ---- | ------- |
| `GET /api/categories` | – | `200` `{ data: Category[], meta: { total } }` เรียง `name, id` |
| `GET /api/categories/:id` | – | `200` / `404 CATEGORY_NOT_FOUND` |
| `POST /api/categories` | `{ name, color? }` | `201` + `Location: /api/categories/:id` / `400` / `409 CATEGORY_NAME_TAKEN` |
| `PUT /api/categories/:id` | `{ name, color? }` (full replace: ไม่ส่ง `color` → `null`) | `200` / `400` / `404` / `409` |
| `DELETE /api/categories/:id` | – | `204` / `404` — task ในหมวดนี้**ไม่ถูกลบ** แต่ `categoryId` กลายเป็น `null` |

**Request ตัวอย่าง**
```http
POST /api/categories
Content-Type: application/json

{ "name": "  งาน  ", "color": "#1e88e5" }
```

**Response `201 Created`**
```json
{
  "success": true,
  "data": {
    "id": 1,
    "name": "งาน",
    "color": "#1E88E5",
    "createdAt": "2026-11-04T09:37:46.472Z",
    "updatedAt": "2026-11-04T09:37:46.472Z"
  }
}
```

**ตัวอย่าง 409** (ชื่อซ้ำ — collation ของ DB ไม่สนตัวพิมพ์เล็ก/ใหญ่ `"Work"` = `"work"`)
```json
{ "success": false, "error": { "code": "CATEGORY_NAME_TAKEN", "message": "A category with this name already exists" } }
```

---

## 5. สรุป Status Code ต่อ Endpoint

| Endpoint                | 200 | 201 | 204 | 400 | 404 | 405 | 415 | 500 |
| ----------------------- | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: |
| `GET /api/tasks`        | ✅  |     |     | ✅  |     |     |     | ✅  |
| `GET /api/tasks/:id`    | ✅  |     |     | ✅  | ✅  |     |     | ✅  |
| `POST /api/tasks`       |     | ✅  |     | ✅  |     |     | ✅  | ✅  |
| `PUT /api/tasks/:id`    | ✅  |     |     | ✅  | ✅  |     | ✅  | ✅  |
| `DELETE /api/tasks/:id` |     |     | ✅  | ✅  | ✅  |     |     | ✅  |
| `GET /api/categories`   | ✅  |     |     |     |     |     |     | ✅  |
| `GET /api/categories/:id` | ✅ |    |     | ✅  | ✅  |     |     | ✅  |
| `POST /api/categories`  |     | ✅  |     | ✅  |     |     | ✅  | ✅  |
| `PUT /api/categories/:id` | ✅ |    |     | ✅  | ✅  |     | ✅  | ✅  |
| `DELETE /api/categories/:id` | |    | ✅  | ✅  | ✅  |     |     | ✅  |
| method อื่นบน path เหล่านี้ |     |     |     |     |     | ✅  |     |     |

> `POST` / `PUT /api/categories` ตอบ `409 CATEGORY_NAME_TAKEN` เพิ่มเติมเมื่อชื่อซ้ำ

> `POST` / `PUT` ทุก endpoint ตอบ `413 PAYLOAD_TOO_LARGE` เมื่อ body ใหญ่เกิน 100kb

> ทุก path ที่ไม่ตรง route → `404 ROUTE_NOT_FOUND`
> `405` มี header `Allow`: `GET, POST` (สำหรับ `/api/tasks`, `/api/categories`) และ `GET, PUT, DELETE` (สำหรับ `/:id`)

---

## 6. โครงสร้างโปรเจกต์ (ตามที่ implement จริง)

```
API_todolist/backend/            (frontend อยู่ที่ ../frontend)
├── src/
│   ├── app.ts                          # สร้าง Express app, middleware, routes, error handler
│   ├── server.ts                       # อ่าน PORT, ประกอบ dependencies, listen, graceful shutdown
│   ├── config/db.ts                    # อ่าน DB_* จาก env + connection pool ของ mssql
│   ├── routes/health.routes.ts         # GET /health
│   ├── routes/testdb.routes.ts         # GET /testdb (ตรวจการเชื่อมต่อ DB)
│   ├── routes/{task,category}.routes.ts           # /api/tasks, /api/categories
│   ├── controllers/{task,category}.controller.ts  # HTTP layer
│   ├── services/{task,category}.service.ts        # business logic (not found → 404)
│   ├── repositories/{task,category}.repository.ts # SQL (parameterized) + mapRowTo*
│   ├── validators/common.validator.ts  # helper ที่ใช้ร่วมกัน (id, body, text)
│   ├── validators/{task,category}.validator.ts    # validation rules ตามข้อ 3.5
│   ├── middlewares/http.middleware.ts  # requireJson (415), methodNotAllowed (405)
│   ├── errors/app-error.ts             # AppError (400/404/409)
│   ├── errors/sql-error.ts             # ตรวจ SQL error FK (547) / UNIQUE (2627, 2601)
│   ├── scripts/run-sql.ts              # npm run db:migrate
│   ├── types/{task,category}.types.ts
│   ├── test-utils/test-server.ts
│   └── **/*.test.ts                    # node:test
├── sql/001_create_users.sql … 008_create_reminders.sql  # 1 ตารางต่อไฟล์ (tasks ครบใน 004)
├── sql/009_seed_dev.sql                # ข้อมูลตัวอย่าง (dev เท่านั้น)
├── sql/_archive/                       # migration เดิม (ไม่ถูกรัน)
├── requests/*.http                     # VS Code REST Client
├── .env.example                        # PORT, DB_SERVER, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD, ...
├── package.json                        # npm start / dev / test / typecheck / db:migrate
└── tsconfig.json
```

**Library:** `express`, `mssql`, `typescript` (type check เท่านั้น — Node 24 รัน `.ts` ได้โดยตรง), ใช้ `node --env-file` แทน `dotenv` และ `node:test` สำหรับเทสต์
**ความปลอดภัย:** เก็บ credentials ใน `.env` (ไม่ commit — ถ้ารหัสผ่านมีอักขระพิเศษเช่น `#` ให้ครอบด้วยเครื่องหมายคำพูด), ไม่ส่ง error ของ SQL ออกไปใน response

---

## 7. สิ่งที่ยังไม่ทำ (อาจเพิ่มภายหลัง)

| รายการ                     | หมายเหตุ                                                                 |
| -------------------------- | ------------------------------------------------------------------------ |
| `sort` / `order` ใน GET    | ตอนนี้เรียงตายตัว `created_at DESC, id DESC` (อาจเพิ่มเรียงตาม `updatedAt` / `title`) |
| Pagination                 | ตอนนี้คืนทุกแถว (`meta.total` = จำนวนที่คืน)                               |
| `user_id` / Authentication | ดูแผนใน [DB_SCHEMA.md ข้อ 5](./DB_SCHEMA.md)                              |
