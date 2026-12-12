import "server-only";

import {
  getOwnedAttemptReview as getOwnedAttemptReviewUseCase,
  getOwnedAttemptWorkspace as getOwnedAttemptWorkspaceUseCase,
  getOwnedQuizAttemptStats as getOwnedQuizAttemptStatsUseCase,
  listOwnedAttempts as listOwnedAttemptsUseCase,
  saveAttemptProgress as saveAttemptProgressUseCase,
  startOrResumeAttempt as startOrResumeAttemptUseCase,
  submitAttempt as submitAttemptUseCase,
} from "./application";
import type { ProgressUpdate } from "./repository-port";
import { postgresAttemptRepository } from "./postgres-attempt-repository";
import type { Quiz } from "@/lib/quizzes/types";

const dependencies = {
  repository: postgresAttemptRepository,
  now: () => new Date(),
  random: Math.random,
  createId: () => crypto.randomUUID(),
};

export async function startOrResumeAttempt(userId: string, quiz: Quiz) {
  return await startOrResumeAttemptUseCase(userId, quiz, dependencies);
}

export async function saveAttemptProgress(
  userId: string,
  attemptId: string,
  expectedVersion: number,
  updates: ProgressUpdate[],
) {
  return await saveAttemptProgressUseCase(userId, attemptId, expectedVersion, updates, dependencies);
}

export async function submitAttempt(userId: string, attemptId: string) {
  return await submitAttemptUseCase(userId, attemptId, dependencies);
}

export async function getOwnedAttemptWorkspace(userId: string, attemptId: string) {
  return await getOwnedAttemptWorkspaceUseCase(userId, attemptId, dependencies);
}

export async function getOwnedAttemptReview(userId: string, attemptId: string) {
  return await getOwnedAttemptReviewUseCase(userId, attemptId, dependencies);
}

export async function listOwnedAttempts(userId: string) {
  return await listOwnedAttemptsUseCase(userId, dependencies);
}

export async function getOwnedQuizAttemptStats(userId: string) {
  return await getOwnedQuizAttemptStatsUseCase(userId, dependencies);
}
