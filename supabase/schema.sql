-- Run this in your Supabase SQL Editor if user_essays and user_mistakes tables are not created yet:

create table if not exists public.user_essays (
  id uuid primary key default gen_random_uuid(),
  user_id text not null default 'default_candidate',
  exam_type text not null default 'CELPIP',
  task_title text not null,
  user_response text not null,
  word_count integer not null default 0,
  score numeric not null default 0,
  dimension_scores jsonb not null default '{}'::jsonb,
  corrections jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.user_mistakes (
  id uuid primary key default gen_random_uuid(),
  user_id text not null default 'default_candidate',
  wrong_text text not null,
  correct_text text not null,
  category text not null default 'Grammar',
  explanation text not null default '',
  next_review_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

alter table public.user_essays enable row level security;
alter table public.user_mistakes enable row level security;

create policy "Allow public read/insert on user_essays"
  on public.user_essays for all
  using (true)
  with check (true);

create policy "Allow public read/insert on user_mistakes"
  on public.user_mistakes for all
  using (true)
  with check (true);


-- Unified question bank for all exams (celpip | pte | tcf | tef) and skills
create table if not exists public.exam_questions (
  id text primary key,
  exam_type text not null check (exam_type in ('celpip','pte','tcf','tef')),
  skill text not null check (skill in ('speaking','writing','reading','listening')),
  task_code text not null,
  task_title text not null default '',
  question_number text not null default '',
  title text not null default '',
  difficulty text not null default 'Medium' check (difficulty in ('Easy','Medium','Hard')),
  is_prediction boolean not null default false,
  status text not null default 'published' check (status in ('published', 'quarantined', 'archived')),
  curation_tier text not null default 'Standard' check (curation_tier in ('Official Replica', 'Predicted', 'Standard')),
  quality_score integer not null default 100 check (quality_score >= 0 and quality_score <= 100),
  audit_notes text not null default '',
  content jsonb not null default '{}'::jsonb,
  prep_seconds integer,
  duration_seconds integer,
  min_words integer,
  max_words integer,
  created_at timestamptz not null default now()
);

create index if not exists exam_questions_lookup
  on public.exam_questions (exam_type, skill, task_code);

create index if not exists idx_exam_questions_status
  on public.exam_questions (status);

create index if not exists idx_exam_questions_curation
  on public.exam_questions (exam_type, skill, status, curation_tier);

create index if not exists idx_exam_questions_quality
  on public.exam_questions (quality_score);

alter table public.exam_questions enable row level security;

create policy "Allow public read/write on exam_questions"
  on public.exam_questions for all
  using (true)
  with check (true);

-- User study plans and onboarding preferences
create table if not exists public.user_study_plans (
  user_id text primary key,
  target_exam text not null default 'celpip',
  target_date text not null default 'unregistered',
  target_clb text not null default 'CLB 9',
  daily_minutes integer not null default 60,
  weak_skills jsonb not null default '["speaking","writing"]'::jsonb,
  onboarding_completed boolean not null default true,
  updated_at timestamptz not null default now()
);

-- User profiles and role-based permissions (admin | candidate | tutor)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  full_name text,
  role text not null default 'candidate' check (role in ('candidate', 'admin', 'tutor')),
  tier text not null default 'free' check (tier in ('free', 'pro', 'admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.user_study_plans enable row level security;
alter table public.profiles enable row level security;

create policy "Allow public read/write on user_study_plans"
  on public.user_study_plans for all
  using (true)
  with check (true);

create policy "Allow public read on profiles"
  on public.profiles for select
  using (true);

-- Automatically sync new user signup metadata (full_name) to profiles table
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, email, full_name, role)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', ''),
    'candidate'
  )
  on conflict (id) do update
  set full_name = coalesce(excluded.full_name, profiles.full_name),
      email = excluded.email,
      updated_at = now();
  return new;
end;
$$ language plpgsql security definer;

-- Trigger on auth.users table
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert or update of raw_user_meta_data on auth.users
  for each row execute procedure public.handle_new_user();

-- Candidate practice submissions for AI scoring history and analytics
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

create index if not exists idx_practice_submissions_user_id 
  on public.practice_submissions (user_id);

create index if not exists idx_practice_submissions_question_id 
  on public.practice_submissions (question_id);

create index if not exists idx_practice_submissions_exam_skill 
  on public.practice_submissions (exam, skill);

create index if not exists idx_practice_submissions_created_at 
  on public.practice_submissions (created_at desc);

alter table public.practice_submissions enable row level security;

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

create policy "Candidates can insert their own submissions"
  on public.practice_submissions
  for insert
  with check (
    auth.uid() = user_id
  );

-- CRITICAL: Grant table-level privileges to anon and authenticated roles.
-- Without this, Supabase will throw: "permission denied for table exam_questions" (Error 42501)
grant usage on schema public to anon, authenticated;
grant all on table public.exam_questions to anon, authenticated;
grant all on all tables in schema public to anon, authenticated;
grant all on all sequences in schema public to anon, authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated;


-- ==============================================================================
-- Storage Bucket: audio-responses (Speaking Test Audio Recordings)
-- ==============================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'audio-responses',
  'audio-responses',
  true,
  52428800,
  array['audio/webm', 'audio/wav', 'audio/ogg', 'audio/mpeg', 'audio/mp4']
)
on conflict (id) do update set
  public = true,
  file_size_limit = 52428800,
  allowed_mime_types = array['audio/webm', 'audio/wav', 'audio/ogg', 'audio/mpeg', 'audio/mp4'];


-- ==============================================================================
-- Candidate Custom Writing Templates (Ghost Writing & Shadowing Studio)
-- ==============================================================================
create table if not exists public.user_custom_templates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  exam text not null,
  skill text not null default 'writing',
  task_id text not null,
  title text not null default 'قالب دلخواه من',
  template_text text not null,
  level text not null default 'custom',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_user_custom_templates_user_task
  on public.user_custom_templates (user_id, exam, task_id);

alter table public.user_custom_templates enable row level security;

create policy "Users can view and manage their own templates"
  on public.user_custom_templates
  for all
  using (
    auth.uid() = user_id
    or exists (
      select 1 from public.profiles
      where profiles.id = auth.uid() and profiles.role = 'admin'
    )
  )
  with check (
    auth.uid() = user_id
    or exists (
      select 1 from public.profiles
      where profiles.id = auth.uid() and profiles.role = 'admin'
    )
  );

grant all on table public.user_custom_templates to anon, authenticated;

-- AI Token Quotas, Rate Limiting, and Usage Tracking
create table if not exists public.user_usage_quotas (
  id uuid primary key default gen_random_uuid(),
  user_id text not null,
  current_date date not null default current_date,
  tier text not null default 'free' check (tier in ('free', 'pro', 'admin')),
  ai_evaluations_count integer not null default 0,
  tokens_used integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint user_usage_quotas_user_date_key unique (user_id, current_date)
);

create index if not exists idx_user_usage_quotas_lookup 
  on public.user_usage_quotas (user_id, current_date);

alter table public.user_usage_quotas enable row level security;

create policy "Allow select on user_usage_quotas"
  on public.user_usage_quotas for select
  using (true);

create policy "Allow insert/update on user_usage_quotas"
  on public.user_usage_quotas for all
  using (true)
  with check (true);

grant all on table public.user_usage_quotas to anon, authenticated;

