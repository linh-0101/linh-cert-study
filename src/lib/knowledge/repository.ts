import "server-only";

import { asc } from "drizzle-orm";

import { knowledgeDocuments as knowledgeDocumentsTable } from "@/db/schema";
import { getDatabase } from "@/lib/db";
import { validateKnowledgeDocument } from "./catalog-validation";
import { KnowledgeFormatError, parseKnowledgeMarkdown } from "./parser";
import type { KnowledgeDocument, KnowledgeDocumentSummary, KnowledgeTopic } from "./types";

export type KnowledgeCatalog = {
  documents: KnowledgeDocument[];
  topics: Map<string, KnowledgeTopic>;
  errors: KnowledgeFormatError[];
};

export async function readKnowledgeCatalog(): Promise<KnowledgeCatalog> {
  const documents: KnowledgeDocument[] = [];
  const topics = new Map<string, KnowledgeTopic>();
  const errors: KnowledgeFormatError[] = [];
  const rows = await getDatabase().select().from(knowledgeDocumentsTable).orderBy(asc(knowledgeDocumentsTable.sourceFile));
  for (const row of rows) {
    try {
      const document = parseKnowledgeMarkdown(row.markdown, row.sourceFile);
      validateKnowledgeDocument(document, topics);
      for (const topic of document.topics) topics.set(topic.id, topic);
      documents.push(document);
    } catch (error) {
      errors.push(error instanceof KnowledgeFormatError ? error : new KnowledgeFormatError(row.sourceFile, error instanceof Error ? error.message : "unknown error"));
    }
  }
  return { documents, topics, errors };
}

export function toKnowledgeDocumentSummary(document: KnowledgeDocument): KnowledgeDocumentSummary {
  return {
    subject: document.subject,
    subjectTitle: document.subjectTitle,
    title: document.title,
    description: document.description,
    topicCount: document.topics.length,
  };
}
