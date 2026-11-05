# Smart Todo

| โฟลเดอร์ | เนื้อหา |
| --- | --- |
| [`backend/`](./backend) | REST API — Node.js 24 + Express 5 + SQL Server ([API_DESIGN.md](./backend/API_DESIGN.md), [DB_SCHEMA.md](./backend/DB_SCHEMA.md)) |
| [`frontend/`](./frontend) | เว็บ React 19 + Vite + TypeScript ที่ทำ CRUD ผ่าน API ([README](./frontend/README.md)) |

```bash
cd backend  && npm install && npm run dev   # http://localhost:3000
cd frontend && npm install && npm run dev   # http://localhost:5173 (proxy /api -> :3000)
```
