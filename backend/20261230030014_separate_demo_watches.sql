-- Never send a real watcher a fictional match or vice versa.
create or replace function public.bb_index_inventory() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  if new.profile#>'{agent,wishlist}' is distinct from old.profile#>'{agent,wishlist}'
     or new.profile#>'{agent,watch}' is distinct from old.profile#>'{agent,watch}' then
    delete from public.bb_watch_hits where watcher=new.id;
  end if;
  if new.profile->'mine' is distinct from old.profile->'mine' then
    delete from public.bb_watch_hits h where h.seller=new.id and not exists (
      select 1 from jsonb_array_elements(new.profile->'mine') p
      where p->>'id'=h.listing::text and old.profile->'mine' @> jsonb_build_array(p)
    );
    insert into public.bb_watch_hits(watcher,seller,listing)
    select w.id, new.id, (p->>'id')::uuid
    from jsonb_array_elements(new.profile->'mine') p
    cross join public.bb_members w
    where coalesce(w.profile->>'demo','false')=coalesce(new.profile->>'demo','false')
      and w.id<>new.id and w.profile#>>'{agent,watch}'='true'
      and p->>'mode' is distinct from 'Cash only' and p->>'hidden' is distinct from 'true'
      and not (old.profile->'mine' @> jsonb_build_array(p))
      and exists (
        select 1 from jsonb_array_elements_text(w.profile#>'{agent,wishlist}') as terms(term)
        where strpos(lower(concat_ws(' ',p->>'title',p->>'cat',p->>'kind',p->>'specialty')),lower(term))>0
      )
    on conflict do nothing;
  end if;
  return new;
end $$;
revoke execute on function public.bb_index_inventory() from public,anon,authenticated;

