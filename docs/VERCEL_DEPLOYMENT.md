# Deploy to Vercel + Supabase

This app is a Next.js server-rendered application. It requires Supabase Auth and a PostgreSQL database; quiz and knowledge content is imported from private local files.

## 1. Prepare Supabase

1. In Supabase, keep the project URL and publishable key available.
2. Enable Authentication → Providers → Email.
3. Disable public sign-ups and create the invited user(s) in Authentication → Users.
4. In Authentication → URL Configuration, add the Vercel production origin to Redirect URLs:
   `https://YOUR-APP.vercel.app/**`
5. Keep `http://localhost:3000/**` as a redirect URL only if local development is needed.
6. Set the email template confirmation URL to:
   `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email`
7. Choose a PostgreSQL connection string. For Vercel serverless, prefer the Supabase Transaction pooler (normally port 6543). The app disables prepared statements. Use a direct/session connection locally if needed for import/migrations.

Do not expose the database password or Supabase secret/service-role key in browser code, GitHub, or chat.

## 2. Create the Vercel project

1. Import `linh-0101/linh-cert-study` into Vercel.
2. Set Production Branch to `deploy/supabase-postgres` for the initial rollout. Do not merge the PR into `main` until verification is complete.
3. Framework preset: Next.js.
4. Root Directory: repository root.
5. Install command: `bun install --frozen-lockfile` (or leave automatic Bun detection enabled).
6. Build command: `bun run build`.
7. Output directory: leave the Next.js default.

## 3. Set Vercel environment variables

Add the following for **Production**. Add Preview values too only if you intend to test Preview deployments.

| Variable | Value |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase publishable key (`sb_publishable_...`) |
| `NEXT_PUBLIC_SITE_URL` | Exact Vercel production origin, e.g. `https://YOUR-APP.vercel.app`, no trailing slash |
| `STUDY_ALLOWED_EMAILS` | Exact invited email address(es), comma-separated |
| `DATABASE_URL` | Supabase PostgreSQL connection string; keep secret |

Optional:
- `MARKQ_ADMIN_TOKEN`: at least 32 random characters; enables the protected quiz editor at `/manage`.
- `OPENROUTER_API_KEY`: enables the AI tutor.

Never prefix database passwords, admin tokens, or AI keys with `NEXT_PUBLIC_`.

## 4. Create the database schema and import private study content

Run these commands from the local project root, with Bun installed and `DATABASE_URL` configured in local `.env.local`:

```bash
bun install --frozen-lockfile
bun run db:migrate
bun run db:verify
bun run db:import-content
```

The private source material belongs in local `content/quizzes/` and `content/knowledge/` folders. Do not commit these folders, Word dumps, PDFs, or answer keys to this public GitHub repository. The import script validates the Markdown and stores supported quiz images in PostgreSQL.

After import, run `bun run db:verify` again and confirm the quiz, knowledge, and image counts are non-zero where expected.

## 5. Deploy and verify

1. Trigger the first Production deployment from the Vercel project.
2. Set Supabase Authentication → URL Configuration → Site URL to the Vercel production origin.
3. Confirm Redirect URLs include the production origin wildcard.
4. Redeploy in Vercel after changing environment variables.
5. Open `https://YOUR-APP.vercel.app/api/health`. Expect HTTP 200 and `status: "ok"`; content counts should match the import.
6. Test the full user flow: request email link → open link → load quiz → answer and save → submit → review → analytics.
7. Test that an email not on the allowlist cannot establish a session.

## 6. GitHub Actions

The repository contains a CI workflow for quiz validation, lint, TypeScript, tests, and production build. On a fork, GitHub may require Actions to be enabled manually under the repository's Actions tab before runs execute. Do not treat a deployment as verified until the workflow has completed successfully.

## Rollback

If the deployment fails, use Vercel's deployment history to redeploy the previous known-good deployment. Keep the database migration additive and do not delete tables or private content during rollback.
