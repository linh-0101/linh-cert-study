# Invite-only email authentication

The app uses Supabase Auth email OTP/magic links. The application allowlist is enforced server-side by `STUDY_ALLOWED_EMAILS`.

## Values to configure

Set these environment variables in the deployment platform (and in local `.env.local` for development):

- `NEXT_PUBLIC_SUPABASE_URL=https://folrhijeceoskqverxmy.supabase.co`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`: the Supabase publishable key (the `sb_publishable_...` value).
- `NEXT_PUBLIC_SITE_URL`: exact public origin of the deployed app, without a trailing slash.
- `STUDY_ALLOWED_EMAILS`: comma-separated invited email addresses.

The Supabase URL and publishable key are intended for client-side project identification; never use or share the Supabase service-role/secret key. Do not commit real environment values to this public repository.

## PostgreSQL database

Set `DATABASE_URL` to the Supabase PostgreSQL connection string. For Vercel serverless functions, prefer the **Transaction pooler** connection string (typically port `6543`); the app's PostgreSQL client has prepared statements disabled to support transaction pooling. Use a direct or Session pooler connection for local migration/import tasks if the Transaction pooler is unavailable or unsuitable for your network. Keep the database password private and store this value only in Vercel Environment Variables and local `.env.local`.

Before first use, run `bun run db:migrate` from a trusted local environment with `DATABASE_URL` set. This creates the app tables, including quiz/knowledge Markdown and private quiz image assets. The migration is safe to re-run. Then run `bun run db:verify` to confirm the connection and all six required tables before importing content.

## Supabase dashboard

1. Open Authentication → Providers → Email and enable email sign-in.
2. Open Authentication → URL Configuration and add the app origin to **Redirect URLs**. Add the local origin (for example `http://localhost:3000/**`) only if developing locally.
3. Set the email template's confirmation link to:
   `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email`
   The app verifies this one-time token hash server-side.
4. Disable public sign-ups. The app requests OTP with `create_user: false`, so create/invite each authorized user in Authentication → Users.
5. Add each invited address to `STUDY_ALLOWED_EMAILS` in the deployment environment. Email comparison is case-insensitive.
6. Redeploy after setting environment variables.

## Current scope and privacy

- The login page is `/login`.
- The application only establishes a session for an email that appears in `STUDY_ALLOWED_EMAILS`.
- Private quiz files, dumps, answer keys, and personal study notes must stay outside this public repository.

## Import private quiz and knowledge content

Quiz/knowledge Markdown and quiz image assets are stored in PostgreSQL at runtime. Keep the source files on your private machine; do not commit them to this public repository.

1. Configure `DATABASE_URL` locally using the Supabase PostgreSQL connection string.
2. Put quiz Markdown files in `content/quizzes/`, knowledge Markdown files in `content/knowledge/`, and referenced image files in their matching relative paths under `content/quizzes/`.
3. Run `bun run db:migrate` to create/update the PostgreSQL schema.
4. Run `bun run db:import-content` to validate and upsert the Markdown and supported image files into Supabase PostgreSQL.
5. Check `/api/health` after the application is deployed.

The import command only uploads Markdown files from the two content directories and supported image files (AVIF, GIF, JPEG, JPG, PNG, SVG, WEBP) from the quiz content directory. It does not upload Word dumps, PDFs, answer-key files, or other file types. Image URLs are served only to authenticated sessions. Keep `DATABASE_URL` secret and never paste it into source control.
