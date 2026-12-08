import { readFileSync } from "node:fs";
import { Client } from "pg";

/**
 * Creates this run's own test database from db/schema.sql and drops it afterwards. Refuses any database
 * whose name does not contain 'test'. Databases left behind by runs whose process is gone are dropped too.
 */
const RUN = /_r(\d+)_[0-9a-z]+$/;
export default async function setup() {
  const url = new URL(process.env.CSCS_TEST_RUN_DB ?? "");
  const name = url.pathname.slice(1);
  if (!/test/.test(name) || !RUN.test(name)) throw new Error("refusing a test database that is not a per-run 'test' database");
  const admin = new URL(url); admin.pathname = "/postgres";
  const a = new Client({ connectionString: admin.toString() });
  await a.connect();
  const base = name.replace(RUN, "");
  for (const { datname } of (await a.query<{ datname: string }>(`select datname from pg_database where datname like $1`, [`${base}\\_r%`])).rows) {
    const pid = Number(RUN.exec(datname)?.[1]);
    let alive = false; try { process.kill(pid, 0); alive = true; } catch { /* gone */ }
    if (!alive) await a.query(`drop database if exists "${datname}" with (force)`);
  }
  await a.query(`create database "${name}"`);
  await a.end();
  const c = new Client({ connectionString: url.toString() });
  await c.connect();
  await c.query(readFileSync(new URL("../db/schema.sql", import.meta.url), "utf8"));
  await c.end();
  return async () => {
    const d = new Client({ connectionString: admin.toString() });
    await d.connect();
    await d.query(`drop database if exists "${name}" with (force)`);
    await d.end();
  };
}
