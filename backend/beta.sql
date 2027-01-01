-- Run after market.sql and watch.sql. All reads and mutations go through market.
create table public.bb_reads (
 member uuid references public.bb_members on delete cascade,
 conversation uuid references public.bb_rooms on delete cascade,
 version int not null, primary key(member, conversation)
);
create table public.bb_recovery (
 member uuid primary key references public.bb_members on delete cascade,
 digest text not null, issued timestamptz not null default now()
);
create table public.bb_reviews (
 conversation uuid references public.bb_rooms on delete cascade,
 author uuid references public.bb_members on delete cascade,
 subject uuid references public.bb_members on delete cascade,
 stars int not null check(stars between 1 and 5), comment text not null check(length(comment)<=400),
 created timestamptz not null default now(), primary key(conversation,author,subject),
 check(author<>subject)
);
create index bb_review_subject on public.bb_reviews(subject,created desc);
create table public.bb_reports (
 id uuid primary key default gen_random_uuid(), created timestamptz not null default now(),
 reporter uuid references public.bb_members on delete set null,
 subject uuid references public.bb_members on delete set null,
 conversation uuid references public.bb_rooms on delete set null,
 listing uuid, reason text not null, details text not null check(length(details) between 1 and 1200),
 contact text, status text not null default 'Open' check(status in ('Open','Reviewing','Closed'))
);
alter table public.bb_reads enable row level security;
alter table public.bb_reviews enable row level security;
alter table public.bb_recovery enable row level security;
alter table public.bb_reports enable row level security;
revoke all on public.bb_reads,public.bb_reviews,public.bb_recovery,public.bb_reports from public,anon,authenticated;
grant select,insert,update on public.bb_reads to service_role;
grant select,insert,update,delete on public.bb_recovery to service_role;
grant insert,select on public.bb_reviews to service_role;
grant insert on public.bb_reports to service_role;
create or replace function public.bb_mark_read(who uuid, which uuid, seen int)
returns void language sql set search_path='' as $$
 insert into public.bb_reads as r values(who,which,seen)
 on conflict(member,conversation) do update set version=greatest(excluded.version,r.version);
$$;
create or replace function public.bb_expire() returns void language sql set search_path='' as $$
 update public.bb_rooms set room=room||jsonb_build_object('status','Expired','event','expired','lastActor',-1,'version',(room->>'version')::int+1),
 updated=now() where room->>'status'='Awaiting approval'
 and (room->>'time')::bigint <= extract(epoch from now()-interval '48 hours')*1000;
$$;
create function public.bb_guard_deadline() returns trigger language plpgsql set search_path='' as $$
begin
 if old.room->>'status'='Awaiting approval' and new.room->>'status' not in ('Expired','Cancelled')
    and (old.room->>'time')::bigint <= extract(epoch from clock_timestamp()-interval '48 hours')*1000
 then raise exception 'Offer expired'; end if;
 return new;
end $$;
create trigger bb_deadline before update of room on public.bb_rooms for each row execute function public.bb_guard_deadline();

-- Remove identifying material on Auth deletion. Keep other owners' item history.
create function public.bb_forget() returns trigger language plpgsql security definer set search_path='' as $$
declare
 rec record; s integer; item integer; v jsonb;
begin
 perform pg_advisory_xact_lock(67916705);
 for rec in select * from public.bb_rooms where old.id=any(participants) for update loop
  s:=array_position(rec.participants,old.id)-1;
  v:=jsonb_set(rec.room,array['names',s::text],'"Deleted member"');
  v:=v || jsonb_build_object('version',(v->>'version')::int+1,
      'messages',coalesce((select jsonb_agg(m order by ord) from jsonb_array_elements(v->'messages') with ordinality as x(m,ord) where (m->>'seat')::int<>s),'[]'::jsonb),
      'closed',true,'event','closed','lastActor',-1);
  if v->>'status' in ('Awaiting approval','Reserved','On hold','Conversation') then
    v:=v||'{"status":"Cancelled"}'::jsonb;
  end if;
  item:=case when jsonb_array_length(v->'items')=1 then s-1 else s end;
  if item>=0 then
    v:=jsonb_set(v,array['items',item::text],'{"title":"Removed listing","photo":0,"value":"—","method":"","detail":""}');
  end if;
  update public.bb_rooms set participants=array_replace(participants,old.id,null::uuid),room=v,updated=now() where id=rec.id;
 end loop;
 return old;
end $$;
create trigger bb_forget_member before delete on public.bb_members for each row execute function public.bb_forget();
revoke execute on function public.bb_forget(), public.bb_guard_deadline(), public.bb_expire(), public.bb_mark_read from public,anon,authenticated;
grant execute on function public.bb_expire(), public.bb_mark_read to service_role;
-- Run once per minute even when all tabs are closed.
create extension if not exists pg_cron;
select cron.schedule('barterbot-expire','* * * * *','select public.bb_expire()');
