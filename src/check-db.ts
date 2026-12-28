import { sql } from "drizzle-orm";
import { db, pool } from "./db/index.js";

try {
  const { rows } = await db.execute<{ version: string }>(sql`SELECT version()`);
  const version = rows[0]?.version;
  if (!version) throw new Error("Postgres did not return a version.");
  console.log(`Postgres version: ${version}`);
} catch (error) {
  console.error(error instanceof Error ? error.message : "Database check failed.");
  process.exitCode = 1;
} finally {
  await pool.end();
}
