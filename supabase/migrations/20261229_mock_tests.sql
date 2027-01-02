-- Exam-agnostic Full Mock Test Engine tables (PTE Core, CELPIP General, TCF Canada)
-- Run in Supabase SQL Editor. Existing single-question practice tables are untouched.

CREATE TABLE IF NOT EXISTS public.mock_tests (
  id TEXT PRIMARY KEY,
  exam_type TEXT NOT NULL CHECK (exam_type IN ('pte', 'celpip', 'tcf')),
  mock_index INTEGER NOT NULL DEFAULT 1,
  title TEXT NOT NULL,
  difficulty TEXT NOT NULL DEFAULT 'medium' CHECK (difficulty IN ('easy', 'medium', 'hard', 'standard')),
  is_free BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
  duration_minutes INTEGER NOT NULL DEFAULT 100,
  total_items INTEGER NOT NULL DEFAULT 65,
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_mock_tests_exam_status
  ON public.mock_tests (exam_type, status, mock_index);

CREATE TABLE IF NOT EXISTS public.mock_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  mock_id TEXT NOT NULL,
  exam_type TEXT NOT NULL CHECK (exam_type IN ('pte', 'celpip', 'tcf')),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'in_progress' CHECK (status IN ('setup', 'in_progress', 'completed')),
  current_stage TEXT NOT NULL DEFAULT 'setup',
  current_slot_index INTEGER NOT NULL DEFAULT 0,
  timers_state JSONB NOT NULL DEFAULT '{}'::jsonb,
  answers JSONB NOT NULL DEFAULT '{}'::jsonb,
  scores JSONB,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_mock_attempts_user_mock
  ON public.mock_attempts (user_id, mock_id, updated_at DESC);

ALTER TABLE public.mock_tests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mock_attempts ENABLE ROW LEVEL SECURITY;

-- Published mocks are readable by authenticated & anonymous visitors (catalog view)
DROP POLICY IF EXISTS "Published mocks readable" ON public.mock_tests;
CREATE POLICY "Published mocks readable"
  ON public.mock_tests
  FOR SELECT
  USING (status = 'published');

-- Users can read/write only their own mock attempts
DROP POLICY IF EXISTS "Users manage own mock attempts" ON public.mock_attempts;
CREATE POLICY "Users manage own mock attempts"
  ON public.mock_attempts
  FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Explicit role grants for PostgREST / Supabase API access
GRANT ALL ON TABLE public.mock_tests TO service_role;
GRANT SELECT ON TABLE public.mock_tests TO anon, authenticated;
GRANT ALL ON TABLE public.mock_attempts TO service_role, authenticated;
