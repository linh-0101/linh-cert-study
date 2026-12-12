import { readFile } from "node:fs/promises";
import postgres from "postgres";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error("DATABASE_URL is required.");

const sql = postgres(connectionString, { max: 1, prepare: false });
try {
  const migration = await readFile(new URL("../drizzle-pg/0000_initial.sql", import.meta.url), "utf8");
  await sql.unsafe(migration);
  console.log("PostgreSQL schema is ready.");
} finally {
  await sql.end();
}
