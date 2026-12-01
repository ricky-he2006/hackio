-- A friend request sent from someone's invite link (Plus One needs to know who invited whom).
alter table public.friend_requests add column if not exists via text check (via in ('invite'));
