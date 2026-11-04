-- Migration: Add question_id column and index to practice_submissions table
-- Allows granular per-question attempt tracking and score history

alter table public.practice_submissions
add column if not exists question_id text;

create index if not exists idx_practice_submissions_question_id
  on public.practice_submissions (question_id);

