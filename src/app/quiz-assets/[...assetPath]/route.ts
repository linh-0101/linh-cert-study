import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";

import { quizAssets } from "@/db/schema";
import { getDatabase } from "@/lib/db";
import { getSessionUserId } from "@/lib/auth/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ assetPath: string[] }> },
) {
  const userId = await getSessionUserId();
  if (!userId) return new Response("Not found", { status: 404 });

  const { assetPath } = await params;
  if (assetPath.length === 0 || assetPath.some((segment) =>
    !segment || segment === "." || segment === ".." || segment.includes("/") || segment.includes("\\")
  )) notFound();

  const key = assetPath.join("/");
  const asset = await getDatabase().select({
    contentType: quizAssets.contentType,
    data: quizAssets.data,
  }).from(quizAssets).where(eq(quizAssets.assetPath, key)).limit(1);

  if (!asset[0]) notFound();
  return new Response(new Uint8Array(asset[0].data), {
    headers: {
      "Content-Type": asset[0].contentType,
      "Cache-Control": "private, max-age=3600",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
