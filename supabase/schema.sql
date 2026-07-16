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

-- Opt-out of showing up in friend search (see search_profiles() below).
-- Doesn't affect an existing friend's ability to see the profile elsewhere.
alter table public.profiles add column if not exists discoverable boolean not null default true;

-- Public URL of the user's avatar photo, stored in the "avatars" bucket at
-- "<user_id>/avatar.jpg" (see storage policies below). Null until they set one.
alter table public.profiles add column if not exists avatar_url text;

create table if not exists public.friendships (
  user_id uuid not null references auth.users (id) on delete cascade,
  friend_id uuid not null references auth.users (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  primary key (user_id, friend_id),
  check (user_id <> friend_id)
);

-- Lets a user block another. Blocking hides that person from friend search
-- in both directions (see search_profiles() below) and prevents new friend
-- requests between them (see the friendships insert policy below). An
-- existing friendship is removed client-side at the moment a block is
-- created -- see blockUser() in friends-context.tsx -- since RLS alone
-- can't do both writes atomically without yet another security-definer
-- function, and this table's own policies keep each side able to do it as
-- themself anyway.
create table if not exists public.blocks (
  blocker_id uuid not null references auth.users (id) on delete cascade,
  blocked_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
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

-- One like per user per beer; toggled client-side (insert to like, delete to
-- unlike) rather than a boolean column, so "who liked this" is just a plain
-- select.
create table if not exists public.beer_likes (
  beer_id uuid not null references public.beers (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (beer_id, user_id)
);

create table if not exists public.beer_comments (
  id uuid primary key default gen_random_uuid(),
  beer_id uuid not null references public.beers (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 500),
  created_at timestamptz not null default now()
);

create index if not exists beer_likes_beer_id_idx on public.beer_likes (beer_id);
create index if not exists beer_comments_beer_id_idx on public.beer_comments (beer_id, created_at);

alter table public.profiles enable row level security;
alter table public.friendships enable row level security;
alter table public.blocks enable row level security;
alter table public.evenings enable row level security;
alter table public.evening_participants enable row level security;
alter table public.beers enable row level security;
alter table public.beer_likes enable row level security;
alter table public.beer_comments enable row level security;

-- RLS policies below only restrict *which rows* are visible; the role also
-- needs the base table privileges granted or every query fails with
-- "permission denied for table X" regardless of the policies.
grant select, insert, update on public.profiles to authenticated;
grant select, insert, delete on public.friendships to authenticated;
grant select, insert, delete on public.blocks to authenticated;
grant select, insert, update, delete on public.evenings to authenticated;
grant select, insert, delete on public.evening_participants to authenticated;
grant select, insert, update, delete on public.beers to authenticated;
grant select, insert, delete on public.beer_likes to authenticated;
grant select, insert, delete on public.beer_comments to authenticated;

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
-- through accept_friend_request() instead, see below. Also blocks the
-- insert if either side has blocked the other, so a block can't be routed
-- around by just sending a fresh request.
drop policy if exists "Users can send friend requests" on public.friendships;
create policy "Users can send friend requests"
  on public.friendships for insert
  with check (
    auth.uid() = user_id
    and status = 'pending'
    and not exists (
      select 1 from public.blocks b
      where (b.blocker_id = auth.uid() and b.blocked_id = friend_id)
         or (b.blocker_id = friend_id and b.blocked_id = auth.uid())
    )
  );

-- Covers declining an incoming request and unfriending (each side deletes
-- their own row of the pair; a full unfriend is two deletes client-side).
drop policy if exists "Users can remove their friendships" on public.friendships;
create policy "Users can remove their friendships"
  on public.friendships for delete
  using (auth.uid() = user_id or auth.uid() = friend_id);

-- Deliberately no policy lets anyone see who has blocked *them* -- only a
-- blocker's own outgoing list is visible, so someone can't probe whether a
-- specific person blocked them by trying to select that row.
drop policy if exists "Users can view their own blocks" on public.blocks;
create policy "Users can view their own blocks"
  on public.blocks for select
  using (auth.uid() = blocker_id);

drop policy if exists "Users can block others" on public.blocks;
create policy "Users can block others"
  on public.blocks for insert
  with check (auth.uid() = blocker_id);

drop policy if exists "Users can unblock others" on public.blocks;
create policy "Users can unblock others"
  on public.blocks for delete
  using (auth.uid() = blocker_id);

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
    raise exception 'Friend request not found.';
  end if;

  insert into public.friendships (user_id, friend_id, status)
  values (auth.uid(), p_requester_id, 'accepted')
  on conflict (user_id, friend_id) do update set status = 'accepted';
end;
$$;

-- Postgres grants EXECUTE on a new function to PUBLIC by default, which
-- would let even signed-out (anon-key) callers invoke this
-- security-definer function; revoke that before granting it back only to
-- authenticated. Same pattern repeated for every security-definer function
-- below.
revoke all on function public.accept_friend_request(uuid) from public;
grant execute on function public.accept_friend_request(uuid) to authenticated;

-- Backs the friend-search box. Runs as security definer so it can see
-- across every row of "blocks" (whose own RLS only lets a user read blocks
-- *they* created) in order to hide a profile from search when either side
-- has blocked the other, on top of the plain discoverable/self checks.
-- CREATE OR REPLACE can't change an existing function's return columns, so
-- the avatar_url column added below requires dropping it first.
drop function if exists public.search_profiles(text);

create or replace function public.search_profiles(p_query text)
returns table(id uuid, username text, avatar_url text)
language sql
security definer
set search_path = public
stable
as $$
  select p.id, p.username, p.avatar_url
  from public.profiles p
  where p.username ilike '%' || p_query || '%'
    and p.id <> auth.uid()
    and p.discoverable
    and not exists (
      select 1 from public.blocks b
      where (b.blocker_id = auth.uid() and b.blocked_id = p.id)
         or (b.blocker_id = p.id and b.blocked_id = auth.uid())
    )
  order by p.username
  limit 20;
$$;

revoke all on function public.search_profiles(text) from public;
grant execute on function public.search_profiles(text) to authenticated;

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
    raise exception 'No active evening found with that code.';
  end if;

  insert into public.evening_participants (evening_id, user_id)
  values (v_evening.id, auth.uid())
  on conflict (evening_id, user_id) do nothing;

  return v_evening;
end;
$$;

revoke all on function public.join_evening(text) from public;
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

-- Likes/comments piggyback on the beers table's own select policies above
-- (own beers, friends' beers, evening-shared beers) via this exists-check --
-- whatever's visible through "beers" is visible here too, and the RLS on
-- "beers" itself already applies when this subquery runs as the caller.
drop policy if exists "Users can view likes on visible beers" on public.beer_likes;
create policy "Users can view likes on visible beers"
  on public.beer_likes for select
  using (exists (select 1 from public.beers b where b.id = beer_likes.beer_id));

drop policy if exists "Users can like visible beers" on public.beer_likes;
create policy "Users can like visible beers"
  on public.beer_likes for insert
  with check (
    auth.uid() = user_id
    and exists (select 1 from public.beers b where b.id = beer_likes.beer_id)
  );

drop policy if exists "Users can remove their own like" on public.beer_likes;
create policy "Users can remove their own like"
  on public.beer_likes for delete
  using (auth.uid() = user_id);

drop policy if exists "Users can view comments on visible beers" on public.beer_comments;
create policy "Users can view comments on visible beers"
  on public.beer_comments for select
  using (exists (select 1 from public.beers b where b.id = beer_comments.beer_id));

drop policy if exists "Users can comment on visible beers" on public.beer_comments;
create policy "Users can comment on visible beers"
  on public.beer_comments for insert
  with check (
    auth.uid() = user_id
    and exists (select 1 from public.beers b where b.id = beer_comments.beer_id)
  );

drop policy if exists "Users can delete their own comments" on public.beer_comments;
create policy "Users can delete their own comments"
  on public.beer_comments for delete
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

-- Public bucket, same folder-scoping as beer-photos above, except avatars
-- live at a fixed "<user_id>/avatar.jpg" path (see uploadAvatar() in
-- profile-context.tsx) so a new upload overwrites the old one -- that upsert
-- needs both an insert and an update policy, unlike beer-photos which is
-- insert-only.
insert into storage.buckets (id, name, public)
values ('avatars', 'avatars', true)
on conflict (id) do nothing;

drop policy if exists "Users can upload own avatar" on storage.objects;
create policy "Users can upload own avatar"
  on storage.objects for insert
  with check (
    bucket_id = 'avatars'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

drop policy if exists "Users can replace own avatar" on storage.objects;
create policy "Users can replace own avatar"
  on storage.objects for update
  using (
    bucket_id = 'avatars'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

drop policy if exists "Public can view avatars" on storage.objects;
create policy "Public can view avatars"
  on storage.objects for select
  using (bucket_id = 'avatars');

drop policy if exists "Users can delete own avatar" on storage.objects;
create policy "Users can delete own avatar"
  on storage.objects for delete
  using (
    bucket_id = 'avatars'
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
        'body', coalesce(v_host_username, 'A friend') || ' started the evening "' || new.name || '"',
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

-- Lets a signed-in user delete their own account. Runs as security definer
-- because "authenticated" has no privileges on auth.users; every other
-- table here (profiles, friendships, blocks, evenings, evening_participants,
-- beers, push_tokens) cascades off auth.users' id, so this one delete
-- clears the user's data everywhere except storage -- storage.objects has
-- no FK to auth.users, so the caller (deleteAccount() in
-- profile-context.tsx) removes the user's beer photos via the Storage API
-- first, while still authenticated as them.
create or replace function public.delete_own_account()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from auth.users where id = auth.uid();
end;
$$;

revoke all on function public.delete_own_account() from public;
grant execute on function public.delete_own_account() to authenticated;
