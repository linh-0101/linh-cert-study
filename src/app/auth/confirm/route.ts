import { NextResponse } from "next/server";

import { verifyEmailToken } from "@/lib/auth/supabase-rest";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type");
  if (!tokenHash || !type) {
    return NextResponse.redirect(new URL("/login?error=invalid-link", url.origin));
  }

  try {
    await verifyEmailToken(tokenHash, type);
    return NextResponse.redirect(new URL("/", url.origin));
  } catch {
    return NextResponse.redirect(new URL("/login?error=expired-link", url.origin));
  }
}
