import { AppError } from '../errors/app-error.ts';
import type { TaskRepository } from '../repositories/task.repository.ts';
import type { CreateTaskInput, Task, TaskListFilter, UpdateTaskInput } from '../types/task.types.ts';

/** Business logic layer - no HTTP and no SQL here. Turns "not found" into 404. */
export interface TaskService {
  listTasks(filter: TaskListFilter): Promise<Task[]>;
  getTask(id: number): Promise<Task>;
  createTask(input: CreateTaskInput): Promise<Task>;
  updateTask(id: number, input: UpdateTaskInput): Promise<Task>;
  deleteTask(id: number): Promise<void>;
}

export function createTaskService(repository: TaskRepository): TaskService {
  return {
    async listTasks(filter) {
      return repository.findAll(filter);
    },

    async getTask(id) {
      const task = await repository.findById(id);
      if (!task) throw AppError.taskNotFound(id);
      return task;
    },

    async createTask(input) {
      return repository.create(input);
    },

    async updateTask(id, input) {
      const task = await repository.update(id, input);
      if (!task) throw AppError.taskNotFound(id);
      return task;
    },

    async deleteTask(id) {
      const deleted = await repository.delete(id);
      if (!deleted) throw AppError.taskNotFound(id);
    },
  };
}
