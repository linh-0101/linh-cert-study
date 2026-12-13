CREATE TABLE IF NOT EXISTS "users" (
  "id" text PRIMARY KEY NOT NULL,
  "display_name" text NOT NULL,
  "created_at" text NOT NULL,
  "updated_at" text NOT NULL
);
CREATE TABLE IF NOT EXISTS "attempts" (
  "id" text PRIMARY KEY NOT NULL,
  "user_id" text NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "quiz_id" text NOT NULL,
  "quiz_title" text NOT NULL,
  "quiz_schema_version" integer NOT NULL,
  "status" text NOT NULL,
  "settings_snapshot" text NOT NULL,
  "question_order_snapshot" text NOT NULL,
  "correct_count" integer DEFAULT 0 NOT NULL,
  "incorrect_count" integer DEFAULT 0 NOT NULL,
  "unanswered_count" integer DEFAULT 0 NOT NULL,
  "total_questions" integer NOT NULL,
  "earned_points" real DEFAULT 0 NOT NULL,
  "total_points" real NOT NULL,
  "score_percent" integer DEFAULT 0 NOT NULL,
  "passed" boolean,
  "started_at" text NOT NULL,
  "expires_at" text,
  "updated_at" text NOT NULL,
  "submitted_at" text,
  "version" integer DEFAULT 1 NOT NULL
);
CREATE TABLE IF NOT EXISTS "attempt_answers" (
  "id" text PRIMARY KEY NOT NULL,
  "attempt_id" text NOT NULL REFERENCES "attempts"("id") ON DELETE CASCADE,
  "question_id" text NOT NULL,
  "topic_id" text DEFAULT '' NOT NULL,
  "question_order" integer NOT NULL,
  "question_snapshot" text NOT NULL,
  "options_snapshot" text NOT NULL,
  "selected_options" text DEFAULT '[]' NOT NULL,
  "correct_options" text NOT NULL,
  "selection_mode" text NOT NULL,
  "points" real NOT NULL,
  "earned_points" real DEFAULT 0 NOT NULL,
  "is_correct" boolean,
  "is_flagged" boolean DEFAULT false NOT NULL,
  "explanation_snapshot" text NOT NULL,
  "updated_at" text NOT NULL
);
CREATE INDEX IF NOT EXISTS "attempts_user_updated_idx" ON "attempts" ("user_id", "updated_at");
CREATE INDEX IF NOT EXISTS "attempts_user_quiz_status_idx" ON "attempts" ("user_id", "quiz_id", "status");
CREATE INDEX IF NOT EXISTS "attempts_quiz_submitted_idx" ON "attempts" ("quiz_id", "submitted_at");
CREATE INDEX IF NOT EXISTS "attempt_answers_attempt_order_idx" ON "attempt_answers" ("attempt_id", "question_order");
CREATE UNIQUE INDEX IF NOT EXISTS "attempt_answers_attempt_question_idx" ON "attempt_answers" ("attempt_id", "question_id");

CREATE TABLE IF NOT EXISTS "quiz_documents" (
  "source_file" text PRIMARY KEY NOT NULL,
  "markdown" text NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL
);
CREATE TABLE IF NOT EXISTS "knowledge_documents" (
  "source_file" text PRIMARY KEY NOT NULL,
  "markdown" text NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL
);
CREATE TABLE IF NOT EXISTS "quiz_assets" (
  "asset_path" text PRIMARY KEY NOT NULL,
  "content_type" text NOT NULL,
  "data" bytea NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL
);
