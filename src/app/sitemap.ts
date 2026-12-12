import type { MetadataRoute } from "next";

import { getQuizSummaries } from "@/lib/quizzes/repository";
import { siteUrl } from "@/lib/site";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const quizzes = await getQuizSummaries();
  return [
    {
      url: siteUrl.toString(),
      changeFrequency: "weekly",
      priority: 1,
    },
    ...quizzes.map((quiz) => ({
      url: new URL(`/quiz/${quiz.id}`, siteUrl).toString(),
      changeFrequency: "monthly" as const,
      priority: 0.8,
    })),
  ];
}
