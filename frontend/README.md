# Smart Todo — Frontend

React 19 + Vite + TypeScript เชื่อมต่อ [Smart Todo API](../backend/API_DESIGN.md) ทำ CRUD ได้ครบทั้ง **Task** และ **Category**

## วิธีรัน (dev)

```bash
# Terminal 1 — backend (ต้องมี .env ที่เชื่อม SQL Server ได้)
cd API_todolist/backend
npm run dev            # http://localhost:3000

# Terminal 2 — frontend
cd API_todolist/frontend
npm install
npm run dev            # http://localhost:5173
```

Backend ไม่มี CORS — Vite dev server จึง **proxy** `/api` และ `/health` ไปที่ `http://localhost:3000`
(เปลี่ยนได้ด้วย `API_PROXY_TARGET` ใน `.env.local` ดู `.env.example`)

## คำสั่ง

| คำสั่ง | หน้าที่ |
| --- | --- |
| `npm run dev` | dev server + proxy |
| `npm run build` | type check + build ไป `dist/` |
| `npm test` | Vitest + Testing Library (mock `fetch` ไม่ต้องมี backend) |
| `npm run lint` | oxlint |

## ฟีเจอร์

| Resource | Create | Read | Update | Delete |
| --- | --- | --- | --- | --- |
| Task | ฟอร์มเพิ่ม (ชื่อ, รายละเอียด, ความสำคัญ, วันครบกำหนด, หมวด) | รายการ + กรองสถานะ / ค้นหา / ความสำคัญ / หมวด | แก้ทุกฟิลด์ (ปุ่มดินสอหรือดับเบิลคลิก) + checkbox เสร็จ | ลบพร้อมยืนยัน |
| Category | ชื่อ + สี | รายการ, ใช้ใน dropdown และ chip | แก้ชื่อ + สี | ลบพร้อมยืนยัน (task ในหมวดยังอยู่แต่ไม่มีหมวด) |

- แสดง error จาก API ใต้ช่องที่ตรงกับ `details[].field`, ชื่อหมวดซ้ำ (409), ไม่พบข้อมูล (404), เชื่อมต่อไม่ได้
- **PUT เป็น full replace** — ทุกการแก้ไขใช้ `buildUpdateBody()` ส่งค่าเดิมครบทุกฟิลด์ ค่าไม่ถูกรีเซ็ต

## โครงสร้าง

```
src/
├── api/          client.ts (fetch + ApiError), tasks.api.ts, categories.api.ts
├── hooks/        useTasks, useCategories, useToast, useDebouncedValue
├── components/   TaskForm, TaskItem, TaskList, TaskFilterBar, CategoryManager, ConfirmDialog, Toast
├── types/api.ts  รูปแบบข้อมูลตาม API_DESIGN.md
└── utils/        task.ts (buildUpdateBody, isOverdue, formatDueDate), filter.ts
tests/            api, TaskForm, useTasks
```
