import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import express from 'express';
import { cors, parseCorsOrigins } from './cors.middleware.ts';

const ALLOWED = 'https://app.example.com';

describe('parseCorsOrigins', () => {
  it('returns [] for missing or empty value', () => {
    assert.deepEqual(parseCorsOrigins(undefined), []);
    assert.deepEqual(parseCorsOrigins(''), []);
  });

  it('splits, trims and drops trailing slashes', () => {
    assert.deepEqual(parseCorsOrigins(' https://a.com/ , https://b.com,, '), ['https://a.com', 'https://b.com']);
  });
});

describe('cors middleware', () => {
  let server: Server;
  let baseUrl: string;

  before(async () => {
    const app = express();
    app.use(cors([ALLOWED]));
    app.get('/x', (_req, res) => {
      res.json({ ok: true });
    });
    app.use((_req, res) => {
      res.status(404).end();
    });
    server = app.listen(0);
    await new Promise<void>((resolve) => server.once('listening', () => resolve()));
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  after(() => new Promise<void>((resolve) => server.close(() => resolve())));

  it('adds Allow-Origin for an allowed origin', async () => {
    const res = await fetch(`${baseUrl}/x`, { headers: { Origin: ALLOWED } });
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('access-control-allow-origin'), ALLOWED);
    assert.match(res.headers.get('vary') ?? '', /Origin/);
  });

  it('answers preflight with 204 for an allowed origin', async () => {
    const res = await fetch(`${baseUrl}/x`, {
      method: 'OPTIONS',
      headers: { Origin: ALLOWED, 'Access-Control-Request-Method': 'PUT' },
    });
    assert.equal(res.status, 204);
    assert.match(res.headers.get('access-control-allow-methods') ?? '', /PUT/);
    assert.equal(res.headers.get('access-control-allow-headers'), 'Content-Type');
  });

  it('sends no CORS headers for other origins', async () => {
    const res = await fetch(`${baseUrl}/x`, { headers: { Origin: 'https://evil.example.com' } });
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('access-control-allow-origin'), null);
  });

  it('does not short-circuit preflight from other origins', async () => {
    const res = await fetch(`${baseUrl}/x`, { method: 'OPTIONS', headers: { Origin: 'https://evil.example.com' } });
    assert.equal(res.status, 404);
  });

  it('passes through requests without Origin', async () => {
    const res = await fetch(`${baseUrl}/x`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('access-control-allow-origin'), null);
  });
});
