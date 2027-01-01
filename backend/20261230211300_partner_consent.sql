-- Honor revocation even in the race between a preflight and the final reservation.
create function public.bb_verify_partner_consent() returns trigger
 language plpgsql security invoker set search_path='' as $$
begin
 if new.room->>'offlinePartner'='true' and
    (tg_op='INSERT' or (old.room->>'status'='Awaiting approval' and new.room->>'status'='Reserved')) then
   perform pg_advisory_xact_lock(67916705);
   if cardinality(new.participants)<>2 or
      (select count(*) from public.bb_members m where m.id=any(new.participants)
       and m.profile#>>'{agent,away}'='true' and m.profile#>>'{agent,awayPartner}'='true')<>2
   then raise exception 'partner_permission_changed'; end if;
 end if;
 return new;
end $$;
revoke execute on function public.bb_verify_partner_consent() from public,anon,authenticated;
create trigger bb_verify_partner_consent before insert or update of room on public.bb_rooms
 for each row execute function public.bb_verify_partner_consent();
