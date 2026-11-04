-- Migration: Configure Supabase Storage Bucket for Candidate Speaking Audio
-- Bucket name: audio-responses
-- Allowed MIME types: audio/webm, audio/wav, audio/ogg, audio/mpeg, audio/mp4

-- 1. Create storage bucket if not already exists
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'audio-responses',
  'audio-responses',
  true,
  52428800, -- 50 MB max per audio response
  array['audio/webm', 'audio/wav', 'audio/ogg', 'audio/mpeg', 'audio/mp4']
)
on conflict (id) do update set
  public = true,
  file_size_limit = 52428800,
  allowed_mime_types = array['audio/webm', 'audio/wav', 'audio/ogg', 'audio/mpeg', 'audio/mp4'];

-- 2. Storage RLS Policies
-- Allow candidates to upload their own recordings to recordings/[exam]/[userId]/ or user_id root folder
drop policy if exists "Candidates can upload own speaking audio" on storage.objects;
create policy "Candidates can upload own speaking audio"
  on storage.objects
  for insert
  with check (
    bucket_id = 'audio-responses'
    and (
      -- Standard structure: recordings/[exam]/[userId]/[taskId]_[timestamp].[ext]
      (
        (storage.foldername(name))[1] = 'recordings'
        and (
          auth.uid()::text = (storage.foldername(name))[3]
          or (storage.foldername(name))[3] = 'guest'
          or auth.role() in ('authenticated', 'anon')
        )
      )
      -- Legacy structure: [userId]/[exam]/[taskId]_[timestamp].[ext]
      or auth.uid()::text = (storage.foldername(name))[1]
      or (storage.foldername(name))[1] = 'guest'
      -- Or admin override
      or exists (
        select 1 from public.profiles
        where profiles.id = auth.uid() and profiles.role = 'admin'
      )
    )
  );

-- Allow public / authenticated candidates to stream and listen to audio recordings
drop policy if exists "Candidates and examiners can read audio responses" on storage.objects;
create policy "Candidates and examiners can read audio responses"
  on storage.objects
  for select
  using (
    bucket_id = 'audio-responses'
  );

-- Allow candidates to delete their own audio recordings or admins to delete any
drop policy if exists "Candidates can delete own speaking audio" on storage.objects;
create policy "Candidates can delete own speaking audio"
  on storage.objects
  for delete
  using (
    bucket_id = 'audio-responses'
    and (
      (
        (storage.foldername(name))[1] = 'recordings'
        and auth.uid()::text = (storage.foldername(name))[3]
      )
      or auth.uid()::text = (storage.foldername(name))[1]
      or exists (
        select 1 from public.profiles
        where profiles.id = auth.uid() and profiles.role = 'admin'
      )
    )
  );

