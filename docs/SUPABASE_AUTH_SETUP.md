# Invite-only email authentication

This repository uses Supabase Auth for email magic-link sign-in. Only addresses listed in `STUDY_ALLOWED_EMAILS` can request a link or establish an application session.

## Environment variables

Configure these on the deployment platform (never commit real values):

- `NEXT_PUBLIC_SUPABASE_URL`: Supabase project URL.
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`: Supabase publishable/anon key.
- `NEXT_PUBLIC_SITE_URL`: canonical application origin, for example `https://study.example.com`.
- `STUDY_ALLOWED_EMAILS`: comma-separated list of invited email addresses, compared case-insensitively.

Do not use a service-role key in the browser or commit any key to this repository.

## Supabase dashboard

1. Create a Supabase project.
2. In Authentication → Providers → Email, enable email sign-in and configure the email template to use the token-hash confirmation URL supplied by Supabase.
3. In Authentication → URL Configuration, add the deployed origin and the local development origin to the allowed redirect URLs. Add `/auth/confirm` as the redirect target if the dashboard requires an exact URL.
4. Disable public sign-ups. The app requests OTP with `create_user: false`; invited addresses must already exist as Supabase Auth users. Invite/create those users from the Supabase dashboard.
5. Set the environment variables above in the hosting platform and redeploy.

## Current scope

The login request and confirmation endpoints are the first authentication slice. Before using this deployment with private study data, protect every page and API route with the authenticated-user guard and migrate existing guest-owned attempt records. Do not upload private question dumps or answer keys to this public repository.
