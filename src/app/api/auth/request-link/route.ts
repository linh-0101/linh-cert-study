import { z } from "zod";

import { isEmailAllowed, isSupabaseAuthConfigured, requestEmailLink } from "@/lib/auth/supabase-rest";

const requestSchema = z.object({ email: z.string().email().max(254) });

export async function POST(request: Request) {
  if (!isSupabaseAuthConfigured()) {
    return Response.json({ error: "Authentication is not configured yet." }, { status: 503 });
  }
  const body = await request.json().catch((): unknown => null);
  const input = requestSchema.safeParse(body);
  if (!input.success) return Response.json({ error: "Enter a valid email address." }, { status: 400 });

  const email = input.data.email.trim().toLowerCase();
  if (!isEmailAllowed(email)) {
    return Response.json({ message: "If this email is authorized, a sign-in link will be sent." });
  }

  try {
    await requestEmailLink(email);
    return Response.json({ message: "Check your email for the sign-in link." });
  } catch {
    return Response.json({ error: "Could not send the sign-in link. Please try again later." }, { status: 502 });
  }
}
