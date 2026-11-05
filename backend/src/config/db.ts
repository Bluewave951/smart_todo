import sql from 'mssql';
import type { ConnectionPool, config as MssqlConfig } from 'mssql';

const REQUIRED_VARS = ['DB_SERVER', 'DB_NAME', 'DB_USER', 'DB_PASSWORD'] as const;

/**
 * Build mssql config from environment variables.
 * Throws a message listing missing variable NAMES only (never values).
 */
export function loadDbConfig(env: NodeJS.ProcessEnv = process.env): MssqlConfig {
  const missing = REQUIRED_VARS.filter((name) => !env[name]?.trim());
  if (missing.length > 0) {
    throw new Error(`Missing database environment variables: ${missing.join(', ')}`);
  }

  const port = env.DB_PORT ? Number(env.DB_PORT) : 1433;
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('DB_PORT must be an integer between 1 and 65535');
  }

  return {
    server: env.DB_SERVER as string,
    port,
    database: env.DB_NAME as string,
    user: env.DB_USER as string,
    password: env.DB_PASSWORD as string,
    options: {
      encrypt: env.DB_ENCRYPT !== 'false', // default true
      trustServerCertificate: env.DB_TRUST_SERVER_CERTIFICATE === 'true', // default false
      useUTC: true, // DATETIME2 columns store UTC
    },
    pool: { max: 10, min: 0, idleTimeoutMillis: 30_000 },
    connectionTimeout: 15_000,
    requestTimeout: 15_000,
  };
}

/**
 * Lazily connected, shared pool. If connecting fails the cached promise is
 * cleared so the next request retries instead of failing forever.
 */
export function createPoolProvider(dbConfig: MssqlConfig) {
  let poolPromise: Promise<ConnectionPool> | undefined;

  async function getPool(): Promise<ConnectionPool> {
    if (!poolPromise) {
      const pool = new sql.ConnectionPool(dbConfig);
      pool.on('error', (err: Error) => console.error('[db] pool error:', err.message));
      poolPromise = pool.connect().catch((err: unknown) => {
        poolPromise = undefined;
        throw err;
      });
    }
    return poolPromise;
  }

  async function closePool(): Promise<void> {
    if (!poolPromise) return;
    const pending = poolPromise;
    poolPromise = undefined;
    try {
      await (await pending).close();
    } catch {
      // connection never opened - nothing to close
    }
  }

  return { getPool, closePool };
}

export type GetPool = () => Promise<ConnectionPool>;
