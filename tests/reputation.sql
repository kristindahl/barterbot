-- Disposable migrated PostgreSQL only. The clock simulation requires table-owner access.
begin;
do $$
declare
 a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); c uuid:=gen_random_uuid();
 outsider uuid:=gen_random_uuid(); t uuid:=gen_random_uuid(); sale uuid:=gen_random_uuid();
 s jsonb; deadline timestamptz;
begin
 assert not has_function_privilege('authenticated','public.bb_reputation(uuid[],boolean)','execute');
 assert not has_function_privilege('anon','public.bb_reputation(uuid[],boolean)','execute');
 assert has_function_privilege('service_role','public.bb_reputation(uuid[],boolean)','execute');
 insert into auth.users(id) values(a),(b),(c),(outsider);
 insert into public.bb_members(id,handle,profile) select x,x::text,'{}' from unnest(array[a,b,c,outsider]) x;
 begin
  insert into public.bb_rooms(id,participants,room) values
  (t,array[a,b,c],'{"window":"Sunday afternoon","status":"Reserved","received":[0,1],"cash":null,"adjustment":5}');
  raise exception 'unexpected three-way cash';
 exception when raise_exception then
  if sqlerrm <> 'cash_permission_changed' then raise; end if;
 end;
 insert into public.bb_rooms(id,participants,room) values
 (t,array[a,b,c],'{"window":"Sunday afternoon","status":"Reserved","received":[0,1],"cash":null,"adjustment":0}'),
 (sale,array[a,b],'{"window":"Cash at pickup","status":"Reserved","received":[0],"cash":80}');
 begin
  insert into public.bb_reviews(conversation,author,subject,stars,comment) values(t,a,b,4,'Early');
  raise exception 'early';
 exception when check_violation then null; end;
 update public.bb_rooms set room=room||'{"status":"Completed","received":[0,1,2]}'::jsonb where id=t;
 update public.bb_rooms set room=room||'{"status":"Completed","received":[0,1]}'::jsonb where id=sale;
 select completed_at into deadline from public.bb_rooms where id=t;
 assert deadline=now();
 begin
  insert into public.bb_reviews(conversation,author,subject,stars,comment) values(t,outsider,b,4,'Outsider');
  raise exception 'outsider';
 exception when check_violation then null; end;
 begin
  insert into public.bb_reviews(conversation,author,subject,stars,comment,tags) values(t,a,b,4,'Invalid',array['Custom']);
  raise exception 'tags';
 exception when check_violation then null; end;
 insert into public.bb_reviews(conversation,author,subject,stars,comment,tags) values
 (t,a,b,5,'Hidden',array['On time']), (t,b,c,3,'Visible','{}'),(t,c,b,4,'Agreed','{}'),
 (sale,a,b,3,'Great','{}'),(sale,b,a,5,'Quick','{}');
 s:=public.bb_reputation(array[b],true)->b::text;
 assert s->>'count'='2' and (s->>'average')::numeric=3.5;
 assert s#>>'{roles,trader,exchanges}'='1' and s#>>'{roles,trader,count}'='1';
 assert s#>>'{roles,seller,count}'='1' and not (s::text like '%Hidden%' or s::text like '%On time%');
 assert (public.bb_reputation(array[a],false)->a::text)#>>'{roles,buyer,count}'='1';
 assert not (public.bb_reputation(array[a],false)->a::text ? 'reviews');
 -- Move the clock in this transaction only. Messages must never restart the window.
 alter table public.bb_rooms disable trigger bb_completion;
 update public.bb_rooms set completed_at=now()-interval '336 hours' where id=t;
 alter table public.bb_rooms enable trigger bb_completion;
 update public.bb_rooms set updated=now(),completed_at=now() where id=t;
 s:=public.bb_reputation(array[b],true)->b::text;
 assert s->>'count'='3' and s#>>'{roles,trader,exchanges}'='1';
 assert (s#>>'{roles,trader,average}')::numeric=4.5 and s::text like '%Hidden%' and s::text like '%On time%';
 begin
  insert into public.bb_reviews(conversation,author,subject,stars,comment) values(t,b,a,4,'Late');
  raise exception 'late';
 exception when check_violation then null; end;
end $$;
rollback;
