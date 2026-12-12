import fs from "node:fs/promises";
import path from "node:path";

import { getDatabase } from "../src/lib/db";
import { knowledgeDocuments, quizDocuments } from "../src/db/schema";
import { validateKnowledgeDocument } from "../src/lib/knowledge/catalog-validation";
import { parseKnowledgeMarkdown } from "../src/lib/knowledge/parser";
import type { KnowledgeTopic } from "../src/lib/knowledge/types";
import { parseQuizMarkdown } from "../src/lib/quizzes/parser";

const root = process.cwd();
const quizDirectory = path.join(root, "content", "quizzes");
const knowledgeDirectory = path.join(root, "content", "knowledge");

async function markdownFiles(directory: string) {
  try {
    return (await fs.readdir(directory, { withFileTypes: true }))
      .filter((entry) => entry.isFile() && entry.name.endsWith(".md"))
      .map((entry) => entry.name)
      .sort((a, b) => a.localeCompare(b));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
}

const quizRows: Array<{ sourceFile: string; markdown: string }> = [];
const quizIds = new Set<string>();
const topicReferences: Array<{ sourceFile: string; questionId: string; topicId: string }> = [];

for (const sourceFile of await markdownFiles(quizDirectory)) {
  const markdown = await fs.readFile(path.join(quizDirectory, sourceFile), "utf8");
  const quiz = parseQuizMarkdown(markdown, sourceFile);
  if (quizIds.has(quiz.id)) throw new Error(`Duplicate quiz ID: ${quiz.id} (${sourceFile})`);
  quizIds.add(quiz.id);
  for (const question of quiz.questions) {
    if (question.topicId) topicReferences.push({ sourceFile, questionId: question.id, topicId: question.topicId });
  }
  quizRows.push({ sourceFile, markdown });
}

const knowledgeRows: Array<{ sourceFile: string; markdown: string }> = [];
const knownTopics = new Map<string, KnowledgeTopic>();

for (const sourceFile of await markdownFiles(knowledgeDirectory)) {
  const markdown = await fs.readFile(path.join(knowledgeDirectory, sourceFile), "utf8");
  const document = parseKnowledgeMarkdown(markdown, sourceFile);
  validateKnowledgeDocument(document, knownTopics);
  for (const topic of document.topics) knownTopics.set(topic.id, topic);
  knowledgeRows.push({ sourceFile, markdown });
}

for (const reference of topicReferences) {
  if (!knownTopics.has(reference.topicId)) {
    throw new Error(`${reference.sourceFile} (${reference.questionId}): unknown topic ID: ${reference.topicId}`);
  }
}

if (quizRows.length === 0 && knowledgeRows.length === 0) {
  throw new Error("No Markdown content found. Add private files under content/quizzes and/or content/knowledge.");
}

const db = getDatabase();
await db.transaction(async (tx) => {
  for (const row of quizRows) {
    await tx.insert(quizDocuments).values(row)
      .onConflictDoUpdate({ target: quizDocuments.sourceFile, set: { markdown: row.markdown, updatedAt: new Date() } });
  }
  for (const row of knowledgeRows) {
    await tx.insert(knowledgeDocuments).values(row)
      .onConflictDoUpdate({ target: knowledgeDocuments.sourceFile, set: { markdown: row.markdown, updatedAt: new Date() } });
  }
});

console.log(`Content import complete: ${quizRows.length} quizzes, ${knowledgeRows.length} knowledge documents.`);
