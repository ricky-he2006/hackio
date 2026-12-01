-- Row Level Security: each visibility rule in docs/DECISIONS.md, checked as real users.
-- Run with: supabase test db. Works on an empty or a seeded database: fixtures use their own ids and roll back.
begin;
create extension if not exists pgtap with schema extensions;
select plan(69);

-- Four people: Ana and Ben are friends, Cal is Ben's friend but a stranger to Ana, Dee is a stranger to everyone.
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000000a', 'ana@test.local', '{"name":"Ana"}'),
  ('00000000-0000-0000-0000-00000000000b', 'ben@test.local', '{"name":"Ben"}'),
  ('00000000-0000-0000-0000-00000000000c', 'cal@test.local', '{"name":"Cal"}'),
  ('00000000-0000-0000-0000-00000000000d', 'dee@test.local', '{"name":"Dee"}');
insert into public.friendships (user_id, friend_id) values
  ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b'),
  ('00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000a'),
  ('00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000c'),
  ('00000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-00000000000b');
insert into public.places (id, name) values ('p1', 'Spot'), ('p2', 'Other');
insert into public.takes (id, user_id, place_id, quote, rating, date) values
  ('t-ana', '00000000-0000-0000-0000-00000000000a', 'p1', 'ana take', 8, '2026-11-30'),
  ('t-ben', '00000000-0000-0000-0000-00000000000b', 'p1', 'ben take', 7, '2026-11-30'),
  ('t-cal', '00000000-0000-0000-0000-00000000000c', 'p1', 'cal take', 6, '2026-11-30'),
  ('t-dee', '00000000-0000-0000-0000-00000000000d', 'p1', 'dee take', 5, '2026-11-30');
-- Cal comments on Ben's take: Ben's friend Ana can see the take but Cal is outside Ana's circle.
insert into public.take_comments (id, take_id, user_id, text) values
  ('c-cal', 't-ben', '00000000-0000-0000-0000-00000000000c', 'from cal'),
  ('c-ana', 't-ben', '00000000-0000-0000-0000-00000000000a', 'from ana');
insert into public.take_likes (take_id, user_id) values ('t-cal', '00000000-0000-0000-0000-00000000000b');
insert into public.saves (user_id, place_id) values ('00000000-0000-0000-0000-00000000000b', 'p2'), ('00000000-0000-0000-0000-00000000000d', 'p2');
insert into public.busy_blocks (id, user_id, date, start_time, end_time, title) values
  ('b-ben', '00000000-0000-0000-0000-00000000000b', '2026-12-05', '18:00', '20:00', 'Therapy');
-- Ana hosts a plan with Ben, not yet sent; Ben hosts one with Ana that went out.
insert into public.plans (id, host_id, title, state, invited_once) values
  ('plan-draft', '00000000-0000-0000-0000-00000000000a', 'Draft', 'awaiting_approval', false),
  ('plan-sent', '00000000-0000-0000-0000-00000000000b', 'Sent', 'invited', true);
insert into public.plan_participants (plan_id, user_id, rsvp) values
  ('plan-draft', '00000000-0000-0000-0000-00000000000a', 'in'), ('plan-draft', '00000000-0000-0000-0000-00000000000b', null),
  ('plan-sent', '00000000-0000-0000-0000-00000000000b', 'in'), ('plan-sent', '00000000-0000-0000-0000-00000000000a', 'pending');
insert into public.plan_private (plan_id, data) values ('plan-sent', '{"overrides":{"secret":true}}');
insert into public.chat_messages (id, user_id, role, text) values ('m-ana', '00000000-0000-0000-0000-00000000000a', 'user', 'hi'), ('m-ben', '00000000-0000-0000-0000-00000000000b', 'user', 'yo');
insert into public.server_state (key, value) values ('rls-test', '[]');
insert into public.taste_versions (user_id, version, source, content) values ('00000000-0000-0000-0000-00000000000a', 1, 'initial', 'enc:v1:x');
insert into public.taste_signals (user_id, source, external_id, kind, title, occurred_at) values ('00000000-0000-0000-0000-00000000000a', 'share', 'x', 'link', 'Jazz', now());
insert into public.taste_sources (user_id, source) values ('00000000-0000-0000-0000-00000000000a', 'letterboxd');
insert into public.taste_state (user_id, next_rewrite_at) values ('00000000-0000-0000-0000-00000000000a', now());
-- Ben's Google calendar: 16:00–17:00 New York time on Dec 5, title encrypted.
insert into public.calendar_events (user_id, source, external_id, start_at, end_at, title) values ('00000000-0000-0000-0000-00000000000b', 'google', 'g1', '2026-12-05T21:00:00Z', '2026-12-05T22:00:00Z', 'enc:v1:secret');
insert into public.habits (id, owner_id, name, target, period, shared) values
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', 'Private journaling', 3, 'week', false),
  ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-00000000000a', 'Climbing', 2, 'week', true);
insert into public.habit_members (habit_id, user_id) values ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-00000000000a'), ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-00000000000b');
insert into public.checkins (habit_id, user_id, day, kind) values ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', '2026-12-01', 'done'), ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-00000000000a', '2026-12-01', 'done');
insert into public.coin_ledger (user_id, delta, reason, ref) values ('00000000-0000-0000-0000-00000000000a', 10, 'test', 't1'), ('00000000-0000-0000-0000-00000000000b', 10, 'test', 't1');
insert into public.user_achievements (user_id, achievement_id) values ('00000000-0000-0000-0000-00000000000a', 'regular');
insert into public.calendar_connections (user_id, provider, secret) values ('00000000-0000-0000-0000-00000000000b', 'google', 'enc:v1:tok');
insert into public.media (kind, id, type, data) values ('avatar', '00000000-0000-0000-0000-00000000000a', 'image/png', '\x89');
insert into public.push_tokens (token, user_id, platform) values ('ExponentPushToken[aaaaaaaaaaaaaaaaaaaaaa]', '00000000-0000-0000-0000-00000000000a', 'ios');
insert into public.notifications_log (user_id, kind, ref, title, body) values ('00000000-0000-0000-0000-00000000000a', 'digest', 'digest:x', '1 plan to review', 'x');

-- Companions for everyone; Cal also joins Ben's sent plan, so Ana and Cal now share a plan without being friends.
insert into public.companions (user_id, name, species, color) values
  ('00000000-0000-0000-0000-00000000000a', 'Pip', 'bear', '#B79CFF'), ('00000000-0000-0000-0000-00000000000b', 'Mochi', 'bunny', '#F6A8CC'),
  ('00000000-0000-0000-0000-00000000000c', 'Zed', 'duck', '#FFD666'), ('00000000-0000-0000-0000-00000000000d', 'Rex', 'pup', '#9CC8FF');
insert into public.user_items (user_id, item_id, source) values
  ('00000000-0000-0000-0000-00000000000a', 'bg-disco', 'starter'), ('00000000-0000-0000-0000-00000000000b', 'bg-disco', 'starter'),
  ('00000000-0000-0000-0000-00000000000c', 'bg-disco', 'starter'), ('00000000-0000-0000-0000-00000000000d', 'bg-disco', 'starter');
insert into public.plan_participants (plan_id, user_id, rsvp) values ('plan-sent', '00000000-0000-0000-0000-00000000000c', 'pending');

-- The signup trigger made profiles and private contexts.
select is((select count(*)::int from public.profiles where id::text like '00000000-0000-0000-0000-00000000000_'), 4, 'signup trigger creates a profile per auth user');
select is((select count(*)::int from public.private_context where user_id::text like '00000000-0000-0000-0000-00000000000_'), 4, 'signup trigger creates a private context per auth user');

create function pg_temp.act_as(u text) returns void language sql as $$
  select set_config('role', 'authenticated', true), set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
$$;

-- ---------------------------------------------------------------- Ana
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');

select results_eq('select name from public.profiles order by name', $$values ('Ana'), ('Ben')$$, 'profiles: self and friends only');
select results_eq('select id from public.takes order by id', $$values ('t-ana'), ('t-ben')$$, 'takes: own and friends only');
select results_eq('select id from public.take_comments order by id', $$values ('c-ana')$$, 'comments: commenters outside your circle are hidden');
select is_empty('select * from public.take_likes', 'likes on a stranger''s take are hidden');
select results_eq('select place_id from public.saves', $$values ('p2')$$, 'saves: friends'' saves visible, strangers'' hidden');
select is_empty('select * from public.private_context', 'private context: not readable from the client, even your own');
select is_empty('select * from public.busy_blocks', 'busy blocks: a friend''s titles and blocks are hidden');
select results_eq($$select start_time::text, end_time::text from public.free_busy('00000000-0000-0000-0000-00000000000b', '2026-12-01', '2026-12-31')$$,
  $$values ('16:00:00', '17:00:00'), ('18:00:00', '20:00:00')$$, 'free/busy: a friend''s times are visible, including their connected calendar (in local time)');
select throws_ok('select * from public.calendar_events', '42501', null, 'calendar events (and titles) are server-only');
select throws_ok('select * from public.calendar_connections', '42501', null, 'calendar tokens are server-only');
select throws_ok('select * from public.calendar_writes', '42501', null, 'calendar write records are server-only');
select results_eq('select id from public.plans order by id', $$values ('plan-draft'), ('plan-sent')$$, 'plans: your drafts and invitations you received');
select is_empty('select * from public.plan_private', 'plan private data (overrides, negotiation log) is server-only');
select results_eq('select id from public.chat_messages', $$values ('m-ana')$$, 'chat: own messages only');
select is_empty('select * from public.server_state', 'server state is server-only');
select is_empty('select * from public.media', 'media blobs are server-only');
select throws_ok('select * from public.taste_versions', '42501', null, 'taste.md is not readable from the client, even your own');
select throws_ok('select * from public.taste_signals', '42501', null, 'taste signals are server-only');
select throws_ok('select * from public.taste_sources', '42501', null, 'connected sources (and tokens) are server-only');
select throws_ok('select * from public.taste_state', '42501', null, 'taste corrections are server-only');
select isnt_empty('select * from public.places', 'places are readable when signed in');
select results_eq('select name from public.companions order by name', $$values ('Mochi'), ('Pip'), ('Zed')$$, 'companions: self, friends, and people you share a sent plan with');
select results_eq('select user_id::text from public.user_items order by user_id', $$values ('00000000-0000-0000-0000-00000000000a'), ('00000000-0000-0000-0000-00000000000b')$$, 'items: self and friends only, not plan members');
select isnt_empty('select * from public.items', 'the catalog is readable');
select throws_ok($$update public.companions set name = 'Hacked'$$, '42501', null, 'cannot rename a companion directly');
select throws_ok($$insert into public.user_items (user_id, item_id, source) values ('00000000-0000-0000-0000-00000000000a', 'acc-beanie', 'achievement')$$, '42501', null, 'cannot grant yourself an item');

-- Writes always go through the server.
select throws_ok($$insert into public.takes (id, user_id, place_id, quote, rating, date) values ('x', '00000000-0000-0000-0000-00000000000a', 'p1', 'q', 5, 'd')$$, '42501', null, 'cannot insert takes directly');
select throws_ok($$update public.profiles set name = 'Hacked' where id = '00000000-0000-0000-0000-00000000000a'$$, '42501', null, 'cannot update own profile directly');
select throws_ok($$delete from public.friendships$$, '42501', null, 'cannot delete friendships directly');
select throws_ok($$insert into public.friendships (user_id, friend_id) values ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000d')$$, '42501', null, 'cannot befriend someone directly');

select results_eq('select name from public.habits order by name', $$values ('Climbing'), ('Private journaling')$$, 'habits: your own');
select results_eq('select count(*)::int from public.coin_ledger', $$values (1)$$, 'coins: only your own ledger');
select throws_ok($$insert into public.coin_ledger (user_id, delta, reason, ref) values ('00000000-0000-0000-0000-00000000000a', 1000, 'free money', 'x')$$, '42501', null, 'you cannot give yourself coins');
select throws_ok('select * from public.push_tokens', '42501', null, 'push tokens: server only, even your own');
select throws_ok('select * from public.notifications_log', '42501', null, 'notification log: server only');
select throws_ok($$insert into public.push_tokens (token, user_id, platform) values ('ExponentPushToken[bbbbbbbbbbbbbbbbbbbbbb]', '00000000-0000-0000-0000-00000000000b', 'ios')$$, '42501', null, 'you cannot register a device for someone else');
select results_eq('select count(*)::int from public.private_context', $$values (0)$$, 'notification settings live in private context, which no client can read');
select throws_ok($$update public.progress_bars set size = 1$$, '42501', null, 'you cannot change your progress');
select throws_ok($$insert into public.checkins (habit_id, user_id, day, kind) values ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', '2026-12-02', 'done')$$, '42501', null, 'check-ins go through the server');

-- ---------------------------------------------------------------- Ben
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b');
select results_eq('select name from public.profiles order by name', $$values ('Ana'), ('Ben'), ('Cal')$$, 'Ben sees both friends');
select results_eq('select id from public.plans order by id', $$values ('plan-sent')$$, 'an unsent draft stays hidden from invitees');
select is_empty($$select * from public.plan_participants where plan_id = 'plan-draft'$$, 'and so do its participants');
select results_eq('select id from public.busy_blocks', $$values ('b-ben')$$, 'busy blocks: the owner sees their own');
select results_eq('select id from public.take_comments order by id', $$values ('c-ana'), ('c-cal')$$, 'Ben sees comments from both his friends');
select results_eq('select name from public.habits', $$values ('Climbing')$$, 'a shared habit is visible to its members; a private one is not');
select results_eq('select habit_id::text from public.checkins', $$values ('10000000-0000-0000-0000-000000000002')$$, 'streaks (check-ins) only on shared habits');
select results_eq('select achievement_id from public.user_achievements', $$values ('regular')$$, 'friends see earned achievements');

-- ---------------------------------------------------------------- Dee (stranger)
select pg_temp.act_as('00000000-0000-0000-0000-00000000000d');
select results_eq('select name from public.profiles', $$values ('Dee')$$, 'a stranger sees only themselves');
select results_eq('select id from public.takes', $$values ('t-dee')$$, 'a stranger sees only their own takes');
select is_empty($$select * from public.free_busy('00000000-0000-0000-0000-00000000000b', '2026-12-01', '2026-12-31')$$, 'free/busy: strangers get nothing');
select is_empty('select * from public.plans', 'a stranger sees no plans');
select is_empty('select * from public.take_comments', 'a stranger sees no comments');
select is_empty('select * from public.habits', 'a stranger sees no habits');
select is_empty('select * from public.user_achievements', 'a stranger sees no achievements');
select results_eq('select name from public.companions', $$values ('Rex')$$, 'a stranger sees only their own companion');

-- A pending request makes both people visible to each other (so the request can be shown), nothing more.
reset role;
insert into public.friend_requests (id, from_id, to_id) values ('r1', '00000000-0000-0000-0000-00000000000d', '00000000-0000-0000-0000-00000000000a');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select results_eq('select name from public.profiles order by name', $$values ('Ana'), ('Ben'), ('Dee')$$, 'a pending request shows the requester''s profile');
select results_eq('select id from public.takes order by id', $$values ('t-ana'), ('t-ben')$$, 'but not their takes');
select results_eq('select id from public.friend_requests', $$values ('r1')$$, 'the recipient sees the request');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
select is_empty('select * from public.friend_requests', 'third parties do not see it');

-- ---------------------------------------------------------------- blocking
reset role;
insert into public.blocks (blocker_id, blocked_id) values ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b');
select is((select count(*)::int from public.friendships where '00000000-0000-0000-0000-00000000000a' in (user_id, friend_id)), 0, 'blocking removes the friendship both ways');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select results_eq('select id from public.takes', $$values ('t-ana')$$, 'after blocking, the blocker no longer sees the blocked person''s takes');
select is((select count(*)::int from public.blocks), 1, 'the blocker sees their block');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b');
select is_empty('select * from public.blocks', 'the blocked person cannot see the block');
select results_eq('select name from public.profiles order by name', $$values ('Ben'), ('Cal')$$, 'the blocked person no longer sees the blocker');
select is_empty($$select * from public.free_busy('00000000-0000-0000-0000-00000000000a', '2026-12-01', '2026-12-31')$$, 'nor their free/busy');

-- ---------------------------------------------------------------- anonymous
reset role;
set local role anon;
select throws_ok('select * from public.places', '42501', null, 'anonymous requests read nothing');
select throws_ok('select * from public.profiles', '42501', null, 'anonymous requests see no profiles');

select * from finish();
rollback;
