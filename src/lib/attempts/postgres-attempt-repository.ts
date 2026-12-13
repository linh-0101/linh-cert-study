import "server-only";

import { and, desc, eq, ne } from "drizzle-orm";
import { z } from "zod";
import { attemptAnswers, attempts, users, type AttemptAnswerRow, type AttemptRow } from "@/db/schema";
import { getDatabase } from "@/lib/db";
import type { AttemptRepository, FinalAttemptUpdate, ProgressUpdate } from "./repository-port";
import type { Attempt, AttemptAnswer, AttemptSummary } from "./types";

const optionSchema = z.object({ id: z.string(), content: z.string() });
const stringArraySchema = z.array(z.string());
const optionArraySchema = z.array(optionSchema);
const settingsSchema = z.object({
  timeLimitMinutes: z.number().nullable(), shuffleQuestions: z.boolean(), shuffleOptions: z.boolean(),
  navigationMode: z.enum(["free", "sequential"]), allowUnanswered: z.boolean(),
  reviewMode: z.enum(["after-submit", "never"]), passingScore: z.number().nullable(),
  expireBehavior: z.enum(["auto-submit", "mark-expired"]), scoringMode: z.enum(["exact", "partial"]),
  incorrectPenalty: z.number(), attemptsAllowed: z.number().nullable(),
});
function parseJson<T>(raw: string, schema: z.ZodType<T>, name: string): T {
  try { return schema.parse(JSON.parse(raw)); } catch { throw new Error(`Stored ${name} is invalid`); }
}
function mapAnswer(row: AttemptAnswerRow): AttemptAnswer {
  return {
    id: row.id, questionId: row.questionId, topicId: row.topicId || null, questionOrder: row.questionOrder,
    prompt: row.questionSnapshot, options: parseJson(row.optionsSnapshot, optionArraySchema, "options"),
    selectedOptions: parseJson(row.selectedOptions, stringArraySchema, "selected options"),
    correctOptions: parseJson(row.correctOptions, stringArraySchema, "correct options"),
    selectionMode: row.selectionMode, points: row.points, earnedPoints: row.earnedPoints,
    isCorrect: row.isCorrect, isFlagged: row.isFlagged, explanation: row.explanationSnapshot, updatedAt: row.updatedAt,
  };
}
function mapSummary(row: AttemptRow): AttemptSummary {
  const settings = parseJson(row.settingsSnapshot, settingsSchema, "settings");
  return {
    id: row.id, quizId: row.quizId, quizTitle: row.quizTitle, quizSchemaVersion: row.quizSchemaVersion === 2 ? 2 : 1,
    status: row.status, correctCount: row.correctCount, incorrectCount: row.incorrectCount,
    unansweredCount: row.unansweredCount, totalQuestions: row.totalQuestions, earnedPoints: row.earnedPoints,
    totalPoints: row.totalPoints, scorePercent: row.scorePercent, passed: row.passed, startedAt: row.startedAt,
    expiresAt: row.expiresAt, updatedAt: row.updatedAt, submittedAt: row.submittedAt, version: row.version,
    reviewMode: settings.reviewMode,
  };
}
async function loadAttempt(row: AttemptRow): Promise<Attempt> {
  const rows = await getDatabase().select().from(attemptAnswers)
    .where(eq(attemptAnswers.attemptId, row.id)).orderBy(attemptAnswers.questionOrder);
  return {
    ...mapSummary(row), userId: row.userId,
    settings: parseJson(row.settingsSnapshot, settingsSchema, "settings"),
    questionOrder: parseJson(row.questionOrderSnapshot, stringArraySchema, "question order"),
    answers: rows.map(mapAnswer),
  };
}
export class PostgresAttemptRepository implements AttemptRepository {
  async ensureUser(userId: string, displayName: string, now: string) {
    await getDatabase().insert(users).values({ id: userId, displayName, createdAt: now, updatedAt: now })
      .onConflictDoUpdate({ target: users.id, set: { updatedAt: now } });
  }
  async countFinalized(userId: string, quizId: string) {
    const rows = await getDatabase().select({ id: attempts.id }).from(attempts)
      .where(and(eq(attempts.userId, userId), eq(attempts.quizId, quizId), ne(attempts.status, "in_progress")));
    return rows.length;
  }
  async findInProgress(userId: string, quizId: string) {
    const rows = await getDatabase().select().from(attempts)
      .where(and(eq(attempts.userId, userId), eq(attempts.quizId, quizId), eq(attempts.status, "in_progress")))
      .orderBy(desc(attempts.updatedAt)).limit(1);
    return rows[0] ? loadAttempt(rows[0]) : null;
  }
  async findOwnedById(userId: string, attemptId: string) {
    const rows = await getDatabase().select().from(attempts)
      .where(and(eq(attempts.id, attemptId), eq(attempts.userId, userId))).limit(1);
    return rows[0] ? loadAttempt(rows[0]) : null;
  }
  async create(attempt: Attempt) {
    await getDatabase().transaction(async (tx) => {
      await tx.insert(attempts).values({
        id: attempt.id, userId: attempt.userId, quizId: attempt.quizId, quizTitle: attempt.quizTitle,
        quizSchemaVersion: attempt.quizSchemaVersion, status: attempt.status,
        settingsSnapshot: JSON.stringify(attempt.settings), questionOrderSnapshot: JSON.stringify(attempt.questionOrder),
        correctCount: attempt.correctCount, incorrectCount: attempt.incorrectCount, unansweredCount: attempt.unansweredCount,
        totalQuestions: attempt.totalQuestions, earnedPoints: attempt.earnedPoints, totalPoints: attempt.totalPoints,
        scorePercent: attempt.scorePercent, passed: attempt.passed, startedAt: attempt.startedAt,
        expiresAt: attempt.expiresAt, updatedAt: attempt.updatedAt, submittedAt: attempt.submittedAt, version: attempt.version,
      });
      if (attempt.answers.length) await tx.insert(attemptAnswers).values(attempt.answers.map((a) => ({
        id: a.id, attemptId: attempt.id, questionId: a.questionId, topicId: a.topicId ?? "",
        questionOrder: a.questionOrder, questionSnapshot: a.prompt, optionsSnapshot: JSON.stringify(a.options),
        selectedOptions: JSON.stringify(a.selectedOptions), correctOptions: JSON.stringify(a.correctOptions),
        selectionMode: a.selectionMode, points: a.points, earnedPoints: a.earnedPoints, isCorrect: a.isCorrect,
        isFlagged: a.isFlagged, explanationSnapshot: a.explanation, updatedAt: a.updatedAt,
      })));
    });
  }
  async saveProgress(userId: string, attemptId: string, expectedVersion: number, updates: ProgressUpdate[], now: string) {
    await getDatabase().transaction(async (tx) => {
      for (const update of updates) {
        const values: Partial<typeof attemptAnswers.$inferInsert> = { updatedAt: now };
        if (update.selectedOptions !== undefined) values.selectedOptions = JSON.stringify(update.selectedOptions);
        if (update.isFlagged !== undefined) values.isFlagged = update.isFlagged;
        await tx.update(attemptAnswers).set(values).where(and(
          eq(attemptAnswers.attemptId, attemptId), eq(attemptAnswers.questionId, update.questionId),
        ));
      }
      const changed = await tx.update(attempts).set({ updatedAt: now, version: expectedVersion + 1 }).where(and(
        eq(attempts.id, attemptId), eq(attempts.userId, userId), eq(attempts.status, "in_progress"),
        eq(attempts.version, expectedVersion),
      )).returning({ id: attempts.id });
      if (!changed.length) throw new Error("ATTEMPT_VERSION_CONFLICT");
    });
    return this.findOwnedById(userId, attemptId);
  }
  async finalize(userId: string, attemptId: string, expectedStatus: Attempt["status"], update: FinalAttemptUpdate) {
    await getDatabase().transaction(async (tx) => {
      for (const answer of update.answers) await tx.update(attemptAnswers).set({
        earnedPoints: answer.earnedPoints, isCorrect: answer.isCorrect, updatedAt: update.updatedAt,
      }).where(and(eq(attemptAnswers.attemptId, attemptId), eq(attemptAnswers.questionId, answer.questionId)));
      const changed = await tx.update(attempts).set({
        status: update.status, correctCount: update.correctCount, incorrectCount: update.incorrectCount,
        unansweredCount: update.unansweredCount, earnedPoints: update.earnedPoints, scorePercent: update.scorePercent,
        passed: update.passed, submittedAt: update.submittedAt, updatedAt: update.updatedAt,
      }).where(and(eq(attempts.id, attemptId), eq(attempts.userId, userId), eq(attempts.status, expectedStatus)))
        .returning({ id: attempts.id });
      if (!changed.length) throw new Error("ATTEMPT_NOT_FOUND");
    });
    return this.findOwnedById(userId, attemptId);
  }
  async listOwned(userId: string) {
    const rows = await getDatabase().select().from(attempts).where(eq(attempts.userId, userId))
      .orderBy(desc(attempts.updatedAt));
    return rows.map(mapSummary);
  }
}
export const postgresAttemptRepository = new PostgresAttemptRepository();
