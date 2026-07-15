-- Run this once in the Supabase Dashboard: SQL Editor -> New query -> paste -> Run.
-- Creates the "beers" table (one row per logged beer) and a public storage
-- bucket for the photos, both scoped to the signed-in user via RLS.

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null check (username ~ '^[A-Za-z0-9_]{3,20}$'),
  created_at timestamptz not null default now()
);

-- Case-insensitive uniqueness ("Anna" and "anna" are the same handle) instead
-- of a plain unique constraint on the column.
create unique index if not exists profiles_username_lower_idx on public.profiles (lower(username));

create table if not exists public.friendships (
  user_id uuid not null references auth.users (id) on delete cascade,
  friend_id uuid not null references auth.users (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  primary key (user_id, friend_id),
  check (user_id <> friend_id)
);

create table if not exists public.evenings (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  join_code text not null unique,
  status text not null default 'active' check (status in ('active', 'ended')),
  created_at timestamptz not null default now(),
  ended_at timestamptz
);

create table if not exists public.evening_participants (
  evening_id uuid not null references public.evenings (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (evening_id, user_id)
);

create table if not exists public.beers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  evening_id uuid references public.evenings (id) on delete set null,
  image_url text not null,
  caption text not null,
  created_at timestamptz not null default now()
);

-- If "beers" already existed from before this file added evenings, the
-- create table above was a no-op, so add the new column explicitly here.
alter table public.beers add column if not exists evening_id uuid references public.evenings (id) on delete set null;

create index if not exists beers_evening_id_idx on public.beers (evening_id);

alter table public.profiles enable row level security;
alter table public.friendships enable row level security;
alter table public.evenings enable row level security;
alter table public.evening_participants enable row level security;
alter table public.beers enable row level security;

-- RLS policies below only restrict *which rows* are visible; the role also
-- needs the base table privileges granted or every query fails with
-- "permission denied for table X" regardless of the policies.
grant select, insert, update on public.profiles to authenticated;
grant select, insert, delete on public.friendships to authenticated;
grant select, insert, update, delete on public.evenings to authenticated;
grant select, insert, delete on public.evening_participants to authenticated;
grant select, insert, update, delete on public.beers to authenticated;

-- Usernames are meant to be discoverable (that's how friend search works),
-- so unlike most tables here every signed-in user can select the whole
-- table; only the owner can create/edit their own row.
drop policy if exists "Usernames are visible to signed-in users" on public.profiles;
create policy "Usernames are visible to signed-in users"
  on public.profiles for select
  to authenticated
  using (true);

drop policy if exists "Users can create their own profile" on public.profiles;
create policy "Users can create their own profile"
  on public.profiles for insert
  with check (auth.uid() = id);

drop policy if exists "Users can update their own profile" on public.profiles;
create policy "Users can update their own profile"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- A friendship becomes two mirrored 'accepted' rows (one per direction) once
-- accepted -- see accept_friend_request() below -- so "my friends" and "my
-- incoming/outgoing requests" are always a plain select on my own user_id or
-- friend_id, no self-join or recursion needed.
drop policy if exists "Users can view their friendships" on public.friendships;
create policy "Users can view their friendships"
  on public.friendships for select
  using (auth.uid() = user_id or auth.uid() = friend_id);

-- Only lets a caller create a *pending* row naming themself as the
-- requester; accepting (which produces an 'accepted' row) always goes
-- through accept_friend_request() instead, see below.
drop policy if exists "Users can send friend requests" on public.friendships;
create policy "Users can send friend requests"
  on public.friendships for insert
  with check (auth.uid() = user_id and status = 'pending');

-- Covers declining an incoming request and unfriending (each side deletes
-- their own row of the pair; a full unfriend is two deletes client-side).
drop policy if exists "Users can remove their friendships" on public.friendships;
create policy "Users can remove their friendships"
  on public.friendships for delete
  using (auth.uid() = user_id or auth.uid() = friend_id);

-- Runs with the privileges of its owner so the recipient of a pending
-- request (who is friend_id, not user_id, on that row) can both flip it to
-- 'accepted' and insert the mirrored row, neither of which the plain insert
-- policy above allows a non-owner to do.
create or replace function public.accept_friend_request(p_requester_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.friendships
  set status = 'accepted'
  where user_id = p_requester_id and friend_id = auth.uid() and status = 'pending';

  if not found then
    raise exception 'Kaveripyyntöä ei löytynyt.';
  end if;

  insert into public.friendships (user_id, friend_id, status)
  values (auth.uid(), p_requester_id, 'accepted')
  on conflict (user_id, friend_id) do update set status = 'accepted';
end;
$$;

grant execute on function public.accept_friend_request(uuid) to authenticated;

-- Evenings are only visible to their host and joined participants. Looking
-- an evening up *by join code* (before you've joined) has to go through the
-- join_evening() function below instead of a direct select, otherwise any
-- signed-in user could list this table and read out everyone's join codes.
drop policy if exists "Signed-in users can view evenings" on public.evenings;
drop policy if exists "Participants can view their evenings" on public.evenings;
create policy "Participants can view their evenings"
  on public.evenings for select
  using (
    auth.uid() = host_id
    or exists (
      select 1 from public.evening_participants ep
      where ep.evening_id = evenings.id and ep.user_id = auth.uid()
    )
  );

drop policy if exists "Users can start evenings" on public.evenings;
create policy "Users can start evenings"
  on public.evenings for insert
  with check (auth.uid() = host_id);

drop policy if exists "Host can update own evening" on public.evenings;
create policy "Host can update own evening"
  on public.evenings for update
  using (auth.uid() = host_id)
  with check (auth.uid() = host_id);

-- Lets the host permanently remove an evening (whether still active or
-- already ended) instead of just marking it ended. Beers logged under it
-- keep existing (evening_id is set null by the FK), only the shared folder
-- itself disappears.
drop policy if exists "Host can delete own evening" on public.evenings;
create policy "Host can delete own evening"
  on public.evenings for delete
  using (auth.uid() = host_id);

-- Deliberately does NOT also check "or I'm the host of this evening" here:
-- that would subquery evenings, whose own select policy subqueries this
-- table right back, and Postgres reports that cycle as infinite recursion.
-- It's unnecessary anyway since startEvening() always inserts the host as a
-- participant row too, so auth.uid() = user_id already covers the host.
drop policy if exists "Participants can view their evening rosters" on public.evening_participants;
create policy "Participants can view their evening rosters"
  on public.evening_participants for select
  using (auth.uid() = user_id);

-- Used directly by the client only for the host adding themself when an
-- evening is created; joining an existing evening via code goes through
-- join_evening() instead (see below), since that path needs to look the
-- evening up before the caller is a participant.
drop policy if exists "Users can join evenings" on public.evening_participants;
create policy "Users can join evenings"
  on public.evening_participants for insert
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.evenings e
      where e.id = evening_participants.evening_id and e.status = 'active'
    )
  );

drop policy if exists "Users can leave evenings" on public.evening_participants;
create policy "Users can leave evenings"
  on public.evening_participants for delete
  using (auth.uid() = user_id);

-- Runs with the privileges of its owner (bypassing the restrictive evenings
-- select policy above) so a caller can look an evening up by join code and
-- join it in one atomic step, without ever being able to browse the table.
create or replace function public.join_evening(p_join_code text)
returns public.evenings
language plpgsql
security definer
set search_path = public
as $$
declare
  v_evening public.evenings;
begin
  select * into v_evening
  from public.evenings
  where join_code = upper(trim(p_join_code)) and status = 'active';

  if not found then
    raise exception 'Koodilla ei löytynyt aktiivista iltaa.';
  end if;

  insert into public.evening_participants (evening_id, user_id)
  values (v_evening.id, auth.uid())
  on conflict (evening_id, user_id) do nothing;

  return v_evening;
end;
$$;

grant execute on function public.join_evening(text) to authenticated;

-- A beer is visible to its owner, and additionally to every participant of
-- the evening it was logged under (this is what makes an evening a shared
-- folder instead of just a private tag).
drop policy if exists "Users can view own beers" on public.beers;
create policy "Users can view own beers"
  on public.beers for select
  using (
    auth.uid() = user_id
    or (
      evening_id is not null
      and exists (
        select 1 from public.evening_participants ep
        where ep.evening_id = beers.evening_id and ep.user_id = auth.uid()
      )
    )
  );

-- Friendship rows are always mirrored (both directions get an 'accepted'
-- row via accept_friend_request()), so checking the caller's own outgoing
-- row is enough to cover the relationship either way it was initiated.
-- Full history is visible immediately once friends, matching the evening
-- policy above (no "only after this date" tracking).
drop policy if exists "Friends can view each other's beers" on public.beers;
create policy "Friends can view each other's beers"
  on public.beers for select
  using (
    exists (
      select 1 from public.friendships f
      where f.status = 'accepted' and f.user_id = auth.uid() and f.friend_id = beers.user_id
    )
  );

drop policy if exists "Users can insert own beers" on public.beers;
create policy "Users can insert own beers"
  on public.beers for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own beers" on public.beers;
create policy "Users can update own beers"
  on public.beers for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own beers" on public.beers;
create policy "Users can delete own beers"
  on public.beers for delete
  using (auth.uid() = user_id);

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

drop policy if exists "Users can delete own beer photos" on storage.objects;
create policy "Users can delete own beer photos"
  on storage.objects for delete
  using (
    bucket_id = 'beer-photos'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

-- Push notifications: one Expo push token per user, plus that user's own
-- notification preferences (read by the trigger below, not by other users --
-- there's deliberately no policy letting anyone read someone else's row).
create table if not exists public.push_tokens (
  user_id uuid primary key references auth.users (id) on delete cascade,
  token text not null,
  notifications_enabled boolean not null default true,
  notify_friend_evenings boolean not null default true,
  updated_at timestamptz not null default now()
);

alter table public.push_tokens enable row level security;
grant select, insert, update on public.push_tokens to authenticated;

drop policy if exists "Users can view their own push token" on public.push_tokens;
create policy "Users can view their own push token"
  on public.push_tokens for select
  using (auth.uid() = user_id);

drop policy if exists "Users can upsert their own push token" on public.push_tokens;
create policy "Users can upsert their own push token"
  on public.push_tokens for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update their own push token" on public.push_tokens;
create policy "Users can update their own push token"
  on public.push_tokens for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Lets a trigger fire an HTTP request directly from Postgres (fire-and-forget,
-- doesn't block the insert it's attached to).
create extension if not exists pg_net;

-- Notifies every friend who has both "notifications" and "notify on friend
-- evenings" enabled when the host starts a new evening. Runs as security
-- definer so it can read push_tokens rows that aren't its own -- the table's
-- own RLS only ever lets a user read their own row.
create or replace function public.notify_friends_of_new_evening()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_host_username text;
  v_token record;
begin
  select username into v_host_username from public.profiles where id = new.host_id;

  for v_token in
    select pt.token
    from public.push_tokens pt
    join public.friendships f
      on f.user_id = pt.user_id and f.friend_id = new.host_id and f.status = 'accepted'
    where pt.notifications_enabled and pt.notify_friend_evenings
  loop
    perform net.http_post(
      url := 'https://exp.host/--/api/v2/push/send',
      headers := jsonb_build_object('Content-Type', 'application/json'),
      body := jsonb_build_object(
        'to', v_token.token,
        'title', 'Bbeer',
        'body', coalesce(v_host_username, 'Kaveri') || ' aloitti illan "' || new.name || '"',
        'data', jsonb_build_object('eveningId', new.id)
      )
    );
  end loop;

  return new;
end;
$$;

drop trigger if exists on_evening_created on public.evenings;
create trigger on_evening_created
  after insert on public.evenings
  for each row execute function public.notify_friends_of_new_evening();
