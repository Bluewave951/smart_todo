import type { Request, Response } from 'express';
import type { TaskService } from '../services/task.service.ts';
import {
  parseCreateBody,
  parseIdParam,
  parseListQuery,
  parseUpdateRequest,
} from '../validators/task.validator.ts';

/** HTTP layer - parse/validate request, call service, shape response. */
export function createTaskController(service: TaskService) {
  return {
    // GET /api/tasks
    async list(req: Request, res: Response): Promise<void> {
      const filter = parseListQuery(req.query as Record<string, unknown>);
      const tasks = await service.listTasks(filter);
      res.status(200).json({ success: true, data: tasks, meta: { total: tasks.length } });
    },

    // GET /api/tasks/:id
    async getById(req: Request, res: Response): Promise<void> {
      const id = parseIdParam(req.params.id);
      const task = await service.getTask(id);
      res.status(200).json({ success: true, data: task });
    },

    // POST /api/tasks
    async create(req: Request, res: Response): Promise<void> {
      const input = parseCreateBody(req.body);
      const task = await service.createTask(input);
      res.status(201).location(`/api/tasks/${task.id}`).json({ success: true, data: task });
    },

    // PUT /api/tasks/:id
    async update(req: Request, res: Response): Promise<void> {
      const { id, input } = parseUpdateRequest(req.params.id, req.body);
      const task = await service.updateTask(id, input);
      res.status(200).json({ success: true, data: task });
    },

    // DELETE /api/tasks/:id
    async remove(req: Request, res: Response): Promise<void> {
      const id = parseIdParam(req.params.id);
      await service.deleteTask(id);
      res.status(204).end();
    },
  };
}

export type TaskController = ReturnType<typeof createTaskController>;
