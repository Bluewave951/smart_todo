/**
 * Run every sql/*.sql file (sorted by name) against the database in .env.
 * Usage: npm run db:migrate
 *
 * - Splits each file into batches on lines containing only `GO` (like sqlcmd/SSMS)
 * - Uses ONE connection so session settings (e.g. SET NOEXEC) carry across batches
 * - Stops at the first error
 */
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sql from 'mssql';
import { loadDbConfig } from '../config/db.ts';

const SQL_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../sql');

export function splitBatches(script: string): string[] {
  return script
    .split(/^\s*GO\s*;?\s*$/im)
    .map((batch) => batch.trim())
    .filter((batch) => batch.length > 0);
}

async function main(): Promise<void> {
  const config = loadDbConfig();
  const pool = new sql.ConnectionPool({ ...config, pool: { max: 1, min: 1 }, connectionTimeout: 60_000 });
  await pool.connect();

  try {
    const { recordset } = await pool.request().query<{ db: string }>('SELECT DB_NAME() AS db');
    const currentDb = recordset[0]?.db;
    if (currentDb !== config.database) {
      throw new Error(`Connected to "${currentDb}" but DB_NAME is "${config.database}"`);
    }
    console.log(`Database: ${currentDb}`);

    const files = (await readdir(SQL_DIR)).filter((f) => f.endsWith('.sql')).sort();
    for (const file of files) {
      const batches = splitBatches(await readFile(path.join(SQL_DIR, file), 'utf8'));
      console.log(`\n> ${file} (${batches.length} batches)`);
      for (const [i, batch] of batches.entries()) {
        try {
          const result = await pool.request().batch(batch);
          for (const rows of result.recordsets as sql.IRecordSet<unknown>[]) {
            if (rows.length > 0) console.table(rows);
          }
        } catch (err) {
          throw new Error(`${file} batch ${i + 1} failed: ${err instanceof Error ? err.message : String(err)}`);
        }
      }
      console.log(`  done`);
    }
  } finally {
    await pool.close();
  }
}

main().catch((err: unknown) => {
  console.error(`\n[db:migrate] ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
