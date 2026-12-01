-- Phase 5: calendars and holds.
-- A "hold" is a person's side of a plan: proposed to the host before anything is sent, and an incoming tentative hold
-- for each invitee. Plans already carry that state, so there is no separate holds table; this migration adds the
-- calendar side: connected calendars, busy times read from them, and the events Disco wrote.

-- Google Calendar connection (Apple Calendar stays on the device; the app only uploads busy times).
create table public.calendar_connections (
  user_id uuid not null references public.profiles (id) on delete cascade,
  provider text not null check (provider in ('google', 'apple')),
  status text not null default 'connected' check (status in ('connected', 'error')),
  secret text,               -- enc:v1:… OAuth tokens (Google)
  calendar_id text,          -- Google: 'primary'
  sync_token text,           -- Google incremental sync
  watch jsonb,               -- Google push channel {id, resourceId, expiration}
  last_synced_at timestamptz,
  error text,
  connected_at timestamptz not null default now(),
  primary key (user_id, provider)
);

-- Busy times from a connected calendar. Friends' companions only ever see the times (public.free_busy); the title is
-- encrypted and shown only to its owner (Google), or never leaves the phone at all (Apple: title is null).
create table public.calendar_events (
  user_id uuid not null references public.profiles (id) on delete cascade,
  source text not null check (source in ('google', 'apple')),
  external_id text not null,
  start_at timestamptz not null,
  end_at timestamptz not null,
  all_day boolean not null default false,
  title text,                -- enc:v1:… or null
  primary key (user_id, source, external_id),
  check (start_at < end_at)
);
create index calendar_events_user_time_idx on public.calendar_events (user_id, start_at);

-- Events Disco created on a person's Google calendar, so they can be updated or removed when the plan changes.
create table public.calendar_writes (
  user_id uuid not null references public.profiles (id) on delete cascade,
  plan_id text not null references public.plans (id) on delete cascade,
  provider text not null check (provider = 'google'),
  external_id text not null,
  state text not null check (state in ('tentative', 'confirmed')),
  start_at timestamptz not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, plan_id, provider)
);

alter table public.calendar_connections enable row level security;
alter table public.calendar_events enable row level security;
alter table public.calendar_writes enable row level security;
revoke all on public.calendar_connections, public.calendar_events, public.calendar_writes from anon, authenticated;

-- Free/busy now includes connected calendars. Still times only, still friends only (or yourself).
create or replace function public.free_busy(target uuid, from_date date, to_date date)
returns table (date date, start_time time, end_time time)
language sql stable security definer set search_path = '' as $$
  select x.date, x.start_time, x.end_time from (
    select b.date, b.start_time, b.end_time from public.busy_blocks b
    where b.user_id = target and b.date between from_date and to_date
    union all
    select (e.start_at at time zone 'America/New_York')::date, (e.start_at at time zone 'America/New_York')::time,
           least((e.end_at at time zone 'America/New_York')::time, '23:59'::time)
    from public.calendar_events e
    where e.user_id = target and not e.all_day
      and (e.start_at at time zone 'America/New_York')::date between from_date and to_date
  ) x
  where target = (select auth.uid()) or public.is_friend((select auth.uid()), target)
  order by 1, 2;
$$;
