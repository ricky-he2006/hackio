-- Phase 3: companions, the item catalog, and owned items.
-- Same rules as the core schema: RLS on everything, read-only policies, all writes through the API.

create type public.companion_species as enum ('blob', 'bear', 'bunny', 'frog', 'duck', 'pup');

-- Each person's companion. The name is used everywhere ("Pip found a free slot Thursday").
create table public.companions (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 20),
  species public.companion_species not null,
  color text not null check (color ~ '^#[0-9A-Fa-f]{6}$'),
  accent text not null default '#FF6F59' check (accent ~ '^#[0-9A-Fa-f]{6}$'),
  accessory text,   -- an owned item id (kind = accessory), or null
  background text,  -- an owned item id (kind = background), or null
  updated_at timestamptz not null default now()
);

-- The catalog lives in the database so new items ship without an app update. `art` holds render parameters for the
-- placeholder vector art (and later an asset path for real art). Tiers: achievement-only > coin shop > paid shop.
create table public.items (
  id text primary key,
  kind text not null check (kind in ('accessory', 'background')),
  name text not null,
  tier text not null check (tier in ('starter', 'achievement', 'shop', 'paid')),
  rarity text check (rarity in ('common', 'uncommon', 'rare')),
  price integer check (price is null or price > 0),
  -- How it is earned, as shown to friends: "Unlocked: Regular (10 sessions of one habit)", "From the shop".
  how_earned text not null,
  art jsonb not null default '{}',
  sort integer not null default 0,
  starts_at timestamptz,
  ends_at timestamptz,
  check (tier <> 'shop' or price is not null)
);

create table public.user_items (
  user_id uuid not null references public.profiles (id) on delete cascade,
  item_id text not null references public.items (id) on delete cascade,
  source text not null check (source in ('starter', 'achievement', 'shop', 'reward', 'paid')),
  -- Specific to this person, e.g. "Unlocked: 10 climbing sessions". Falls back to items.how_earned.
  detail text,
  earned_at timestamptz not null default now(),
  primary key (user_id, item_id)
);

-- People who share a sent plan coordinate through their companions, so they see each other's.
create function public.shares_plan(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.plan_participants x join public.plan_participants y on y.plan_id = x.plan_id
    join public.plans p on p.id = x.plan_id
    where x.user_id = a and y.user_id = b and (p.invited_once or p.host_id in (a, b)));
$$;
revoke all on function public.shares_plan(uuid, uuid) from public, anon;
grant execute on function public.shares_plan(uuid, uuid) to authenticated;

alter table public.companions enable row level security;
alter table public.items enable row level security;
alter table public.user_items enable row level security;
revoke insert, update, delete, truncate on public.companions, public.items, public.user_items from anon, authenticated;
revoke all on public.companions, public.items, public.user_items from anon;

-- Avatar, name, items + how earned: friends (DECISIONS.md visibility table); plus people you're planning with.
create policy "companions: self, friends, plan members" on public.companions for select to authenticated using (
  user_id = (select auth.uid()) or public.is_friend((select auth.uid()), user_id) or public.shares_plan((select auth.uid()), user_id));
create policy "items: catalog is public to signed-in users" on public.items for select to authenticated using (true);
create policy "user items: self and friends" on public.user_items for select to authenticated using (
  user_id = (select auth.uid()) or public.is_friend((select auth.uid()), user_id));

-- v1 catalog. Prices follow DECISIONS.md: common 100, uncommon 250, rare 600.
insert into public.items (id, kind, name, tier, rarity, price, how_earned, art, sort) values
  ('bg-lavender', 'background', 'Lavender', 'starter', null, null, 'Starter item', '{"background":"lavender"}', 10),
  ('bg-disco', 'background', 'Disco night', 'starter', null, null, 'Starter item', '{"background":"disco"}', 20),
  ('bg-sunny', 'background', 'Sunny day', 'shop', 'common', 100, 'From the shop', '{"background":"sunny"}', 30),
  ('bg-park', 'background', 'Park', 'achievement', null, null, 'Unlocked: Wanderer (10 new places)', '{"background":"park"}', 40),
  ('bg-stage', 'background', 'Stage lights', 'shop', 'rare', 600, 'From the shop', '{"background":"stage"}', 50),
  ('acc-shades', 'accessory', 'Shades', 'shop', 'common', 100, 'From the shop', '{"accessory":"shades"}', 10),
  ('acc-cap', 'accessory', 'Cap', 'shop', 'common', 100, 'From the shop', '{"accessory":"cap"}', 20),
  ('acc-headphones', 'accessory', 'Headphones', 'shop', 'uncommon', 250, 'From the shop', '{"accessory":"headphones"}', 30),
  ('acc-beanie', 'accessory', 'Beanie', 'achievement', null, null, 'Unlocked: Regular (10 sessions of one habit)', '{"accessory":"beanie"}', 40);
