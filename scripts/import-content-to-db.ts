import fs from "node:fs/promises";
import path from "node:path";

import { getDatabase } from "../src/lib/db";
import { quizDocuments, knowledgeDocuments } from "../src/db/schema";
import { parseQuizMarkdown } from "../src/lib/quizzes/parser";
import { parseKnowledgeMarkdown } from "../src/lib/knowledge/parser";
import { validateKnowledgeDocument } from "../src/lib/knowledge/catalog-validation";
import type { KnowledgeTopic } from "../src/lib/knowledge/types";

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

const db = getDatabase();
let quizCount = 0;
let knowledgeCount = 0;

for (const sourceFile of await markdownFiles(quizDirectory)) {
  const markdown = await fs.readFile(path.join(quizDirectory, sourceFile), "utf8");
  const quiz = parseQuizMarkdown(markdown, sourceFile);
  await db.insert(quizDocuments).values({ sourceFile, markdown })
    .onConflictDoUpdate({ target: quizDocuments.sourceFile, set: { markdown, updatedAt: new Date() } });
  quizCount += 1;
  console.log(`Imported quiz ${quiz.id} from ${sourceFile}`);
}

const knownTopics = new Map<string, KnowledgeTopic>();
for (const sourceFile of await markdownFiles(knowledgeDirectory)) {
  const markdown = await fs.readFile(path.join(knowledgeDirectory, sourceFile), "utf8");
  const document = parseKnowledgeMarkdown(markdown, sourceFile);
  validateKnowledgeDocument(document, knownTopics);
  for (const topic of document.topics) knownTopics.set(topic.id, topic);
  await db.insert(knowledgeDocuments).values({ sourceFile, markdown })
    .onConflictDoUpdate({ target: knowledgeDocuments.sourceFile, set: { markdown, updatedAt: new Date() } });
  knowledgeCount += 1;
  console.log(`Imported knowledge ${document.subject} from ${sourceFile}`);
}

console.log(`Content import complete: ${quizCount} quizzes, ${knowledgeCount} knowledge documents.`);
