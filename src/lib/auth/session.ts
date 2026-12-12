import "server-only";

import { getAuthenticatedUserId } from "@/lib/auth/supabase-rest";

export async function getSessionUserId() {
  return getAuthenticatedUserId();
}

export async function requireSessionUserId() {
  const userId = await getSessionUserId();
  if (!userId) throw new Error("Authentication is required.");
  return userId;
}
