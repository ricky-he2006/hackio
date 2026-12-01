-- Phase 6: habits, check-ins, coins, progress bars, rewards, achievements, and the shop.
-- The server is the source of truth for coins, items, achievements, and progress: every table here is written only by
-- the API (service role). Coins change only by appending to coin_ledger, in a transaction.

create table public.habits (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  target integer not null check (target between 1 and 14),
  period text not null check (period in ('week', 'month')),
  shared boolean not null default false,
  archived boolean not null default false,
  created_at timestamptz not null default now()
);
create index habits_owner_idx on public.habits (owner_id) where not archived;

-- Shared habits: friends doing it together. Members see the habit and its streak; nothing else of each other's.
create table public.habit_members (
  habit_id uuid not null references public.habits (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  primary key (habit_id, user_id)
);

create table public.checkins (
  id uuid primary key default gen_random_uuid(),
  habit_id uuid not null references public.habits (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  day date not null,
  kind text not null check (kind in ('done', 'skip')),
  source text not null default 'tap' check (source in ('tap', 'plan')),
  plan_id text,
  with_friends integer not null default 0,
  created_at timestamptz not null default now()
);
create index checkins_user_day_idx on public.checkins (user_id, day);
create index checkins_habit_idx on public.checkins (habit_id, day);
-- One plan checks someone in once, whatever the habit.
create unique index checkins_plan_once on public.checkins (user_id, plan_id) where plan_id is not null;

-- Append-only coin ledger. `ref` makes every award idempotent (one award per event); spends reference what was bought.
create table public.coin_ledger (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  delta integer not null check (delta <> 0),
  reason text not null,
  ref text not null,
  created_at timestamptz not null default now(),
  unique (user_id, ref)
);
create index coin_ledger_user_idx on public.coin_ledger (user_id);
-- Append-only means append-only, even for the server.
create function public.coin_ledger_immutable() returns trigger language plpgsql as $$
begin raise exception 'coin_ledger is append-only'; end; $$;
create trigger coin_ledger_no_update before update or delete on public.coin_ledger for each row execute function public.coin_ledger_immutable();

-- Weekly and monthly bars: progress counts check-ins since started_at; when full, an offer is made and a new bar starts.
create table public.progress_bars (
  user_id uuid not null references public.profiles (id) on delete cascade,
  bar text not null check (bar in ('week', 'month')),
  started_at timestamptz not null default now(),
  size integer not null check (size between 1 and 200),
  primary key (user_id, bar)
);

-- "Pick 1 of 3" offers from a full bar.
create table public.reward_offers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  bar text not null check (bar in ('week', 'month')),
  options jsonb not null,              -- [{itemId, why}]
  chosen text references public.items (id),
  created_at timestamptz not null default now(),
  claimed_at timestamptz
);
create index reward_offers_open_idx on public.reward_offers (user_id) where claimed_at is null;

-- Data-driven achievements. rule: {"type": "habit_sessions", "count": 10} and so on (see server/src/rewards/logic.ts).
create table public.achievements (
  id text primary key,
  name text not null,
  description text not null,
  rule jsonb not null,
  reward_item text references public.items (id),
  coins integer not null default 0,
  paired boolean not null default false,  -- both people earn it (Duo, Plus One)
  sort integer not null default 0
);
create table public.user_achievements (
  user_id uuid not null references public.profiles (id) on delete cascade,
  achievement_id text not null references public.achievements (id) on delete cascade,
  detail text,
  earned_at timestamptz not null default now(),
  primary key (user_id, achievement_id)
);

-- Who joined through whose invite link (Plus One).
create table public.referrals (
  inviter_id uuid not null references public.profiles (id) on delete cascade,
  invitee_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (inviter_id, invitee_id)
);

-- Plans whose completion has been processed (coins, auto check-ins, achievements), so it happens once.
create table public.plan_completions (
  plan_id text primary key references public.plans (id) on delete cascade,
  completed_at timestamptz not null default now()
);

-- ------------------------------------------------------------ catalog additions (Shop mock)
alter table public.items add column if not exists seasonal boolean not null default false;
update public.items set name = 'Red cap', art = '{"accessory":"cap","accent":"#FF6F59"}' where id = 'acc-cap';
update public.items set name = 'Studio cans', art = '{"accessory":"headphones","accent":"#FFD666"}' where id = 'acc-headphones';
update public.items set art = '{"accessory":"shades","accent":"#1D1A2F"}' where id = 'acc-shades';
update public.items set art = '{"accessory":"beanie","accent":"#FF6F59"}' where id = 'acc-beanie';
insert into public.items (id, kind, name, tier, rarity, price, how_earned, art, sort, seasonal) values
  ('acc-snow-beanie', 'accessory', 'Snow beanie', 'shop', 'uncommon', 400, 'From the shop (seasonal)', '{"accessory":"beanie","accent":"#9CC8FF"}', 5, true),
  ('acc-tour-cap', 'accessory', 'Tour cap', 'shop', 'uncommon', 250, 'From the shop', '{"accessory":"cap","accent":"#B79CFF"}', 35, false),
  ('acc-gold-cans', 'accessory', 'Gold cans', 'shop', 'rare', 600, 'From the shop', '{"accessory":"headphones","accent":"#F6A8CC"}', 38, false),
  ('acc-jacket', 'accessory', 'Matching jacket', 'achievement', null, null, 'Unlocked: Duo (5 plans with one friend)', '{"accessory":"jacket","accent":"#79D18A"}', 50, false),
  ('bg-confetti', 'background', 'Confetti', 'achievement', null, null, 'Unlocked: Crew (a plan with 4+ friends)', '{"background":"confetti"}', 60, false),
  ('acc-star-shades', 'accessory', 'Star shades', 'achievement', null, null, 'Unlocked: On a Roll (7-day streak)', '{"accessory":"shades","accent":"#FFD666"}', 55, false),
  ('bg-gold', 'background', 'Gold hour', 'achievement', null, null, 'Unlocked: Devoted (50 sessions of one habit)', '{"background":"gold"}', 70, false),
  ('acc-party-cap', 'accessory', 'Party cap', 'achievement', null, null, 'Unlocked: Plus One (a friend you invited completed a plan with you)', '{"accessory":"cap","accent":"#79D18A"}', 56, false)
on conflict (id) do nothing;

insert into public.achievements (id, name, description, rule, reward_item, coins, paired, sort) values
  ('regular', 'Regular', '10 sessions of one habit', '{"type":"habit_sessions","count":10}', 'acc-beanie', 0, false, 10),
  ('devoted', 'Devoted', '50 sessions of one habit', '{"type":"habit_sessions","count":50}', 'bg-gold', 0, false, 20),
  ('well-rounded', 'Well-Rounded', '5 different habits checked in', '{"type":"habit_kinds","count":5}', null, 100, false, 30),
  ('wanderer', 'Wanderer', '10 new places', '{"type":"new_places","count":10}', 'bg-park', 0, false, 40),
  ('duo', 'Duo', '5 plans with the same friend', '{"type":"plans_with_friend","count":5}', 'acc-jacket', 0, true, 50),
  ('crew', 'Crew', 'A plan with 4 or more friends', '{"type":"plan_size","count":5}', 'bg-confetti', 0, false, 60),
  ('plus-one', 'Plus One', 'A friend you invited joins and completes a plan with you', '{"type":"referral_plan","count":1}', 'acc-party-cap', 0, true, 70),
  ('on-a-roll', 'On a Roll', '7-day streak', '{"type":"streak","count":7}', 'acc-star-shades', 0, false, 80)
on conflict (id) do nothing;

-- ------------------------------------------------------------ row level security
alter table public.habits enable row level security;
alter table public.habit_members enable row level security;
alter table public.checkins enable row level security;
alter table public.coin_ledger enable row level security;
alter table public.progress_bars enable row level security;
alter table public.reward_offers enable row level security;
alter table public.achievements enable row level security;
alter table public.user_achievements enable row level security;
alter table public.referrals enable row level security;
alter table public.plan_completions enable row level security;
revoke insert, update, delete, truncate on public.habits, public.habit_members, public.checkins, public.coin_ledger, public.progress_bars,
  public.reward_offers, public.achievements, public.user_achievements, public.referrals, public.plan_completions from anon, authenticated;
revoke all on public.habits, public.habit_members, public.checkins, public.coin_ledger, public.progress_bars, public.reward_offers,
  public.achievements, public.user_achievements, public.referrals, public.plan_completions from anon;

create function public.is_habit_member(h uuid, u uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.habits x where x.id = h and (x.owner_id = u or (x.shared and exists (select 1 from public.habit_members m where m.habit_id = h and m.user_id = u))));
$$;
revoke all on function public.is_habit_member(uuid, uuid) from public, anon;
grant execute on function public.is_habit_member(uuid, uuid) to authenticated;

-- Habits are private by default; shared habits are visible to their participants. Streaks (from check-ins) likewise.
create policy "habits: owner and members of shared habits" on public.habits for select to authenticated using (public.is_habit_member(id, (select auth.uid())));
create policy "habit members: members" on public.habit_members for select to authenticated using (public.is_habit_member(habit_id, (select auth.uid())));
create policy "checkins: own, and shared habits' members" on public.checkins for select to authenticated
  using (user_id = (select auth.uid()) or public.is_habit_member(habit_id, (select auth.uid())));
create policy "coins: own only" on public.coin_ledger for select to authenticated using (user_id = (select auth.uid()));
create policy "progress: own only" on public.progress_bars for select to authenticated using (user_id = (select auth.uid()));
create policy "offers: own only" on public.reward_offers for select to authenticated using (user_id = (select auth.uid()));
create policy "achievements: catalog" on public.achievements for select to authenticated using (true);
create policy "earned achievements: self and friends" on public.user_achievements for select to authenticated
  using (user_id = (select auth.uid()) or public.is_friend((select auth.uid()), user_id));
-- referrals, plan_completions: server only.
