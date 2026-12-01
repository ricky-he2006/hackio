-- Phase 7: push notifications. All server-only (RLS on, no policies).

-- Expo push tokens, one row per device.
create table public.push_tokens (
  token text primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  platform text not null check (platform in ('ios', 'android')),
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);
create index push_tokens_user_idx on public.push_tokens (user_id);

-- What was (or will be) pushed. `kind` drives the rules: friend-triggered kinds (invite, cancellation) go out right
-- away outside quiet hours; companion kinds (digest, today, habit) count toward the 2-a-day cap and back off when ignored.
create table public.notifications_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('invite', 'cancellation', 'digest', 'today', 'habit', 'friend_request')),
  ref text not null,                    -- dedupe key, e.g. plan id + revision, or "digest:2026-12-01"
  title text not null,
  body text not null,
  href text,
  deliver_after timestamptz not null default now(),
  sent_at timestamptz,
  opened_at timestamptz,
  dropped text,                         -- why it wasn't sent (cap, back-off, no device, setting off)
  created_at timestamptz not null default now(),
  unique (user_id, ref)
);
create index notifications_log_due_idx on public.notifications_log (deliver_after) where sent_at is null and dropped is null;
create index notifications_log_user_idx on public.notifications_log (user_id, created_at desc);

-- Notification preferences live with the person's private context.
alter table public.private_context add column if not exists notify jsonb not null default '{}';

alter table public.push_tokens enable row level security;
alter table public.notifications_log enable row level security;
revoke all on public.push_tokens, public.notifications_log from anon, authenticated;
