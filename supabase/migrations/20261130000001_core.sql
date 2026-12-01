-- Disco v1 core schema.
--
-- Rules (docs/DECISIONS.md, "Visibility"):
--   * Row Level Security on every table. No policy = no access for app users.
--   * App users only ever READ through these policies. Every write goes through the API server, which uses the
--     service role (bypasses RLS) inside narrowly scoped code paths. The server is the source of truth.
--   * Private context, per-plan private overrides, raw negotiation logs, and server caches have NO select policy:
--     only the server can read them, never another user and never the client directly.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------- people

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  area text not null default '',
  color text not null default 'purple',
  -- Seeded demo people vouch for places but cannot sign in or be planned with.
  fictional boolean not null default false,
  onboarded boolean not null default false,
  avatar_version text,
  created_at timestamptz not null default now()
);

-- Symmetric: an accepted friendship is stored as two rows (a,b) and (b,a), so policies stay one-sided and simple.
create table public.friendships (
  user_id uuid not null references public.profiles (id) on delete cascade,
  friend_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, friend_id),
  check (user_id <> friend_id)
);
create index friendships_friend_idx on public.friendships (friend_id);

create table public.friend_requests (
  id text primary key,
  from_id uuid not null references public.profiles (id) on delete cascade,
  to_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (from_id, to_id),
  check (from_id <> to_id)
);

create table public.blocks (
  blocker_id uuid not null references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

create type public.report_target as enum ('take', 'photo', 'username', 'companion_name', 'comment');
create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles (id) on delete cascade,
  target_type public.report_target not null,
  target_id text not null,
  -- Who the reported content belongs to, so moderators can act without the reporter naming them.
  target_user_id uuid references public.profiles (id) on delete set null,
  reason text not null default '' check (char_length(reason) <= 500),
  status text not null default 'open' check (status in ('open', 'actioned', 'dismissed')),
  created_at timestamptz not null default now()
);

-- Only this person's agent reads these. No select policy below: not even the owner's client reads it directly;
-- the API returns the owner's own values in /api/state.
create table public.private_context (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  context jsonb not null,           -- budget, hours, days, diet, preferences, interests, energy, memories
  temporary jsonb not null default '{}',
  pending_memory jsonb,
  proactive jsonb not null default '{}',
  last_query text,
  hidden_matches jsonb not null default '{}',
  updated_at timestamptz not null default now()
);

-- Personal busy times. Titles are for the owner only; friends' companions get times via public.free_busy().
create table public.busy_blocks (
  id text primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  date date not null,
  start_time time not null,
  end_time time not null,
  title text not null default 'Busy' check (char_length(title) <= 60),
  check (start_time < end_time)
);
create index busy_blocks_user_idx on public.busy_blocks (user_id, date);

-- ---------------------------------------------------------------- places and takes

create table public.places (
  id text primary key,
  name text not null,
  category text not null default '',
  area text not null default '',
  address text not null default '',
  tags text[] not null default '{}',
  source text,
  osm_url text,
  hours text,
  price numeric,
  distance numeric,
  lat double precision,
  lon double precision,
  provenance text not null default ''
);

-- "Takes": a short opinion with a rating. Friends-only.
create table public.takes (
  id text primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  place_id text not null references public.places (id) on delete cascade,
  quote text not null check (char_length(quote) <= 2000),
  rating numeric not null check (rating between 0 and 10),
  tags text[] not null default '{}',
  date text not null,
  synthetic boolean not null default false,
  photo_version text,
  plan_id text,
  created_at timestamptz not null default now()
);
create index takes_user_idx on public.takes (user_id);
create index takes_place_idx on public.takes (place_id);

create table public.take_likes (
  take_id text not null references public.takes (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  primary key (take_id, user_id)
);

create table public.take_comments (
  id text primary key,
  take_id text not null references public.takes (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  text text not null check (char_length(text) between 1 and 300),
  at timestamptz not null default now()
);
create index take_comments_take_idx on public.take_comments (take_id);

-- "Want to try" saves. Friends see them (feed "added new spots", shared-venue matches).
create table public.saves (
  user_id uuid not null references public.profiles (id) on delete cascade,
  place_id text not null references public.places (id) on delete cascade,
  saved_at timestamptz not null default now(),
  primary key (user_id, place_id)
);

-- ---------------------------------------------------------------- plans and chat

-- What participants may see of a plan. Everything else (private overrides, the per-agent negotiation log,
-- candidate ranking, fetched facts) lives in plan_private, which only the server reads.
create table public.plans (
  id text primary key,
  host_id uuid not null references public.profiles (id) on delete cascade,
  title text not null,
  state text not null,
  revision integer not null default 0,
  invited_once boolean not null default false,
  date date,
  time time,
  place_id text references public.places (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.plan_participants (
  plan_id text not null references public.plans (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  rsvp text,
  primary key (plan_id, user_id)
);
create index plan_participants_user_idx on public.plan_participants (user_id);

create table public.plan_private (
  plan_id text primary key references public.plans (id) on delete cascade,
  data jsonb not null
);

-- Each person's own conversation with their companion: main chat (plan_id null) and per-adventure threads.
create table public.chat_threads (
  user_id uuid not null references public.profiles (id) on delete cascade,
  plan_id text not null references public.plans (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, plan_id)
);
create table public.chat_messages (
  id text primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  plan_id text references public.plans (id) on delete cascade,
  role text not null check (role in ('user', 'agent')),
  text text not null,
  extra jsonb not null default '{}',
  at timestamptz not null default now(),
  seq bigint generated always as identity
);
create index chat_messages_user_idx on public.chat_messages (user_id, plan_id, seq);

-- ---------------------------------------------------------------- server-only

-- Engine state with no per-user reader: proactive opportunities, notification log, negotiation rate limits,
-- venue-fact cache, Google place-ID cache. No policies: clients can never read these.
create table public.server_state (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

-- Avatars and review photos, served by the API (review photos through signed URLs). No policies.
create table public.media (
  kind text not null check (kind in ('avatar', 'review_photo')),
  id text not null,
  type text not null check (type in ('image/jpeg', 'image/png', 'image/webp')),
  data bytea not null,
  primary key (kind, id)
);

-- ---------------------------------------------------------------- helpers

-- security definer so policies can consult friendships without recursing through friendships' own policy.
create function public.is_friend(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.friendships f where f.user_id = a and f.friend_id = b)
     and not exists (select 1 from public.blocks k where (k.blocker_id = a and k.blocked_id = b) or (k.blocker_id = b and k.blocked_id = a));
$$;

create function public.is_plan_member(p text, u uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.plans pl
    where pl.id = p and (pl.host_id = u or (pl.invited_once and exists (
      select 1 from public.plan_participants pp where pp.plan_id = p and pp.user_id = u))));
$$;

create function public.can_see_take(t text, u uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.takes k where k.id = t and (k.user_id = u or public.is_friend(u, k.user_id)));
$$;

-- Friends' companions see free/busy only: times, never titles, and only for friends.
create function public.free_busy(target uuid, from_date date, to_date date)
returns table (date date, start_time time, end_time time)
language sql stable security definer set search_path = '' as $$
  select b.date, b.start_time, b.end_time from public.busy_blocks b
  where b.user_id = target and b.date between from_date and to_date
    and (target = (select auth.uid()) or public.is_friend((select auth.uid()), target))
  order by b.date, b.start_time;
$$;

revoke all on function public.is_friend(uuid, uuid), public.is_plan_member(text, uuid), public.can_see_take(text, uuid), public.free_busy(uuid, date, date) from public, anon;
grant execute on function public.is_friend(uuid, uuid), public.is_plan_member(text, uuid), public.can_see_take(text, uuid), public.free_busy(uuid, date, date) to authenticated;

-- New sign-ins (Apple / Google) get a profile and an empty private context.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, name, fictional)
  values (
    new.id,
    left(coalesce(nullif(trim(new.raw_user_meta_data ->> 'name'), ''), nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), 'New friend'), 60),
    coalesce((new.raw_app_meta_data ->> 'fictional')::boolean, false)
  );
  insert into public.private_context (user_id, context) values (new.id, jsonb_build_object(
    'budget', 25, 'dietary', '', 'preferences', '', 'interests', '', 'start', '18:00', 'end', '23:00',
    'energy', 'medium', 'days', jsonb_build_array('Friday', 'Saturday', 'Sunday'), 'memories', jsonb_build_array()));
  return new;
end;
$$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- Blocking ends the friendship and any pending requests, both directions.
create function public.handle_block() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.friendships where (user_id = new.blocker_id and friend_id = new.blocked_id) or (user_id = new.blocked_id and friend_id = new.blocker_id);
  delete from public.friend_requests where (from_id = new.blocker_id and to_id = new.blocked_id) or (from_id = new.blocked_id and to_id = new.blocker_id);
  return new;
end;
$$;
create trigger on_block after insert on public.blocks for each row execute function public.handle_block();

-- ---------------------------------------------------------------- row level security

alter table public.profiles enable row level security;
alter table public.friendships enable row level security;
alter table public.friend_requests enable row level security;
alter table public.blocks enable row level security;
alter table public.reports enable row level security;
alter table public.private_context enable row level security;
alter table public.busy_blocks enable row level security;
alter table public.places enable row level security;
alter table public.takes enable row level security;
alter table public.take_likes enable row level security;
alter table public.take_comments enable row level security;
alter table public.saves enable row level security;
alter table public.plans enable row level security;
alter table public.plan_participants enable row level security;
alter table public.plan_private enable row level security;
alter table public.chat_threads enable row level security;
alter table public.chat_messages enable row level security;
alter table public.server_state enable row level security;
alter table public.media enable row level security;

-- App users never write directly. (RLS without insert/update/delete policies already denies writes; revoking the
-- grants as well means a future permissive policy can't silently open a write path.)
revoke insert, update, delete, truncate on all tables in schema public from anon, authenticated;
revoke all on all tables in schema public from anon;

-- Profiles (avatar, name): yourself, your friends, and people with a pending request either way.
create policy "profiles: self, friends, pending requests" on public.profiles for select to authenticated using (
  id = (select auth.uid())
  or public.is_friend((select auth.uid()), id)
  or exists (select 1 from public.friend_requests r where (r.from_id = (select auth.uid()) and r.to_id = profiles.id) or (r.to_id = (select auth.uid()) and r.from_id = profiles.id))
);

create policy "friendships: own" on public.friendships for select to authenticated using (user_id = (select auth.uid()));
create policy "friend requests: sender or recipient" on public.friend_requests for select to authenticated
  using (from_id = (select auth.uid()) or to_id = (select auth.uid()));
-- The blocked person never learns they were blocked.
create policy "blocks: blocker only" on public.blocks for select to authenticated using (blocker_id = (select auth.uid()));
create policy "reports: reporter only" on public.reports for select to authenticated using (reporter_id = (select auth.uid()));

-- private_context: no policy. Server only.

create policy "busy blocks: owner only" on public.busy_blocks for select to authenticated using (user_id = (select auth.uid()));

create policy "places: any signed-in user" on public.places for select to authenticated using (true);

create policy "takes: author and friends" on public.takes for select to authenticated
  using (user_id = (select auth.uid()) or public.is_friend((select auth.uid()), user_id));
create policy "take likes: whoever can see the take" on public.take_likes for select to authenticated
  using (public.can_see_take(take_id, (select auth.uid())));
-- Comments are shared only within the viewer's own circle (matches Engine.reviewView).
create policy "take comments: visible take, commenter in your circle" on public.take_comments for select to authenticated
  using (public.can_see_take(take_id, (select auth.uid())) and (user_id = (select auth.uid()) or public.is_friend((select auth.uid()), user_id)));

create policy "saves: owner and friends" on public.saves for select to authenticated
  using (user_id = (select auth.uid()) or public.is_friend((select auth.uid()), user_id));

-- Plans: the host always; other participants only once invitations went out.
create policy "plans: members" on public.plans for select to authenticated using (public.is_plan_member(id, (select auth.uid())));
create policy "plan participants: members of that plan" on public.plan_participants for select to authenticated
  using (public.is_plan_member(plan_id, (select auth.uid())));
-- plan_private: no policy. Server only.

create policy "chat threads: owner only" on public.chat_threads for select to authenticated using (user_id = (select auth.uid()));
create policy "chat messages: owner only" on public.chat_messages for select to authenticated using (user_id = (select auth.uid()));

-- server_state, media: no policy. Server only.
