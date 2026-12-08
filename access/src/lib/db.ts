import "server-only";
import { Pool, type PoolClient, type QueryResultRow } from "pg";
import { dbModeSetting } from "./mode";

const globalForPg = globalThis as unknown as { cscsPool?: Pool };

function makePool(): Pool {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is not set");
  return new Pool({
    connectionString,
    max: Number(process.env.DB_POOL_MAX ?? 5),
    ssl: process.env.DATABASE_SSL === "require" ? { rejectUnauthorized: false } : undefined,
    // The service mode reaches the database so the data_kind guard (schema.sql) applies to every write.
    options: `-c cscs.mode=${dbModeSetting()}`,
  });
}

export function pool(): Pool {
  if (!globalForPg.cscsPool) globalForPg.cscsPool = makePool();
  return globalForPg.cscsPool;
}

export async function q<T extends QueryResultRow = QueryResultRow>(text: string, params: unknown[] = []): Promise<T[]> {
  const res = await pool().query<T>(text, params);
  return res.rows;
}

export async function q1<T extends QueryResultRow = QueryResultRow>(text: string, params: unknown[] = []): Promise<T | null> {
  const rows = await q<T>(text, params);
  return rows[0] ?? null;
}

export async function tx<T>(fn: (c: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool().connect();
  try {
    await client.query("begin");
    const out = await fn(client);
    await client.query("commit");
    return out;
  } catch (e) {
    await client.query("rollback").catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}
