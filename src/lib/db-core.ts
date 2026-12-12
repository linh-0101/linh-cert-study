import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

import * as schema from "@/db/schema";

type MarkqDatabase = ReturnType<typeof createDatabase>;
type SqlClient = ReturnType<typeof postgres>;

const globalForDatabase = globalThis as typeof globalThis & {
  markqDatabase?: MarkqDatabase;
  markqSql?: SqlClient;
  markqMigration?: Promise<void>;
};

function createDatabase() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is required. Configure the Supabase PostgreSQL connection string.");
  }

  const sql = postgres(connectionString, {
    max: 1,
    prepare: false,
    idle_timeout: 20,
    connect_timeout: 15,
  });
  globalForDatabase.markqSql = sql;
  return drizzle(sql, { schema });
}

export function getDatabase() {
  if (!globalForDatabase.markqDatabase) {
    globalForDatabase.markqDatabase = createDatabase();
  }
  return globalForDatabase.markqDatabase;
}

export async function migrateDatabase() {
  if (!globalForDatabase.markqMigration) {
    globalForDatabase.markqMigration = migrate(getDatabase(), {
      migrationsFolder: "./drizzle-pg",
    });
  }
  await globalForDatabase.markqMigration;
}
