-- Meter project OIDC requests in billionths of a dollar. Holds include in-flight and unknown calls.
create table public.bb_spend (
 ticket uuid primary key, booked timestamptz not null default now(),
 background boolean not null, nano bigint not null check(nano>=0), settled boolean not null default false
);
create index bb_spend_month on public.bb_spend(booked);
create index bb_jobs_started on public.bb_jobs(started);
alter table public.bb_spend enable row level security;
revoke all on public.bb_spend from public,anon,authenticated;
grant select,insert,update on public.bb_spend to service_role;

create function public.bb_room_in_budget(away boolean) returns boolean
language sql stable set search_path='' as $$
 with limits as (
 select date_trunc('month',now() at time zone 'UTC') at time zone 'UTC' as first_day,
 case when away then 3000000 else 1000000 end as hold
 )
 select coalesce(sum(s.nano),0)+l.hold<=1000000000 and
 (not away or coalesce(sum(s.nano) filter(where s.background),0)+l.hold<=800000000)
 and clock_timestamp() < ((l.first_day at time zone 'UTC'+interval '1 month') at time zone 'UTC')
   - (case when away then interval '5 minutes' else interval '1 minute' end)
 from limits l left join public.bb_spend s on s.booked>=l.first_day group by l.hold,l.first_day
$$;
create function public.bb_book(ref uuid,away boolean) returns boolean
language plpgsql set search_path='' as $$
begin
 perform pg_advisory_xact_lock(67916706);
 if not public.bb_room_in_budget(away) then return false; end if;
 insert into public.bb_spend(ticket,background,nano) values(ref,away,case when away then 3000000 else 1000000 end);
 return true;
end $$;
create function public.bb_settle(ref uuid, cost bigint) returns boolean
language plpgsql set search_path='' as $$
begin
 perform pg_advisory_xact_lock(67916706);
 update public.bb_spend set nano=cost,settled=true where ticket=ref and not settled and cost>=0;
 return found;
end $$;
-- Each participation consumes a daily slot. The database rechecks the count under the claim lock.
create function public.bb_roster() returns table(id uuid,handle text,profile jsonb,revision int,today bigint,week bigint,opens bigint,last_at timestamptz,attempted text[])
language sql stable set search_path='' as $$
 with stats as (
 select m.id,m.handle,m.profile,m.revision,x.* from public.bb_members m
 cross join lateral (
  select count(*) filter(where j.started>=date_trunc('day',now() at time zone 'UTC') at time zone 'UTC') as today,
  count(*) filter(where j.started>=now()-interval '7 days') as week,
  count(*) filter(where j.initiator=m.id and j.started>=now()-interval '7 days') as opens,
  max(j.started) as last_at, array_agg(j.pair) filter(where j.initiator=m.id) as attempted
  from public.bb_jobs j where m.id=j.initiator or m.id=j.peer
 ) x where m.profile#>>'{agent,away}'='true' and jsonb_array_length(m.profile->'mine')>0
 )
 select * from stats s where s.today<5
 order by s.today,s.week,s.last_at nulls first,md5(s.id::text||floor(extract(epoch from now())/900)::text) limit 100
$$;
-- The same lock protects listing edits, room creation, duplicate requests and participant quotas.
create or replace function public.bb_claim(pair_key text, owners uuid[], items uuid[], revisions int[]) returns uuid
language plpgsql set search_path='' as $$
declare job uuid:=gen_random_uuid(); i int;
begin
 perform pg_advisory_xact_lock(67916705);
 update public.bb_jobs set state='expired' where state='working' and started<now()-interval '5 minutes';
 if owners[1]=owners[2] or exists(select from public.bb_jobs where pair=pair_key or
  (state='working' and (listings && items or initiator=any(owners) or peer=any(owners)))) then return null; end if;
 for i in 1..2 loop
  if not exists(select from public.bb_members where id=owners[i] and revision=revisions[i]
    and profile#>>'{agent,away}'='true') then return null; end if;
  if (select count(*) from public.bb_jobs j where (j.initiator=owners[i] or j.peer=owners[i])
    and j.started>=date_trunc('day',now() at time zone 'UTC') at time zone 'UTC')>=5 then return null; end if;
 end loop;
 if exists(select from public.bb_rooms where participants && owners and room->>'status' in
 ('Awaiting approval','Reserved','On hold','Completed') and (room->'ids') ?| items::text[]) then return null; end if;
 if not public.bb_book(job,true) then return null; end if;
 insert into public.bb_jobs(id,pair,initiator,peer,listings,versions)
 values(job,pair_key,owners[1],owners[2],items,revisions);
 return job;
end $$;

create function public.bb_pick(options jsonb) returns jsonb language plpgsql set search_path='' as $$
declare c jsonb; job uuid; selected jsonb:='{}'; n int:=0;
begin
 perform pg_advisory_xact_lock(67916705);
 for c in select value from jsonb_array_elements(options) limit 80 loop
  job:=public.bb_claim(c->>'key',array(select jsonb_array_elements_text(c->'owners')::uuid),
   array(select jsonb_array_elements_text(c->'items')::uuid),array(select jsonb_array_elements_text(c->'revisions')::int));
  if job is not null then
    selected:=selected||jsonb_build_object(c->>'key',job);
    n:=n+1;
  end if;
  exit when n>=8 or not public.bb_room_in_budget(true);
 end loop;
 return selected;
end $$;

revoke execute on function public.bb_room_in_budget,public.bb_book,public.bb_settle,public.bb_roster,public.bb_pick,public.bb_claim from public,anon,authenticated;
grant execute on function public.bb_room_in_budget,public.bb_book,public.bb_settle,public.bb_roster,public.bb_pick,public.bb_claim to service_role;


-- Single consistent database snapshot. Identity references permit manual re-linking, never session replay.
create or replace function public.bb_snapshot() returns jsonb language sql security definer stable set search_path='' as $$
 select jsonb_build_object(
 'format',1, 'at',now(),
 'identities',(select coalesce(jsonb_agg(jsonb_build_object('member',user_id,'provider',provider,'subject',provider_id)),'[]') from auth.identities where user_id in(select id from public.bb_members)),
 'photos',(select coalesce(jsonb_agg(jsonb_build_object('path',name,'size',metadata->>'size')),'[]') from storage.objects where bucket_id='market'),
 'tables',jsonb_build_object(
 'bb_members',(select coalesce(jsonb_agg(r),'[]') from public.bb_members r),
 'bb_rooms',(select coalesce(jsonb_agg(r),'[]') from public.bb_rooms r),
 'bb_reads',(select coalesce(jsonb_agg(r),'[]') from public.bb_reads r),
 'bb_reviews',(select coalesce(jsonb_agg(r),'[]') from public.bb_reviews r),
 'bb_reports',(select coalesce(jsonb_agg(r),'[]') from public.bb_reports r),
 'bb_watch_hits',(select coalesce(jsonb_agg(r),'[]') from public.bb_watch_hits r),
 'bb_drafts',(select coalesce(jsonb_agg(r),'[]') from public.bb_drafts r),
 'bb_history',(select coalesce(jsonb_agg(r),'[]') from public.bb_history r),
 'bb_jobs',(select coalesce(jsonb_agg(r),'[]') from public.bb_jobs r),
 'bb_spend',(select coalesce(jsonb_agg(r),'[]') from public.bb_spend r),
 'bb_usage',(select coalesce(jsonb_agg(r),'[]') from public.bb_usage r)
 ))
$$;
revoke execute on function public.bb_snapshot from public,anon,authenticated;
grant execute on function public.bb_snapshot to service_role;

