-- Custom essay and letter templates created by candidates for Shadowing / Blueprint practice
create table if not exists public.user_custom_templates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  exam text not null, -- 'celpip' | 'pte' | 'pte-core' | 'tcf' | 'tcf-canada' | 'tef' | 'tef-canada'
  skill text not null default 'writing',
  task_id text not null,
  title text not null default 'قالب دلخواه من',
  template_text text not null,
  level text not null default 'custom', -- 'standard' | 'advanced' | 'custom'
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

