-- Existing private conversations are also the durable queue. No new public API.
create index if not exists bb_detail_lookup on public.bb_rooms ((room->>'detailPair'));
create function public.bb_guard_detail() returns trigger language plpgsql security invoker set search_path='' as $$
declare pairkey text:=new.room->>'detailPair'; who uuid; daystart timestamptz:=date_trunc('day',now() at time zone 'UTC') at time zone 'UTC';
begin
 if pairkey is null or new.room->>'closed'='true' then return new; end if;
 if tg_op='UPDATE' then
   if old.room->>'detailState' is distinct from 'Waiting for details' or new.room->>'detailState' in ('Closed','Expired') then return new; end if;
   if new.room->>'detailState'=old.room->>'detailState' and new.room->>'followed' is not distinct from old.room->>'followed' then return new; end if;
   if (old.room->>'until')::bigint<=extract(epoch from clock_timestamp())*1000 then raise exception 'question_expired'; end if;
 else
   -- bb_commit holds the same transaction lock used for profile edits and job claims.
   perform pg_advisory_xact_lock(67916705);
   if exists(select from public.bb_jobs where pair=pairkey) or
      exists(select from public.bb_rooms where room->>'detailPair'=pairkey) or
      exists(select from public.bb_rooms where room->>'status' in ('Awaiting approval','Reserved','Completed','On hold') and (room->'ids') ?| string_to_array(pairkey,'/')) then raise exception 'detail_duplicate'; end if;
   foreach who in array new.participants loop
    if (select count(*) from public.bb_rooms where who=any(participants) and room ? 'detailPair' and (room->>'time')::bigint>=extract(epoch from daystart)*1000)>=3 then raise exception 'detail_limit'; end if;
   end loop;
   if exists(select from public.bb_rooms where room ? 'detailPair' and (room->>'time')::bigint>=extract(epoch from clock_timestamp()-interval '24 hours')*1000 and
      (room->'ids'->>0=new.room->'ids'->>0 or participants @> new.participants)) then raise exception 'detail_limit'; end if;
 end if;
 if not exists(select from public.bb_members where id=new.participants[1] and profile#>>'{agent,askDetails}'='true' and profile#>>'{agent,away}'='true' and revision=(new.room->'detailVersions'->>0)::int)
 or not exists(select from public.bb_members where id=new.participants[2] and profile#>>'{agent,receiveDetails}'='true' and profile#>>'{agent,away}'='true' and revision=(new.room->'detailVersions'->>1)::int)
 then raise exception 'detail_permission'; end if;
 return new;
end $$;
create trigger bb_detail_guard before insert or update of room on public.bb_rooms for each row execute function public.bb_guard_detail();

create function public.bb_end_question() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if new.state is distinct from old.state and new.state<>'working' then
   update public.bb_rooms set room=room||jsonb_build_object('detailState',case when new.state='done' then 'Reviewed' else 'Closed' end,'version',(room->>'version')::int+1)
     where room->>'detailPair'=new.pair and room->>'detailState'='Ready to resume';
 end if;
 return new;
end $$;
create trigger bb_end_question after update of state on public.bb_jobs for each row execute function public.bb_end_question();

create function public.bb_stop_questions() returns trigger language plpgsql security invoker set search_path='' as $$
declare
 q record;
 seat int;
 listing text;
 relevant boolean;
begin
 if new.revision=old.revision then return new; end if;
 -- Bookmarks, browse settings and edits to unrelated items must not cancel a question.
 for q in select id,participants,room from public.bb_rooms
   where new.id=any(participants) and room->>'detailState' in ('Waiting for details','Ready to resume')
   for update loop
  seat:=array_position(q.participants,new.id)-1;
  listing:=q.room->'detailItems'->>seat;
  relevant:=(old.profile->'agent',old.profile->'area',old.profile->'radius',old.profile->'hours',old.profile->'services',old.profile->'demo')
    is distinct from (new.profile->'agent',new.profile->'area',new.profile->'radius',new.profile->'hours',new.profile->'services',new.profile->'demo')
    or (select x from jsonb_array_elements(old.profile->'mine') x where x->>'id'=listing limit 1)
       is distinct from (select x from jsonb_array_elements(new.profile->'mine') x where x->>'id'=listing limit 1);
  update public.bb_rooms set room=(case when relevant then room||'{"detailState":"Closed"}'::jsonb
    else jsonb_set(room,array['detailVersions',seat::text],to_jsonb(new.revision)) end)
    ||jsonb_build_object('version',(room->>'version')::int+1) where id=q.id;
 end loop;
 return new;
end $$;
create trigger bb_stop_questions after update of revision on public.bb_members for each row execute function public.bb_stop_questions();
revoke execute on function public.bb_guard_detail(),public.bb_end_question(),public.bb_stop_questions() from public,anon,authenticated;
