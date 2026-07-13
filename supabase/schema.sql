-- Run this once in the Supabase Dashboard: SQL Editor -> New query -> paste -> Run.
-- Creates the "beers" table (one row per logged beer) and a public storage
-- bucket for the photos, both scoped to the signed-in user via RLS.

create table if not exists public.beers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  image_url text not null,
  caption text not null,
  created_at timestamptz not null default now()
);

alter table public.beers enable row level security;

-- RLS policies below only restrict *which rows* are visible; the role also
-- needs the base table privileges granted or every query fails with
-- "permission denied for table beers" regardless of the policies.
grant select, insert on public.beers to authenticated;

drop policy if exists "Users can view own beers" on public.beers;
create policy "Users can view own beers"
  on public.beers for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own beers" on public.beers;
create policy "Users can insert own beers"
  on public.beers for insert
  with check (auth.uid() = user_id);

-- Public bucket: photo URLs are stored directly in beers.image_url and
-- rendered straight from there, so reads must be public. Uploads are
-- restricted to each user's own "<user_id>/..." folder.
insert into storage.buckets (id, name, public)
values ('beer-photos', 'beer-photos', true)
on conflict (id) do nothing;

drop policy if exists "Users can upload own beer photos" on storage.objects;
create policy "Users can upload own beer photos"
  on storage.objects for insert
  with check (
    bucket_id = 'beer-photos'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

drop policy if exists "Public can view beer photos" on storage.objects;
create policy "Public can view beer photos"
  on storage.objects for select
  using (bucket_id = 'beer-photos');
