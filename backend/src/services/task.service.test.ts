import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { AppError } from '../errors/app-error.ts';
import type { TaskRepository } from '../repositories/task.repository.ts';
import { createTaskService } from './task.service.ts';
import type { Task } from '../types/task.types.ts';

const fields = { priority: 'medium', dueDate: null, categoryId: null } as const;

const task: Task = {
  id: 1,
  title: 'a',
  description: null,
  isCompleted: false,
  priority: 'medium',
  dueDate: null,
  categoryId: null,
  createdAt: '2026-11-03T00:00:00.000Z',
  updatedAt: '2026-11-03T00:00:00.000Z',
};

function repo(overrides: Partial<TaskRepository>): TaskRepository {
  const fail = async (): Promise<never> => {
    throw new Error('not mocked');
  };
  return { findAll: fail, findById: fail, create: fail, update: fail, delete: fail, ...overrides };
}

function isNotFound(id: number) {
  return (err: unknown) =>
    err instanceof AppError && err.status === 404 && err.code === 'TASK_NOT_FOUND' && err.message.includes(String(id));
}

describe('TaskService', () => {
  it('listTasks passes the filter to the repository and returns its result', async () => {
    let received: unknown;
    const service = createTaskService(repo({ findAll: async (filter) => ((received = filter), [task]) }));
    assert.deepEqual(await service.listTasks({ isCompleted: true, search: 'a' }), [task]);
    assert.deepEqual(received, { isCompleted: true, search: 'a' });
  });

  it('updateTask returns the updated task when found', async () => {
    const input = { title: 'x', isCompleted: true, description: null, ...fields };
    let received: unknown[] = [];
    const service = createTaskService(repo({ update: async (...args) => ((received = args), task) }));
    assert.deepEqual(await service.updateTask(1, input), task);
    assert.deepEqual(received, [1, input]);
  });

  it('getTask returns the task when found', async () => {
    const service = createTaskService(repo({ findById: async () => task }));
    assert.deepEqual(await service.getTask(1), task);
  });

  it('getTask throws 404 when missing', async () => {
    const service = createTaskService(repo({ findById: async () => null }));
    await assert.rejects(service.getTask(7), isNotFound(7));
  });

  it('createTask passes input to the repository', async () => {
    let received: unknown;
    const service = createTaskService(repo({ create: async (input) => ((received = input), task) }));
    await service.createTask({ title: 'a', description: null, ...fields });
    assert.deepEqual(received, { title: 'a', description: null, ...fields });
  });

  it('updateTask throws 404 when missing', async () => {
    const service = createTaskService(repo({ update: async () => null }));
    await assert.rejects(service.updateTask(8, { title: 'x', isCompleted: true, description: null, ...fields }), isNotFound(8));
  });

  it('deleteTask resolves when a row was deleted', async () => {
    const service = createTaskService(repo({ delete: async () => true }));
    await service.deleteTask(1);
  });

  it('deleteTask throws 404 when nothing was deleted', async () => {
    const service = createTaskService(repo({ delete: async () => false }));
    await assert.rejects(service.deleteTask(9), isNotFound(9));
  });
});
