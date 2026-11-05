import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createPoolProvider, loadDbConfig } from './db.ts';
import { DEFAULT_PORT, readPort } from './port.ts';

// Placeholder values only - never real credentials in tests.
const baseEnv = {
  DB_SERVER: 'localhost',
  DB_NAME: 'todo_test',
  DB_USER: 'app_user',
  DB_PASSWORD: 'placeholder-password',
};

describe('loadDbConfig', () => {
  it('builds config with secure defaults', () => {
    const config = loadDbConfig({ ...baseEnv });
    assert.equal(config.server, 'localhost');
    assert.equal(config.database, 'todo_test');
    assert.equal(config.port, 1433);
    assert.equal(config.options?.encrypt, true);
    assert.equal(config.options?.trustServerCertificate, false);
    assert.equal(config.options?.useUTC, true);
    assert.equal(config.requestTimeout, 15_000);
  });

  it('reads DB_PORT, DB_ENCRYPT=false and DB_TRUST_SERVER_CERTIFICATE=true', () => {
    const config = loadDbConfig({
      ...baseEnv,
      DB_PORT: '1544',
      DB_ENCRYPT: 'false',
      DB_TRUST_SERVER_CERTIFICATE: 'true',
    });
    assert.equal(config.port, 1544);
    assert.equal(config.options?.encrypt, false);
    assert.equal(config.options?.trustServerCertificate, true);
  });

  it('lists every missing (or blank) variable by name only', () => {
    assert.throws(
      () => loadDbConfig({ DB_SERVER: 'localhost', DB_USER: '   ' }),
      { message: 'Missing database environment variables: DB_NAME, DB_USER, DB_PASSWORD' },
    );
  });

  it('never puts the password value into the error message', () => {
    try {
      loadDbConfig({ ...baseEnv, DB_PORT: 'abc' });
      assert.fail('expected to throw');
    } catch (err) {
      assert.doesNotMatch((err as Error).message, /placeholder-password/);
    }
  });

  for (const bad of ['abc', '0', '65536', '1.5', '-1']) {
    it(`rejects DB_PORT "${bad}"`, () => {
      assert.throws(() => loadDbConfig({ ...baseEnv, DB_PORT: bad }), /DB_PORT must be an integer/);
    });
  }
});

describe('createPoolProvider', () => {
  it('closePool is a no-op when no connection was opened', async () => {
    const { closePool } = createPoolProvider(loadDbConfig({ ...baseEnv }));
    await closePool();
  });
});

describe('readPort', () => {
  it('defaults to 3000 when PORT is missing or blank', () => {
    assert.equal(readPort(undefined), DEFAULT_PORT);
    assert.equal(readPort(''), DEFAULT_PORT);
    assert.equal(readPort('  '), DEFAULT_PORT);
  });

  it('accepts a valid port', () => {
    assert.equal(readPort('8080'), 8080);
    assert.equal(readPort('1'), 1);
    assert.equal(readPort('65535'), 65535);
  });

  for (const bad of ['abc', '0', '65536', '80.5', '-80']) {
    it(`rejects PORT "${bad}"`, () => {
      assert.throws(() => readPort(bad), /Invalid PORT/);
    });
  }
});
