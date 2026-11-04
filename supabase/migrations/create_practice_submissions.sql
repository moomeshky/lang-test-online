-- Migration: Create practice_submissions table for candidate AI evaluation history and analytics
-- Supports all 4 supported exam types: PTE Core, CELPIP, TCF Canada, TEF Canada

create extension if not exists "pgcrypto";

create table if not exists public.practice_submissions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  exam text not null, -- 'pte_core' | 'celpip' | 'tcf_canada' | 'tef_canada'
  skill text not null check (skill in ('speaking', 'writing', 'reading', 'listening')),
  task_id text not null,
  question_id text,
  prompt_text text not null default '',
  user_response_text text not null default '',
  audio_url text,
  overall_score numeric not null default 0,
  benchmark_level text not null default '',
  sub_scores jsonb not null default '[]'::jsonb,
  feedback_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- Performance indices for candidate history queries and exam filtering
create index if not exists idx_practice_submissions_user_id 
  on public.practice_submissions (user_id);

create index if not exists idx_practice_submissions_question_id 
  on public.practice_submissions (question_id);

create index if not exists idx_practice_submissions_exam_skill 
  on public.practice_submissions (exam, skill);

create index if not exists idx_practice_submissions_created_at 
  on public.practice_submissions (created_at desc);

-- Enable Row Level Security (RLS)
alter table public.practice_submissions enable row level security;

-- Drop existing policies if rerun to ensure idempotent migrations
drop policy if exists "Candidates can view their own submissions or admins view all" on public.practice_submissions;
drop policy if exists "Candidates can insert their own submissions" on public.practice_submissions;

-- Policy 1: Candidates can SELECT only their own submissions; Admins can view all candidate submissions
create policy "Candidates can view their own submissions or admins view all"
  on public.practice_submissions
  for select
  using (
    auth.uid() = user_id
    or exists (
      select 1 from public.profiles
      where profiles.id = auth.uid() and profiles.role = 'admin'
    )
  );

-- Policy 2: Candidates can INSERT only their own submissions
create policy "Candidates can insert their own submissions"
  on public.practice_submissions
  for insert
  with check (
    auth.uid() = user_id
  );

-- Privileges: Grant table-level access to authenticated and service_role
grant usage on schema public to authenticated;
grant select, insert on table public.practice_submissions to authenticated;
grant all on table public.practice_submissions to service_role;

