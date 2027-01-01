create table public.bb_members (
 id uuid primary key references auth.users on delete cascade,
 handle text unique not null,
 profile jsonb not null,
 revision int not null default 1
);
create table public.bb_rooms (
 id uuid primary key default gen_random_uuid(),
 participants uuid[] not null,
 room jsonb not null, updated timestamptz not null default now()
);
create index bb_inbox on public.bb_rooms using gin(participants);
create table public.bb_usage (bucket text primary key, n integer not null);
alter table public.bb_members enable row level security;
alter table public.bb_rooms enable row level security;
alter table public.bb_usage enable row level security;
revoke all on public.bb_members,public.bb_rooms,public.bb_usage from public,anon,authenticated;
grant select,insert,update,delete on public.bb_members,public.bb_rooms,public.bb_usage to service_role;
create function public.bb_limit(k text, cap int) returns boolean language plpgsql set search_path='' as $$
begin
 insert into public.bb_usage as u values (k,1)
 on conflict(bucket) do update set n=u.n+1 where u.n<cap;
 return found;
end $$;
-- Serialize edits and proposals so a stale offer cannot reserve a changed listing.
create function public.bb_commit(changes jsonb, versions jsonb, actor uuid, proposed jsonb, people uuid[]) returns jsonb
 language plpgsql set search_path='' as $$
declare
 item jsonb;
 rid uuid;
begin
 perform pg_advisory_xact_lock(67916705);
 if exists (select from jsonb_each_text(versions) x left join public.bb_members m on m.id=x.key::uuid where m.revision is distinct from x.value::int)
 then raise exception 'outdated'; end if;
 if changes is not null then
   for item in select * from jsonb_array_elements(changes->'mine') loop
    if exists (select from public.bb_members m where m.id<>actor and m.profile->'mine' @> jsonb_build_array(jsonb_build_object('id',item->>'id'))) then raise exception 'duplicate'; end if;
    if exists (select from public.bb_rooms r where actor=any(r.participants) and r.room->>'status' in ('Awaiting approval','Reserved','Completed','On hold') and (r.room->'ids') ? (item->>'id'))
     and not exists (select from public.bb_members m where m.id=actor and m.profile->'mine' @> jsonb_build_array(item) and jsonb_build_array(item) @> (select jsonb_build_array(v) from jsonb_array_elements(m.profile->'mine') v where v->>'id'=item->>'id'))
    then raise exception 'held'; end if;
   end loop;
   update public.bb_members set profile=changes,revision=revision+1 where id=actor;
   return jsonb_build_object('revision',(versions->>actor::text)::int+1);
 end if;
 if proposed->>'window' is not null and exists(select from public.bb_rooms r where r.participants && people and r.room->>'status' in ('Awaiting approval','Reserved','Completed','On hold') and (r.room->'ids') ?| array(select jsonb_array_elements_text(proposed->'ids')))
 then raise exception 'held'; end if;
 insert into public.bb_rooms(participants,room) values (people,proposed) returning id into rid;
 return jsonb_build_object('id',rid);
end $$;
revoke execute on function public.bb_commit,public.bb_limit from public,anon,authenticated;
grant execute on function public.bb_commit,public.bb_limit to service_role;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('market','market',true,350000,array['image/jpeg']);
