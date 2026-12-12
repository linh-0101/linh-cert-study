import { NextResponse } from "next/server";

import { clearAuthCookies } from "@/lib/auth/supabase-rest";

export async function POST(request: Request) {
  await clearAuthCookies();
  return NextResponse.redirect(new URL("/login", request.url), { status: 303 });
}
