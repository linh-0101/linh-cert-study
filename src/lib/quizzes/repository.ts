import "server-only";

import { asc, eq } from "drizzle-orm";

import { getDatabase } from "@/lib/db";
import { quizDocuments as quizDocumentsTable } from "@/db/schema";
import { parseQuizMarkdown, QuizFormatError } from "./parser";
import type { Quiz } from "./types";
import { toQuizSummary } from "./types";

export type QuizCatalog = { quizzes: Quiz[]; errors: QuizFormatError[] };
export type QuizDocument = { sourceFile: string; markdown: string; quiz: Quiz | null; error: string | null };

async function rows() {
  return getDatabase().select().from(quizDocumentsTable).orderBy(asc(quizDocumentsTable.sourceFile));
}

export async function readQuizCatalog(): Promise<QuizCatalog> {
  const quizzes: Quiz[] = [];
  const errors: QuizFormatError[] = [];
  const seenIds = new Set<string>();
  for (const row of await rows()) {
    try {
      const quiz = parseQuizMarkdown(row.markdown, row.sourceFile);
      if (seenIds.has(quiz.id)) throw new QuizFormatError(row.sourceFile, `duplicate quiz ID: ${quiz.id}`);
      seenIds.add(quiz.id);
      if (quiz.published) quizzes.push(quiz);
    } catch (error) {
      const issue = error instanceof QuizFormatError ? error : new QuizFormatError(row.sourceFile, error instanceof Error ? error.message : "unknown error");
      errors.push(issue);
      if (process.env.NODE_ENV !== "test") console.error(issue.message);
    }
  }
  quizzes.sort((a, b) => a.title.localeCompare(b.title, "vi"));
  return { quizzes, errors };
}

export async function getQuizById(id: string) {
  const catalog = await readQuizCatalog();
  return catalog.quizzes.find((quiz) => quiz.id === id && quiz.visibility !== "private") ?? null;
}

export async function getQuizSummaries() {
  return (await readQuizCatalog()).quizzes.filter((quiz) => quiz.visibility === "public").map(toQuizSummary);
}

export async function getPublicQuizCatalog() {
  const catalog = await readQuizCatalog();
  return { quizzes: catalog.quizzes.filter((quiz) => quiz.visibility === "public"), errors: catalog.errors };
}

export async function readQuizDocuments(): Promise<QuizDocument[]> {
  return (await rows()).map((row) => {
    try {
      return { sourceFile: row.sourceFile, markdown: row.markdown, quiz: parseQuizMarkdown(row.markdown, row.sourceFile), error: null };
    } catch (error) {
      return { sourceFile: row.sourceFile, markdown: row.markdown, quiz: null, error: error instanceof Error ? error.message : "Unknown quiz format error" };
    }
  });
}

export async function saveQuizDocument(sourceFile: string, markdown: string) {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*\.md$/.test(sourceFile)) {
    throw new QuizFormatError(sourceFile, "filename must use kebab-case and end in .md");
  }
  const quiz = parseQuizMarkdown(markdown, sourceFile);
  const documents = await readQuizDocuments();
  const duplicate = documents.find((document) => document.sourceFile !== sourceFile && document.quiz?.id === quiz.id);
  if (duplicate) throw new QuizFormatError(sourceFile, `quiz ID is already used by ${duplicate.sourceFile}`);
  await getDatabase().insert(quizDocumentsTable).values({ sourceFile, markdown })
    .onConflictDoUpdate({ target: quizDocumentsTable.sourceFile, set: { markdown, updatedAt: new Date() } });
  return quiz;
}

export async function deleteQuizDocument(sourceFile: string) {
  await getDatabase().delete(quizDocumentsTable).where(eq(quizDocumentsTable.sourceFile, sourceFile));
}
