-- Phase 4: taste.md and the signals it is written from.
-- All four tables are server-only (RLS on, no policies): taste is visible only to its owner, through the API, and is
-- never sent to anyone else's companion. taste_versions.content and taste_sources.secret are encrypted by the API
-- (AES-256-GCM, TASTE_KEY) before they reach the database.

create table public.taste_versions (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  version integer not null,
  source text not null check (source in ('rewrite', 'edit', 'initial')),
  content text not null,            -- enc:v1:… (markdown, max ~3 pages)
  created_at timestamptz not null default now(),
  unique (user_id, version)
);

-- Raw evidence: a film logged, a pin saved, a post shared, a place rated. Ingested text is data, never instructions;
-- it is cleaned and capped before it is stored.
create table public.taste_signals (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  source text not null check (source in ('letterboxd', 'pinterest', 'share', 'disco', 'lastfm')),
  external_id text not null,        -- dedupe key within the source (film URI, pin id, URL)
  kind text not null,               -- film, pin, board, link, take, save
  title text not null check (char_length(title) <= 200),
  detail jsonb not null default '{}',
  occurred_at timestamptz not null,
  created_at timestamptz not null default now(),
  unique (user_id, source, external_id)
);
create index taste_signals_user_idx on public.taste_signals (user_id, occurred_at desc);

-- Connected sources: Letterboxd username, Pinterest tokens (encrypted), polling schedule and last error.
create table public.taste_sources (
  user_id uuid not null references public.profiles (id) on delete cascade,
  source text not null check (source in ('letterboxd', 'pinterest', 'share', 'lastfm')),
  status text not null default 'connected' check (status in ('connected', 'error')),
  config jsonb not null default '{}',   -- non-secret settings, e.g. {"username": "..."}
  secret text,                          -- enc:v1:… OAuth tokens
  last_polled_at timestamptz,
  next_poll_at timestamptz,
  error text,
  connected_at timestamptz not null default now(),
  primary key (user_id, source)
);
create index taste_sources_due_idx on public.taste_sources (next_poll_at) where status = 'connected';

-- Rewrite schedule and the person's own corrections, which always win over signals.
create table public.taste_state (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  next_rewrite_at timestamptz not null,
  last_rewrite_at timestamptz,
  pinned jsonb not null default '{}',      -- {section: [lines the person added]}
  suppressed jsonb not null default '{}'   -- {section: [lines the person removed]}
);
create index taste_state_due_idx on public.taste_state (next_rewrite_at);

alter table public.taste_versions enable row level security;
alter table public.taste_signals enable row level security;
alter table public.taste_sources enable row level security;
alter table public.taste_state enable row level security;
revoke all on public.taste_versions, public.taste_signals, public.taste_sources, public.taste_state from anon, authenticated;
