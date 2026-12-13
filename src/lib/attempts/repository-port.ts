import type { Attempt, AttemptStatus, AttemptSummary } from "./types";

export type ProgressUpdate = {
  questionId: string;
  selectedOptions?: string[];
  isFlagged?: boolean;
};

export type FinalAttemptUpdate = Pick<
  Attempt,
  | "status"
  | "correctCount"
  | "incorrectCount"
  | "unansweredCount"
  | "earnedPoints"
  | "scorePercent"
  | "passed"
  | "submittedAt"
  | "updatedAt"
> & {
  answers: Array<Pick<Attempt["answers"][number], "questionId" | "earnedPoints" | "isCorrect">>;
};

export interface AttemptRepository {
  ensureUser(userId: string, displayName: string, now: string): Promise<void>;
  countFinalized(userId: string, quizId: string): Promise<number>;
  findInProgress(userId: string, quizId: string): Promise<Attempt | null>;
  findOwnedById(userId: string, attemptId: string): Promise<Attempt | null>;
  create(attempt: Attempt): Promise<void>;
  saveProgress(
    userId: string,
    attemptId: string,
    expectedVersion: number,
    updates: ProgressUpdate[],
    now: string,
  ): Promise<Attempt | null>;
  finalize(
    userId: string,
    attemptId: string,
    expectedStatus: AttemptStatus,
    update: FinalAttemptUpdate,
  ): Promise<Attempt | null>;
  listOwned(userId: string): Promise<AttemptSummary[]>;
}
