-- ==============================================================================
-- Migration: AI Token Quotas, Rate Limiting, and Usage Tracking
-- Table: public.user_usage_quotas
-- ==============================================================================

create table if not exists public.user_usage_quotas (
  id uuid primary key default gen_random_uuid(),
  user_id text not null, -- User UUID from auth.users or client identifier
  current_date date not null default current_date,
  tier text not null default 'free' check (tier in ('free', 'pro', 'admin')),
  ai_evaluations_count integer not null default 0,
  tokens_used integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint user_usage_quotas_user_date_key unique (user_id, current_date)
);

-- Index for instant lookups by user and date
create index if not exists idx_user_usage_quotas_lookup 
  on public.user_usage_quotas (user_id, current_date);

-- Add tier column to profiles if not already present
alter table public.profiles 
  add column if not exists tier text not null default 'free' check (tier in ('free', 'pro', 'admin'));

-- Enable Row Level Security
alter table public.user_usage_quotas enable row level security;

-- Policies: allow read & upsert from authenticated users and service role
drop policy if exists "Allow select on user_usage_quotas" on public.user_usage_quotas;
create policy "Allow select on user_usage_quotas"
  on public.user_usage_quotas for select
  using (true);

drop policy if exists "Allow insert/update on user_usage_quotas" on public.user_usage_quotas;
create policy "Allow insert/update on user_usage_quotas"
  on public.user_usage_quotas for all
  using (true)
  with check (true);

