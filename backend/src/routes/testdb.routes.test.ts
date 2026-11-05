import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { ConnectionPool } from 'mssql';
import { createFakeTaskService, startTestServer } from '../test-utils/test-server.ts';
import { createDbPing } from './testdb.routes.ts';

describe('createDbPing', () => {
  it('runs a trivial SELECT on the pool', async () => {
    const queries: string[] = [];
    const pool = {
      request: () => ({
        query: async (text: string) => {
          queries.push(text);
          return { recordset: [{ ok: 1 }] };
        },
      }),
    };
    await createDbPing(async () => pool as unknown as ConnectionPool)();
    assert.deepEqual(queries, ['SELECT 1 AS ok']);
  });

  it('rejects when the pool cannot connect', async () => {
    const ping = createDbPing(async () => {
      throw new Error('ECONNREFUSED');
    });
    await assert.rejects(ping(), /ECONNREFUSED/);
  });

  it('rejects when the query fails', async () => {
    const pool = {
      request: () => ({
        query: async () => {
          throw new Error('timeout');
        },
      }),
    };
    await assert.rejects(createDbPing(async () => pool as unknown as ConnectionPool)(), /timeout/);
  });
});

describe('GET /testdb', () => {
  it('returns 200 connected when the ping succeeds', async () => {
    const { baseUrl, close } = await startTestServer(createFakeTaskService(), { dbPing: async () => {} });
    try {
      const res = await fetch(`${baseUrl}/testdb`);
      assert.equal(res.status, 200);
      assert.equal(res.headers.get('cache-control'), 'no-store');
      const body = (await res.json()) as { status: string; database: string; latencyMs: number };
      assert.equal(body.status, 'ok');
      assert.equal(body.database, 'connected');
      assert.equal(typeof body.latencyMs, 'number');
    } finally {
      await close();
    }
  });

  it('returns 503 without leaking error details when the ping fails', async () => {
    const { baseUrl, close } = await startTestServer(createFakeTaskService(), {
      dbPing: async () => {
        throw new Error('Login failed for user secret-user');
      },
    });
    try {
      const res = await fetch(`${baseUrl}/testdb`);
      assert.equal(res.status, 503);
      const text = await res.text();
      assert.deepEqual(JSON.parse(text), { status: 'error', database: 'unreachable' });
      assert.doesNotMatch(text, /secret-user/);
    } finally {
      await close();
    }
  });

  it('is not mounted when no dbPing is provided', async () => {
    const { baseUrl, close } = await startTestServer(createFakeTaskService());
    try {
      const res = await fetch(`${baseUrl}/testdb`);
      assert.equal(res.status, 404);
    } finally {
      await close();
    }
  });
});
