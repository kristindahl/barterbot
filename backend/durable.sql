-- Apply after beta.sql. No direct client access, even with an authenticated session.
create table public.bb_drafts (
 member uuid primary key references public.bb_members on delete cascade,
 version uuid not null default gen_random_uuid(), fields jsonb not null,
 photos jsonb not null, updated timestamptz not null default now()
);
create table public.bb_history (
 member uuid references public.bb_members on delete cascade,
 id uuid not null, entry jsonb not null, unread boolean not null default false,
 updated timestamptz not null default now(), primary key(member,id)
);
create index bb_history_latest on public.bb_history(member,updated desc);
create table public.bb_jobs (
 id uuid primary key default gen_random_uuid(), pair text unique not null,
 initiator uuid not null references public.bb_members on delete cascade,
 peer uuid not null references public.bb_members on delete cascade,
 listings uuid[] not null, versions int[] not null, started timestamptz not null default now(),
 state text not null default 'working'
);
create index bb_job_initiator on public.bb_jobs(initiator);
create index bb_job_peer on public.bb_jobs(peer);
create table public.bb_workers (purpose text primary key, fingerprint text not null);
alter table public.bb_drafts enable row level security;
alter table public.bb_history enable row level security;
alter table public.bb_jobs enable row level security;
alter table public.bb_workers enable row level security;
revoke all on public.bb_drafts,public.bb_history,public.bb_jobs,public.bb_workers from public,anon,authenticated;
grant select,insert,update,delete on public.bb_drafts,public.bb_history,public.bb_jobs to service_role;
grant select on public.bb_workers to service_role;
create function public.bb_trim_history() returns trigger language plpgsql set search_path='' as $$
begin
 delete from public.bb_history where member=new.member and id in
  (select id from public.bb_history where member=new.member order by updated desc,id offset 30);
 return new;
end $$;
create trigger bb_history_limit after insert on public.bb_history for each row execute function public.bb_trim_history();
create function public.bb_claim(pair_key text, owners uuid[], items uuid[], revisions int[]) returns uuid
language plpgsql set search_path='' as $$
declare job uuid; d text:=to_char(now() at time zone 'UTC','YYYY-MM-DD'); mon text:=left(d,7); i int;
begin
 perform pg_advisory_xact_lock(67916705);
 update public.bb_jobs set state='expired' where state='working' and started<now()-interval '5 minutes';
 if owners[1]=owners[2] or exists(select from public.bb_jobs where pair=pair_key or
   (listings && items and state='working')) then return null; end if;
 for i in 1..2 loop
  if not exists(select from public.bb_members where id=owners[i] and revision=revisions[i]
    and profile#>>'{agent,away}'='true') then return null; end if;
 end loop;
 if exists(select from public.bb_rooms where participants && owners and room->>'status' in
 ('Awaiting approval','Reserved','On hold','Completed') and (room->'ids') ?| items::text[]) then return null; end if;
 -- Roll back every increment on refusal. Unused reserved turns are never refunded.
 for i in 1..3 loop
  if not public.bb_limit('away:'||d,9) or not public.bb_limit('away-month:'||mon,240)
     or not public.bb_limit('away:'||d||':'||owners[1],3) or not public.bb_limit('away:'||d||':'||owners[2],3)
     or not public.bb_limit('ai:'||d||':'||owners[1],32) or not public.bb_limit('ai:'||d||':'||owners[2],32)
     or not public.bb_limit('ai:'||d,125) or not public.bb_limit('monthly:'||mon,1000)
  then raise exception using errcode='BB001'; end if;
 end loop;
 insert into public.bb_jobs(pair,initiator,peer,listings,versions)
 values(pair_key,owners[1],owners[2],items,revisions) returning id into job;
 return job;
exception when sqlstate 'BB001' then return null;
end $$;
create function public.bb_finish(job uuid, result jsonb) returns boolean language plpgsql set search_path='' as $$
declare j public.bb_jobs; valid boolean;
begin
 perform pg_advisory_xact_lock(67916705);
 select * into j from public.bb_jobs where id=job and state='working' for update;
 if not found then return false; end if;
 valid:=result is not null and j.started>now()-interval '5 minutes' and
 (select count(*)=2 from public.bb_members m where (m.id=j.initiator and m.revision=j.versions[1] or
 m.id=j.peer and m.revision=j.versions[2]) and m.profile#>>'{agent,away}'='true') and
 not exists(select from public.bb_rooms where participants && array[j.initiator,j.peer] and
 room->>'status' in ('Awaiting approval','Reserved','On hold','Completed') and (room->'ids') ?| j.listings::text[]);
 update public.bb_jobs set state=case when valid then 'done' when result is null then 'failed' else 'stale' end where id=job;
 if valid then
   insert into public.bb_history(member,id,entry,unread) values(j.initiator,job,result,result->>'status'='Review');
 end if;
 return valid;
end $$;
revoke execute on function public.bb_claim,public.bb_finish,public.bb_trim_history from public,anon,authenticated;
grant execute on function public.bb_claim,public.bb_finish to service_role;

-- Single consistent database snapshot. Identity references permit manual re-linking, never session replay.
create function public.bb_snapshot() returns jsonb language sql security definer stable set search_path='' as $$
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
 'bb_usage',(select coalesce(jsonb_agg(r),'[]') from public.bb_usage r)
 ))
$$;
revoke execute on function public.bb_snapshot from public,anon,authenticated;
grant execute on function public.bb_snapshot to service_role;
