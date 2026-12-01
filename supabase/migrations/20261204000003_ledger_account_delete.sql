-- The coin ledger stays append-only (no edits, no deleting entries), except that deleting a whole account removes its
-- entries with it (the profile is already gone when the cascade reaches the ledger).
create or replace function public.coin_ledger_immutable() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' and not exists (select 1 from public.profiles p where p.id = old.user_id) then return old; end if;
  raise exception 'coin_ledger is append-only';
end; $$;
