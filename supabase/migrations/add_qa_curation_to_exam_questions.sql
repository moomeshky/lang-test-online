-- Migration: Add Quality Assurance, Quarantine, and Curation fields to exam_questions

alter table public.exam_questions
  add column if not exists status text not null default 'published'
  check (status in ('published', 'quarantined', 'archived'));

alter table public.exam_questions
  add column if not exists curation_tier text not null default 'Standard'
  check (curation_tier in ('Official Replica', 'Predicted', 'Standard'));

alter table public.exam_questions
  add column if not exists quality_score integer not null default 100
  check (quality_score >= 0 and quality_score <= 100);

alter table public.exam_questions
  add column if not exists audit_notes text not null default '';

-- Indexes for lightning-fast catalog and quarantine queries
create index if not exists idx_exam_questions_status
  on public.exam_questions (status);

create index if not exists idx_exam_questions_curation
  on public.exam_questions (exam_type, skill, status, curation_tier);

create index if not exists idx_exam_questions_quality
  on public.exam_questions (quality_score);

