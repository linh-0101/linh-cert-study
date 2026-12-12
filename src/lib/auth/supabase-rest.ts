import "server-only";

import { cookies } from "next/headers";

const accessCookie = "study_access_token";
const refreshCookie = "study_refresh_token";

function config() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (!url || !key || !siteUrl) return null;
  return { url: url.replace(/\/$/, ""), key, siteUrl: siteUrl.replace(/\/$/, "") };
}

export function isSupabaseAuthConfigured() {
  return config() !== null;
}

export function isEmailAllowed(email: string) {
  const allowed = (process.env.STUDY_ALLOWED_EMAILS ?? "")
    .split(",")
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);
  return allowed.includes(email.trim().toLowerCase());
}

export async function requestEmailLink(email: string) {
  const settings = config();
  if (!settings) throw new Error("Supabase authentication is not configured.");
  const redirectUrl = `${settings.siteUrl}/auth/confirm`;
  const response = await fetch(`${settings.url}/auth/v1/otp?redirect_to=${encodeURIComponent(redirectUrl)}`, {
    method: "POST",
    headers: {
      apikey: settings.key,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      email,
      create_user: false,
    }),
    cache: "no-store",
  });
  if (!response.ok) {
    const detail: unknown = await response.json().catch(() => null);
    throw new Error(detail && typeof detail === "object" && "msg" in detail && typeof detail.msg === "string"
      ? detail.msg
      : "Could not send the sign-in link.");
  }
}

export async function verifyEmailToken(tokenHash: string, type: string) {
  const settings = config();
  if (!settings) throw new Error("Supabase authentication is not configured.");
  if (type !== "email") throw new Error("Unsupported sign-in link type.");
  const response = await fetch(`${settings.url}/auth/v1/verify`, {
    method: "POST",
    headers: {
      apikey: settings.key,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ token_hash: tokenHash, type }),
    cache: "no-store",
  });
  if (!response.ok) throw new Error("The sign-in link is invalid or has expired.");
  const result: unknown = await response.json();
  if (!result || typeof result !== "object" || !("access_token" in result) ||
      typeof result.access_token !== "string" || !("refresh_token" in result) ||
      typeof result.refresh_token !== "string" || !("user" in result) ||
      !result.user || typeof result.user !== "object" || !("email" in result.user) ||
      typeof result.user.email !== "string" || !isEmailAllowed(result.user.email)) {
    throw new Error("This email is not authorized to access the study app.");
  }
  const store = await cookies();
  const options = {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: 60 * 60,
  };
  store.set(accessCookie, result.access_token, options);
  store.set(refreshCookie, result.refresh_token, { ...options, maxAge: 60 * 60 * 24 * 30 });
}

export async function getAuthenticatedUserId() {
  const settings = config();
  if (!settings) return null;
  const store = await cookies();
  let token = store.get(accessCookie)?.value;
  if (!token) return null;
  let response = await fetch(`${settings.url}/auth/v1/user`, {
    headers: { apikey: settings.key, Authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  if (response.status === 401) {
    const refreshToken = store.get(refreshCookie)?.value;
    if (!refreshToken) return null;
    const refreshResponse = await fetch(`${settings.url}/auth/v1/token?grant_type=refresh_token`, {
      method: "POST",
      headers: { apikey: settings.key, "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: refreshToken }),
      cache: "no-store",
    });
    if (!refreshResponse.ok) {
      await clearAuthCookies();
      return null;
    }
    const refreshed: unknown = await refreshResponse.json();
    if (!refreshed || typeof refreshed !== "object" || !("access_token" in refreshed) ||
        typeof refreshed.access_token !== "string" || !("refresh_token" in refreshed) ||
        typeof refreshed.refresh_token !== "string") {
      await clearAuthCookies();
      return null;
    }
    token = refreshed.access_token;
    const cookieOptions = {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax" as const,
      path: "/",
      maxAge: 60 * 60,
    };
    store.set(accessCookie, refreshed.access_token, cookieOptions);
    store.set(refreshCookie, refreshed.refresh_token, { ...cookieOptions, maxAge: 60 * 60 * 24 * 30 });
    response = await fetch(`${settings.url}/auth/v1/user`, {
      headers: { apikey: settings.key, Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
  }
  if (!response.ok) return null;
  const user: unknown = await response.json();
  if (!user || typeof user !== "object" || !("id" in user) || typeof user.id !== "string" ||
      !("email" in user) || typeof user.email !== "string" || !isEmailAllowed(user.email)) return null;
  return user.id;
}

export async function clearAuthCookies() {
  const store = await cookies();
  store.delete(accessCookie);
  store.delete(refreshCookie);
}
