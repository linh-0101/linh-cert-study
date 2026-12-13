import fs from "node:fs/promises";
import path from "node:path";

import { getDatabase } from "../src/lib/db";
import { knowledgeDocuments, quizAssets, quizDocuments } from "../src/db/schema";
import { validateKnowledgeDocument } from "../src/lib/knowledge/catalog-validation";
import { parseKnowledgeMarkdown } from "../src/lib/knowledge/parser";
import type { KnowledgeTopic } from "../src/lib/knowledge/types";
import { parseQuizMarkdown } from "../src/lib/quizzes/parser";

const root = process.cwd();
const quizDirectory = path.join(root, "content", "quizzes");
const knowledgeDirectory = path.join(root, "content", "knowledge");
const assetContentTypes: Record<string, string> = {
  ".avif": "image/avif",
  ".gif": "image/gif",
  ".jpeg": "image/jpeg",
  ".jpg": "image/jpeg",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
};

async function markdownFiles(directory: string, baseDirectory = directory): Promise<string[]> {
  let entries: Awaited<ReturnType<typeof fs.readdir>>;
  try {
    entries = await fs.readdir(directory, { withFileTypes: true });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }

  const files: string[] = [];
  for (const entry of entries) {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...await markdownFiles(fullPath, baseDirectory));
    } else if (entry.isFile() && entry.name.toLowerCase().endsWith(".md")) {
      files.push(path.relative(baseDirectory, fullPath).split(path.sep).join("/"));
    }
  }
  return files.sort((a, b) => a.localeCompare(b));
}

async function assetFiles(directory: string, baseDirectory = directory): Promise<string[]> {
  let entries: Awaited<ReturnType<typeof fs.readdir>>;
  try {
    entries = await fs.readdir(directory, { withFileTypes: true });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
  const files: string[] = [];
  for (const entry of entries) {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await assetFiles(fullPath, baseDirectory));
    else if (entry.isFile() && assetContentTypes[path.extname(entry.name).toLowerCase()]) {
      files.push(path.relative(baseDirectory, fullPath).split(path.sep).join("/"));
    }
  }
  return files.sort((a, b) => a.localeCompare(b));
}

const quizRows: Array<{ sourceFile: string; markdown: string }> = [];
const quizIds = new Set<string>();
const topicReferences: Array<{ sourceFile: string; questionId: string; topicId: string }> = [];

for (const sourceFile of await markdownFiles(quizDirectory)) {
  const markdown = await fs.readFile(path.join(quizDirectory, ...sourceFile.split("/")), "utf8");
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
  const markdown = await fs.readFile(path.join(knowledgeDirectory, ...sourceFile.split("/")), "utf8");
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

const assetRows: Array<{ assetPath: string; contentType: string; data: Buffer }> = [];
for (const assetPath of await assetFiles(quizDirectory)) {
  const extension = path.extname(assetPath).toLowerCase();
  assetRows.push({
    assetPath,
    contentType: assetContentTypes[extension],
    data: await fs.readFile(path.join(quizDirectory, ...assetPath.split("/"))),
  });
}

if (quizRows.length === 0 && knowledgeRows.length === 0 && assetRows.length === 0) {
  throw new Error("No content found. Add private files under content/quizzes and/or content/knowledge.");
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
  for (const row of assetRows) {
    await tx.insert(quizAssets).values(row)
      .onConflictDoUpdate({ target: quizAssets.assetPath, set: { contentType: row.contentType, data: row.data, updatedAt: new Date() } });
  }
});

console.log(`Content import complete: ${quizRows.length} quizzes, ${knowledgeRows.length} knowledge documents, ${assetRows.length} image assets.`);
