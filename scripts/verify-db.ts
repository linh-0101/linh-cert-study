import postgres from "postgres";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL is required. Configure it in .env.local before verifying Supabase.");
}

const sql = postgres(connectionString, { max: 1, prepare: false, connect_timeout: 15 });

try {
  const [tables] = await sql`
    select
      to_regclass('public.users') as users,
      to_regclass('public.attempts') as attempts,
      to_regclass('public.attempt_answers') as attempt_answers,
      to_regclass('public.quiz_documents') as quiz_documents,
      to_regclass('public.knowledge_documents') as knowledge_documents,
      to_regclass('public.quiz_assets') as quiz_assets
  `;

  const missing = Object.entries(tables)
    .filter(([, value]) => value === null)
    .map(([name]) => name);

  if (missing.length > 0) {
    console.error(`Supabase schema is incomplete. Missing tables: ${missing.join(", ")}`);
    console.error("Run: bun run db:migrate");
    process.exitCode = 1;
  } else {
    const [counts] = await sql`
      select
        (select count(*)::int from public.quiz_documents) as quiz_documents,
        (select count(*)::int from public.knowledge_documents) as knowledge_documents,
        (select count(*)::int from public.quiz_assets) as quiz_assets
    `;
    console.log("Supabase database connection: OK");
    console.log("Required tables: 6/6");
    console.log(`Imported content: ${counts.quiz_documents} quiz documents, ${counts.knowledge_documents} knowledge documents, ${counts.quiz_assets} image assets`);
  }
} catch (error) {
  console.error("Could not verify Supabase PostgreSQL. Check DATABASE_URL and network access.");
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
} finally {
  await sql.end();
}
