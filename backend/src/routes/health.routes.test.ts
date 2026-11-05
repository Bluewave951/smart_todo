import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createFakeTaskService, startTestServer } from '../test-utils/test-server.ts';

describe('GET /health', () => {
  let baseUrl: string;
  let close: () => Promise<void>;

  before(async () => {
    ({ baseUrl, close } = await startTestServer(createFakeTaskService()));
  });

  after(() => close());

  it('returns 200 with exactly { status: "ok" }', async () => {
    const res = await fetch(`${baseUrl}/health`);

    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type') ?? '', /application\/json/);
    assert.equal(res.headers.get('cache-control'), 'no-store');
    assert.deepEqual(await res.json(), { status: 'ok' });
  });

  it('does not leak server details in headers', async () => {
    const res = await fetch(`${baseUrl}/health`);
    assert.equal(res.headers.get('x-powered-by'), null);
  });

  it('is not served under /api', async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    assert.equal(res.status, 404);
  });

  it('rejects other methods with 404', async () => {
    const res = await fetch(`${baseUrl}/health`, { method: 'POST' });
    assert.equal(res.status, 404);
  });
});
