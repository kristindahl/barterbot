-- Run after beta.sql. Never derive the deadline from last-message time.
alter table public.bb_members add column joined_at timestamptz default now() not null;
update public.bb_members m set joined_at=u.created_at from auth.users u where u.id=m.id and u.created_at is not null;
alter table public.bb_rooms add column completed_at timestamptz;
alter table public.bb_reviews add column tags text[] not null default '{}' check (
 cardinality(tags)<=4 and array_position(tags,null) is null and
 tags <@ array['As described','On time','Great communication','Would trade again']::text[]
);
-- Previously published feedback stays public. No completed rooms existed at rollout.
update public.bb_rooms set completed_at=least(updated,now()-interval '336 hours')
 where room->>'status'='Completed';

create function public.bb_stamp_completion() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 if old.completed_at is null and new.room->>'status'='Completed' and old.room->>'status'='Reserved'
    and jsonb_array_length(new.room->'received')=cardinality(new.participants) then
   new.completed_at:=now();
 else
   new.completed_at:=old.completed_at;
 end if;
 return new;
end $$;
create trigger bb_completion before update on public.bb_rooms
 for each row execute function public.bb_stamp_completion();

create function public.bb_verify_review() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 if not exists (
   select from public.bb_rooms r where r.id=new.conversation
   and r.room->>'status'='Completed' and coalesce(r.room->>'window','')<>''
   and r.room->>'closed' is distinct from 'true'
   and new.author=any(r.participants) and new.subject=any(r.participants)
   and now()<r.completed_at+interval '336 hours'
   for share
 ) then raise exception 'Review unavailable' using errcode='23514'; end if;
 new.created:=now();
 return new;
end $$;
create trigger bb_review_check before insert on public.bb_reviews
 for each row execute function public.bb_verify_review();

-- One visibility gate for ratings, role breakdowns, tags, comments and match ranking.
-- An exchange counts once per member even in a three-way swap with two reviews.
create function public.bb_reputation(owners uuid[], details boolean default false) returns jsonb
language sql stable security invoker set search_path='' as $$
 with members as (
   select id,to_char(joined_at at time zone 'UTC','YYYY-MM') as joined
   from public.bb_members where id=any(owners)
 ), trades as (
   select m.id,r.id as conversation,r.completed_at,
    case when r.room->>'cash' is null then 'trader'
         when r.participants[1]=m.id then 'buyer' else 'seller' end as role
   from members m join public.bb_rooms r on m.id=any(r.participants)
   where r.participants && owners and r.room->>'status'='Completed' and r.completed_at is not null
 ), visible as (
   select t.id,t.role,v.stars,v.comment,v.tags,v.created
   from trades t join public.bb_reviews v on v.conversation=t.conversation and v.subject=t.id
   where now()>=t.completed_at+interval '336 hours' or exists (
    select from public.bb_reviews other where other.conversation=t.conversation
    and other.author=v.subject and other.subject=v.author
   )
 ), counts as (
   select id,role,count(*) as exchanges from trades group by id,role
 ), scores as (
   select id,role,count(*) as n,round(avg(stars),2) as avg from visible group by id,role
 ), breakdown as (
   select c.id,jsonb_object_agg(c.role,jsonb_build_object(
     'exchanges',c.exchanges,'count',coalesce(s.n,0),'average',s.avg)) as roles
   from counts c left join scores s using(id,role) group by c.id
 ), totals as (
   select id,count(*) as n,round(avg(stars),2) as avg from visible group by id
 )
 select coalesce(jsonb_object_agg(m.id,jsonb_build_object(
   'joined',m.joined,'count',coalesce(t.n,0),'average',t.avg,'roles',coalesce(b.roles,'{}')
 ) || case when details then jsonb_build_object('reviews',coalesce((
   select jsonb_agg(to_jsonb(x) order by x.created desc) from (
     select role,stars,comment,tags,created from visible v where v.id=m.id order by created desc limit 100
   ) x
 ),'[]')) else '{}'::jsonb end),'{}')
 from members m left join totals t using(id) left join breakdown b using(id)
$$;
revoke all on function public.bb_stamp_completion(),public.bb_verify_review(),public.bb_reputation(uuid[],boolean) from public,anon,authenticated;
grant execute on function public.bb_reputation(uuid[],boolean) to service_role;
