import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { AppError } from '../errors/app-error.ts';
import { createFakeTaskService, startTestServer } from '../test-utils/test-server.ts';

describe('requestLogger middleware', () => {
  let baseUrl: string;
  let close: () => Promise<void>;
  const lines: string[] = [];

  /** 'finish' fires after the client has the response, so wait briefly for it. */
  async function waitForLog(): Promise<string> {
    for (let i = 0; i < 50 && lines.length === 0; i++) {
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
    assert.equal(lines.length, 1, 'expected exactly one log line');
    return lines[0] as string;
  }

  before(async () => {
    const taskService = createFakeTaskService({
      listTasks: async () => [],
      getTask: async (id) => {
        throw AppError.taskNotFound(id);
      },
    });
    ({ baseUrl, close } = await startTestServer(taskService, { log: (l) => lines.push(l) }));
  });

  beforeEach(() => {
    lines.length = 0;
  });

  after(() => close());

  it('logs method, url with query, status and duration', async () => {
    await fetch(`${baseUrl}/api/tasks?search=abc`);
    assert.match(await waitForLog(), /^GET \/api\/tasks\?search=abc 200 \d+\.\dms$/);
  });

  it('logs the final status of errors handled by the error handler', async () => {
    await fetch(`${baseUrl}/api/tasks/99`);
    assert.match(await waitForLog(), /^GET \/api\/tasks\/99 404 /);
  });

  it('logs unmatched routes', async () => {
    await fetch(`${baseUrl}/nope`, { method: 'POST' });
    assert.match(await waitForLog(), /^POST \/nope 404 /);
  });
});
