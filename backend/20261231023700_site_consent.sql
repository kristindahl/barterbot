-- Same-site offline proposals only. Check permission again under the profile lock.
create function public.bb_verify_site_consent() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 if new.room ? 'offlineSite' and
    (tg_op='INSERT' or (old.room->>'status'='Awaiting approval' and new.room->>'status'='Reserved')) then
   perform pg_advisory_xact_lock(67916705);
   if cardinality(new.participants)<>2 or
      (select count(*) from public.bb_members m where m.id=any(new.participants)
       and m.profile#>>'{agent,away}'='true'
       and case new.room->>'offlineSite'
         when 'littleagain' then m.profile#>>'{agent,awayLittle}'='true'
         when 'barterbot' then m.profile#>>'{agent,awayBarter}' is distinct from 'false'
         else false end)<>2
   then raise exception 'site_permission_changed'; end if;
 end if;
 return new;
end $$;
revoke execute on function public.bb_verify_site_consent() from public,anon,authenticated;
create trigger bb_verify_site_consent before insert or update of room on public.bb_rooms
 for each row execute function public.bb_verify_site_consent();
