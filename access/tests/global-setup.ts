import { readFileSync } from "node:fs";
import { Client } from "pg";

/** Rebuilds the test database from db/schema.sql before the run. Refuses to touch a non-test database. */
export default async function setup() {
  const url = process.env.TEST_DATABASE_URL ?? "postgres://cscs@127.0.0.1:54329/cscs_access_test";
  if (!/test/.test(new URL(url).pathname)) throw new Error("refusing to reset a database whose name does not contain 'test'");
  const c = new Client({ connectionString: url });
  await c.connect();
  await c.query("drop schema public cascade; create schema public;");
  await c.query(readFileSync(new URL("../db/schema.sql", import.meta.url), "utf8"));
  await c.end();
}
