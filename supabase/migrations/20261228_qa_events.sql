-- Migration: Create shared multi-exam qa_events table
-- Supports all exams (celpip, pte_core, tcf, etc.) for QA gate reports,
-- AI evaluation anomalies, user media reports, and studio repairs.
-- Idempotent: safe to re-run without destructive side effects.

create table if not exists public.qa_events (
  id uuid primary key default gen_random_uuid(),
  exam_type text not null,
  source text not null,
  severity text not null check (severity in ('info', 'warning', 'error', 'critical')),
  task_code text,
  question_id text,
  event_code text not null,
  message text not null,
  metadata jsonb not null default '{}'::jsonb,
  status text not null default 'open' check (status in ('open', 'resolved', 'ignored')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

-- Indexes for fast multi-exam monitoring dashboards and per-question lookups
create index if not exists idx_qa_events_exam_status_created
  on public.qa_events (exam_type, status, created_at desc);

create index if not exists idx_qa_events_question_id
  on public.qa_events (question_id);

-- Enable Row Level Security
alter table public.qa_events enable row level security;

-- Admins can read all QA events
drop policy if exists "Admins can read qa_events" on public.qa_events;
create policy "Admins can read qa_events"
  on public.qa_events
  for select
  to authenticated
  using (
    (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
    or exists (
      select 1 from public.profiles
      where profiles.id = auth.uid() and profiles.role = 'admin'
    )
  );

-- Admins can update QA events (e.g. resolve / ignore)
drop policy if exists "Admins can update qa_events" on public.qa_events;
create policy "Admins can update qa_events"
  on public.qa_events
  for update
  to authenticated
  using (
    (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
    or exists (
      select 1 from public.profiles
      where profiles.id = auth.uid() and profiles.role = 'admin'
    )
  )
  with check (
    (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
    or exists (
      select 1 from public.profiles
      where profiles.id = auth.uid() and profiles.role = 'admin'
    )
  );

-- Authenticated users may insert media_report events only
drop policy if exists "Authenticated users can insert media_report qa_events" on public.qa_events;
create policy "Authenticated users can insert media_report qa_events"
  on public.qa_events
  for insert
  to authenticated
  with check (source = 'media_report');

-- Service role has full access
drop policy if exists "Service role full access on qa_events" on public.qa_events;
create policy "Service role full access on qa_events"
  on public.qa_events
  for all
  to service_role
  using (true)
  with check (true);

grant select, insert, update on table public.qa_events to authenticated;
grant all on table public.qa_events to service_role;
