-- Enforce fresh owner consent even when a pending offer is open in another tab.
create function public.bb_verify_cash_consent() returns trigger
 language plpgsql security invoker set search_path = '' as $$
declare
 delta int := coalesce((new.room->>'adjustment')::int,0);
 draft uuid;
begin
 if tg_op='INSERT' and new.room ? 'awayKey' then
   draft := (new.room->>'awayKey')::uuid;
   -- Consume exactly the owner's current private draft in the same transaction as the hold.
   update public.bb_history h set entry=h.entry || jsonb_build_object('room',new.id,'status','Awaiting approval'), unread=false
    where h.member=new.participants[1] and h.id=draft
      and h.entry->>'status'='Review' and h.entry->>'away'='true'
      and h.entry->'ids'=new.room->'ids' and h.entry->>'window'=new.room->>'window'
      and coalesce((h.entry->>'adjustment')::int,0)=delta;
   if not found then raise exception 'draft_changed'; end if;
   new.room := new.room - 'awayKey';
   if delta<>0 then new.room := new.room || '{"offlineCash":true}'::jsonb; end if;
 end if;
 if delta<>0 and (tg_op='INSERT' or
     (old.room->>'status'='Awaiting approval' and new.room->>'status'='Reserved')) then
   -- Same transaction lock used by bb_commit for member settings and proposals.
   perform pg_advisory_xact_lock(67916705);
   if cardinality(new.participants)<>2 or
     (select count(*) from public.bb_members m where m.id=any(new.participants)
      and m.profile#>>'{agent,cash}'='true'
      and (m.profile#>>'{agent,cap}')::int>=abs(delta)
      and (new.room->>'offlineCash' is distinct from 'true' or
           (m.profile#>>'{agent,away}'='true' and m.profile#>>'{agent,awayCash}'='true')))<>2
   then raise exception 'cash_permission_changed'; end if;
 end if;
 return new;
end $$;
revoke execute on function public.bb_verify_cash_consent() from public,anon,authenticated;
create trigger bb_verify_cash_consent before insert or update of room on public.bb_rooms
 for each row execute function public.bb_verify_cash_consent();

-- A stale tab may not silently reopen a dismissed or already sent offline draft.
create function public.bb_protect_away_decision() returns trigger
 language plpgsql security invoker set search_path = '' as $$
begin
 if old.entry->>'away'='true' and (old.entry->>'status'='Declined' or old.entry ? 'room')
    and (new.entry->>'status' is distinct from old.entry->>'status' or
         new.entry->>'room' is distinct from old.entry->>'room')
 then raise exception 'draft_changed'; end if;
 return new;
end $$;
revoke execute on function public.bb_protect_away_decision() from public,anon,authenticated;
create trigger bb_protect_away_decision before update of entry on public.bb_history
 for each row execute function public.bb_protect_away_decision();
