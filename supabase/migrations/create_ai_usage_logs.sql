-- Migration: Create ai_usage_logs for detailed audit tracking of AI evaluations
-- Tracks per-request metadata for writing and speaking evaluations

create table if not exists public.ai_usage_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  client_ip text,
  skill text not null check (skill in ('writing', 'speaking')),
  exam text,
  created_at timestamptz not null default now()
);

-- Performance indices
create index if not exists idx_ai_usage_logs_user_date
  on public.ai_usage_logs (user_id, created_at desc);

create index if not exists idx_ai_usage_logs_ip_date
  on public.ai_usage_logs (client_ip, created_at desc);

-- Enable RLS
alter table public.ai_usage_logs enable row level security;

-- Candidates can view only their own usage logs
create policy "Candidates can view own usage logs"
  on public.ai_usage_logs
  for select
  using (
    auth.uid() = user_id
    or exists (
      select 1 from public.profiles
      where profiles.id = auth.uid() and profiles.role = 'admin'
    )
  );

-- Service role & authenticated can insert logs
grant select, insert on table public.ai_usage_logs to authenticated;
grant all on table public.ai_usage_logs to service_role;

