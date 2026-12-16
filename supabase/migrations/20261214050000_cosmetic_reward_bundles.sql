begin;

alter table public.cosmetic_reward_groups drop constraint cosmetic_reward_groups_mode_check;
alter table public.cosmetic_reward_groups add constraint cosmetic_reward_groups_mode_check check(mode in ('one','all','bundle'));
alter table public.cosmetic_event_rewards add constraint cosmetic_event_rewards_group_item_unique unique(event_slug,group_slug,cosmetic_id);

create table public.cosmetic_reward_bundles (
 event_slug text not null,group_slug text not null,slug text not null check(slug ~ '^[a-z][a-z0-9_]{0,59}$'),
 title_i18n jsonb not null default '{}',description_i18n jsonb not null default '{}',available boolean not null default true,sort_order integer not null default 0,
 primary key(event_slug,group_slug,slug),
 foreign key(event_slug,group_slug) references public.cosmetic_reward_groups(event_slug,slug) on delete cascade
);
grant select on public.cosmetic_reward_bundles to anon,authenticated,service_role;
create table public.cosmetic_bundle_items (
 event_slug text not null,group_slug text not null,bundle_slug text not null,cosmetic_id text not null,
 primary key(event_slug,group_slug,bundle_slug,cosmetic_id),
 foreign key(event_slug,group_slug,bundle_slug) references public.cosmetic_reward_bundles(event_slug,group_slug,slug) on delete cascade,
 foreign key(event_slug,group_slug,cosmetic_id) references public.cosmetic_event_rewards(event_slug,group_slug,cosmetic_id) on delete cascade
);
grant select on public.cosmetic_bundle_items to anon,authenticated,service_role;
alter table public.cosmetic_reward_bundles enable row level security;
alter table public.cosmetic_bundle_items enable row level security;
revoke all on public.cosmetic_reward_bundles,public.cosmetic_bundle_items from public,anon,authenticated;
grant all on public.cosmetic_reward_bundles,public.cosmetic_bundle_items to service_role;
grant select on public.cosmetic_reward_bundles,public.cosmetic_bundle_items to anon,authenticated;
create or replace function public.cosmetic_bundle_visible(p_event text) returns boolean
language sql stable security definer set search_path=public as $$
 select exists(select 1 from cosmetic_events e where e.slug=p_event and e.enabled and e.status='published'
 and(e.audience='everyone' or exists(select 1 from cosmetic_event_recipients r where r.event_slug=e.slug and r.user_id=auth.uid())));
$$;
revoke all on function public.cosmetic_bundle_visible(text) from public;
grant execute on function public.cosmetic_bundle_visible(text) to anon,authenticated;
drop policy if exists "published bundle choices" on public.cosmetic_reward_bundles;
create policy "published bundle choices" on public.cosmetic_reward_bundles for select using(public.cosmetic_bundle_visible(event_slug));
drop policy if exists "published bundle members" on public.cosmetic_bundle_items;
create policy "published bundle members" on public.cosmetic_bundle_items for select using(exists(
 select 1 from public.cosmetic_reward_bundles b where b.event_slug=cosmetic_bundle_items.event_slug and b.group_slug=cosmetic_bundle_items.group_slug and b.slug=cosmetic_bundle_items.bundle_slug));
create function public.cosmetic_bundles_json(p_event text,p_group text) returns jsonb
language sql stable set search_path=public as $$
 select coalesce(jsonb_agg(jsonb_build_object('slug',b.slug,'title_i18n',b.title_i18n,'description_i18n',b.description_i18n,'available',b.available,'items',
 coalesce((select jsonb_agg(i.cosmetic_id order by i.cosmetic_id)from cosmetic_bundle_items i where i.event_slug=b.event_slug and i.group_slug=b.group_slug and i.bundle_slug=b.slug),'[]')) order by b.sort_order,b.slug),'[]')
 from cosmetic_reward_bundles b where b.event_slug=p_event and b.group_slug=p_group;
$$;
revoke all on function public.cosmetic_bundles_json(text,text) from public,anon,authenticated;
create function public.cosmetic_bundle_rules(p_bundles jsonb) returns jsonb
language sql immutable set search_path=public as $$
 select coalesce(jsonb_agg(jsonb_build_object('slug',b->>'slug','available',coalesce((b->>'available')::boolean,true),'items',(select jsonb_agg(i order by i) from jsonb_array_elements_text(b->'items')i))order by b->>'slug'),'[]')
 from jsonb_array_elements(coalesce(p_bundles,'[]'))b;
$$;
revoke all on function public.cosmetic_bundle_rules(jsonb) from public,anon,authenticated;

create or replace function public.get_cosmetic_events() returns jsonb
language sql volatile security definer set search_path=public as $$
 with clock as materialized(select clock_timestamp() as server_now)
 select coalesce(jsonb_agg(jsonb_build_object('slug',e.slug,'title_key',e.title_key,'title_i18n',e.title_i18n,
 'description_i18n',e.description_i18n,'starts_at',e.starts_at,'ends_at',e.ends_at,'server_now',clock.server_now,
 'state',cosmetic_event_state(e.starts_at,e.ends_at,clock.server_now),'popup_mode',e.popup_mode,'hide_after_claim',e.hide_after_claim,
 'claimed_at',c.claimed_at,'choices',coalesce(c.choices,'{}'),
 'groups',(select coalesce(jsonb_agg(jsonb_build_object('slug',g.slug,'title_i18n',g.title_i18n,'mode',g.mode,'bundles',cosmetic_bundles_json(e.slug,g.slug)) order by g.sort_order,g.slug),'[]') from cosmetic_reward_groups g where g.event_slug=e.slug),
 'items',(select coalesce(jsonb_agg(jsonb_build_object('id',i.id,'kind',i.kind,'appearance_slug',i.appearance_slug,
 'asset_path',i.asset_path,'name_i18n',i.name_i18n,'frame_outset',i.frame_outset,'group_slug',r.group_slug,
 'selection_mode',case g.mode when 'all' then 'included' else 'choice' end,
 'owned',exists(select 1 from user_cosmetics u where u.user_id=auth.uid() and u.cosmetic_id=i.id)) order by g.sort_order,i.id),'[]')
 from cosmetic_event_rewards r join cosmetic_items i on i.id=r.cosmetic_id join cosmetic_reward_groups g on g.event_slug=r.event_slug and g.slug=r.group_slug where r.event_slug=e.slug)
 ) order by e.starts_at,e.slug),'[]') from cosmetic_events e cross join clock
 left join cosmetic_claims c on c.event_slug=e.slug and c.user_id=auth.uid()
 where (e.enabled and e.status='published' and (e.audience='everyone' or exists(select 1 from cosmetic_event_recipients a where a.event_slug=e.slug and a.user_id=auth.uid()))) or c.user_id is not null;
$$;

create or replace function public.claim_cosmetic_event(p_event_slug text,p_choices jsonb default '{}') returns jsonb
language plpgsql security definer set search_path=public as $$
declare v_user uuid:=auth.uid();v_event cosmetic_events;v_claim cosmetic_claims;v_now timestamptz;v_inserted boolean;
begin
 if v_user is null then raise exception 'NOT_AUTHENTICATED';end if;
 select * into v_event from cosmetic_events where slug=p_event_slug for share;
 if not found then raise exception 'COSMETIC_EVENT_NOT_FOUND';end if;
 select * into v_claim from cosmetic_claims where user_id=v_user and event_slug=p_event_slug;
 if found then return jsonb_build_object('event_slug',p_event_slug,'claimed_at',v_claim.claimed_at,'choices',v_claim.choices,'already_claimed',true);end if;
 v_now:=clock_timestamp();
 if not v_event.enabled or v_event.status<>'published' or cosmetic_event_state(v_event.starts_at,v_event.ends_at,v_now)<>'active'
  or (v_event.audience='selected' and not exists(select 1 from cosmetic_event_recipients where event_slug=p_event_slug and user_id=v_user)) then raise exception 'COSMETIC_EVENT_UNAVAILABLE';end if;
 if not exists(select 1 from cosmetic_event_rewards where event_slug=p_event_slug) then raise exception 'COSMETIC_EVENT_EMPTY';end if;
 if p_choices is null or jsonb_typeof(p_choices)<>'object' then raise exception 'COSMETIC_CHOICES_INVALID';end if;
 if exists(select 1 from jsonb_each(p_choices) c where jsonb_typeof(c.value)<>'string' or not exists(
  select 1 from cosmetic_event_rewards r join cosmetic_reward_groups g on g.event_slug=r.event_slug and g.slug=r.group_slug
  where r.event_slug=p_event_slug and g.slug=c.key and ((g.mode='one' and r.cosmetic_id=(c.value#>>'{}')) or (g.mode='bundle' and exists(select 1 from cosmetic_reward_bundles b where b.event_slug=g.event_slug and b.group_slug=g.slug and b.available and b.slug=(c.value#>>'{}'))))))
  or exists(select 1 from cosmetic_reward_groups g where g.event_slug=p_event_slug and g.mode in ('one','bundle') and not(p_choices?g.slug)) then raise exception 'COSMETIC_CHOICES_INVALID';end if;
 insert into cosmetic_claims(user_id,event_slug,claimed_at,choices) values(v_user,p_event_slug,v_now,p_choices)
 on conflict(user_id,event_slug) do nothing returning * into v_claim;v_inserted:=found;
 if v_inserted then
  insert into user_cosmetics(user_id,cosmetic_id,event_slug,acquired_at)
  select v_user,r.cosmetic_id,p_event_slug,v_claim.claimed_at from cosmetic_event_rewards r
  join cosmetic_reward_groups g on g.event_slug=r.event_slug and g.slug=r.group_slug
  where r.event_slug=p_event_slug and (g.mode='all' or (g.mode='one' and r.cosmetic_id=(p_choices->>g.slug)) or (g.mode='bundle' and exists(select 1 from cosmetic_bundle_items b where b.event_slug=r.event_slug and b.group_slug=r.group_slug and b.bundle_slug=(p_choices->>g.slug) and b.cosmetic_id=r.cosmetic_id))) on conflict(user_id,cosmetic_id) do nothing;
 else select * into v_claim from cosmetic_claims where user_id=v_user and event_slug=p_event_slug;end if;
 return jsonb_build_object('event_slug',p_event_slug,'claimed_at',v_claim.claimed_at,'choices',v_claim.choices,'already_claimed',not v_inserted);
end; $$;

create or replace function public.admin_cosmetic_workspace() returns jsonb
language plpgsql stable security definer set search_path=public as $$
begin
 perform require_cosmetic_admin();
 return jsonb_build_object('items',cosmetic_catalog_json(),
 'events',(select coalesce(jsonb_agg(to_jsonb(e)||jsonb_build_object('claim_count',(select count(*) from cosmetic_claims c where c.event_slug=e.slug),
 'recipient_users',(select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'username',p.username)),'[]') from cosmetic_event_recipients a join profiles p on p.id=a.user_id where a.event_slug=e.slug),
 'recipients',(select coalesce(jsonb_agg(a.user_id),'[]') from cosmetic_event_recipients a where a.event_slug=e.slug),
 'groups',(select coalesce(jsonb_agg(to_jsonb(g)||jsonb_build_object('bundles',cosmetic_bundles_json(e.slug,g.slug),'items',(select coalesce(jsonb_agg(r.cosmetic_id order by r.cosmetic_id),'[]') from cosmetic_event_rewards r where r.event_slug=g.event_slug and r.group_slug=g.slug)) order by g.sort_order,g.slug),'[]') from cosmetic_reward_groups g where g.event_slug=e.slug)) order by e.updated_at desc),'[]') from cosmetic_events e),
 'history',(select coalesce(jsonb_agg(row_to_json(h)),'[]') from(select a.*,p.username as target_username,q.username as actor_username from cosmetic_admin_history a left join profiles p on p.id=a.target_user_id left join profiles q on q.id=a.actor_id order by a.created_at desc limit 100)h));
end; $$;
revoke all on function public.admin_cosmetic_workspace() from public,anon;
grant execute on function public.admin_cosmetic_workspace() to authenticated;

create or replace function public.admin_save_cosmetic_event(p_document jsonb) returns jsonb
language plpgsql security definer set search_path=public as $$
declare v_actor uuid:=require_cosmetic_admin();v_old cosmetic_events;v_slug text:=p_document->>'slug';v_group jsonb;v_index integer:=0;v_item text;
 v_old_rules jsonb;v_new_rules jsonb;v_start timestamptz;v_end timestamptz;v_exists boolean;v_bundle jsonb;v_bundle_index integer;
begin
 if v_slug is null or v_slug!~'^[a-z][a-z0-9_]{0,59}$' or not cosmetic_localized_valid(p_document->'title',120,true)
 or not cosmetic_localized_valid(p_document->'description',2000,false) or coalesce(p_document->>'status','') not in ('draft','published','paused','archived')
 or coalesce(p_document->>'popup_mode','') not in ('auto','manual','none') or coalesce(p_document->>'audience','') not in ('everyone','selected') then raise exception 'COSMETIC_EVENT_INVALID';end if;
 v_start:=(p_document->>'starts_at')::timestamptz;v_end:=(p_document->>'ends_at')::timestamptz;
 if v_start is null or not isfinite(v_start) or (v_end is not null and (not isfinite(v_end) or v_end<=v_start)) then raise exception 'COSMETIC_EVENT_INVALID';end if;
 if jsonb_typeof(p_document->'groups') is distinct from 'array' or jsonb_array_length(p_document->'groups')>12
 or (p_document->>'status'='published' and jsonb_array_length(p_document->'groups')=0) then raise exception 'COSMETIC_GROUPS_INVALID';end if;
 for v_group in select value from jsonb_array_elements(p_document->'groups') loop
  if coalesce(v_group->>'slug','')!~'^[a-z][a-z0-9_]{0,59}$' or coalesce(v_group->>'mode','') not in ('one','all','bundle') or not cosmetic_localized_valid(v_group->'title',120,true)
   or jsonb_typeof(v_group->'items') is distinct from 'array' or jsonb_array_length(v_group->'items') not between 1 and 100 then raise exception 'COSMETIC_GROUPS_INVALID';end if;
  if exists(select 1 from jsonb_array_elements(v_group->'items') x where jsonb_typeof(x)<>'string' or not exists(select 1 from cosmetic_items where id=(x#>>'{}'))) then raise exception 'COSMETIC_ITEM_INVALID';end if;
 end loop;
 if (select count(*) from jsonb_array_elements(p_document->'groups')g)<>(select count(distinct g->>'slug')from jsonb_array_elements(p_document->'groups')g)
 or (select count(*) from jsonb_array_elements(p_document->'groups')g cross join lateral jsonb_array_elements_text(g->'items')i)<>(select count(distinct i) from jsonb_array_elements(p_document->'groups')g cross join lateral jsonb_array_elements_text(g->'items')i)
 then raise exception 'COSMETIC_GROUPS_INVALID';end if;
 if jsonb_typeof(p_document->'recipients') is distinct from 'array' or jsonb_array_length(p_document->'recipients')>500
 or (p_document->>'audience'='selected' and p_document->>'status'='published' and jsonb_array_length(p_document->'recipients')=0)
 then raise exception 'COSMETIC_RECIPIENTS_INVALID';end if;
 if exists(select 1 from jsonb_array_elements_text(p_document->'recipients')r where not exists(select 1 from profiles where id=r::uuid)) then raise exception 'COSMETIC_RECIPIENTS_INVALID';end if;
 for v_group in select value from jsonb_array_elements(p_document->'groups') loop
  if v_group->>'mode'='bundle' then
   if jsonb_typeof(v_group->'bundles') is distinct from 'array' or jsonb_array_length(v_group->'bundles') not between 1 and 100 then raise exception 'COSMETIC_BUNDLES_INVALID';end if;
   if (select count(*) from jsonb_array_elements(v_group->'bundles'))<>(select count(distinct b->>'slug') from jsonb_array_elements(v_group->'bundles')b) then raise exception 'COSMETIC_BUNDLES_INVALID';end if;
   for v_bundle in select value from jsonb_array_elements(v_group->'bundles') loop
    if coalesce(v_bundle->>'slug','')!~'^[a-z][a-z0-9_]{0,59}$' or not cosmetic_localized_valid(v_bundle->'title',120,true)
     or not cosmetic_localized_valid(coalesce(v_bundle->'description','{}'),500,false)
     or (v_bundle?'available' and jsonb_typeof(v_bundle->'available') is distinct from 'boolean')
     or jsonb_typeof(v_bundle->'items') is distinct from 'array' then raise exception 'COSMETIC_BUNDLES_INVALID';end if;
    if (coalesce((v_bundle->>'available')::boolean,true) and jsonb_array_length(v_bundle->'items') not between 1 and 100)
     or (not coalesce((v_bundle->>'available')::boolean,true) and jsonb_array_length(v_bundle->'items')<>0)
     or exists(select 1 from jsonb_array_elements(v_bundle->'items')i where jsonb_typeof(i)<>'string' or not((v_group->'items')?(i#>>'{}')))
     or (select count(*)from jsonb_array_elements(v_bundle->'items'))<>(select count(distinct i)from jsonb_array_elements(v_bundle->'items')i)
     then raise exception 'COSMETIC_BUNDLES_INVALID';end if;
   end loop;
   if not exists(select 1 from jsonb_array_elements(v_group->'bundles')b where coalesce((b->>'available')::boolean,true))
    or exists(select 1 from jsonb_array_elements_text(v_group->'items')i where not exists(select 1 from jsonb_array_elements(v_group->'bundles')b where coalesce((b->>'available')::boolean,true) and (b->'items')?i)) then raise exception 'COSMETIC_BUNDLES_INVALID';end if;
  elsif jsonb_array_length(coalesce(v_group->'bundles','[]'))<>0 then raise exception 'COSMETIC_BUNDLES_INVALID';end if;
 end loop;
 perform pg_advisory_xact_lock(hashtextextended('cosmetic_event:'||v_slug,0));
 select * into v_old from cosmetic_events where slug=v_slug for update;v_exists:=found;
 if v_exists and v_old.revision<>coalesce((p_document->>'revision')::integer,0) then raise exception 'COSMETIC_EVENT_CONFLICT';end if;
 if not v_exists and coalesce((p_document->>'revision')::integer,0)<>0 then raise exception 'COSMETIC_EVENT_CONFLICT';end if;
 select coalesce(jsonb_agg(jsonb_build_object('slug',g.slug,'mode',g.mode,'bundles',cosmetic_bundle_rules(cosmetic_bundles_json(v_slug,g.slug)),'items',(select jsonb_agg(r.cosmetic_id order by r.cosmetic_id)from cosmetic_event_rewards r where r.event_slug=g.event_slug and r.group_slug=g.slug))order by g.slug),'[]')into v_old_rules from cosmetic_reward_groups g where g.event_slug=v_slug;
 select coalesce(jsonb_agg(jsonb_build_object('slug',g->>'slug','mode',g->>'mode','bundles',cosmetic_bundle_rules(g->'bundles'),'items',(select jsonb_agg(i order by i)from jsonb_array_elements_text(g->'items')i))order by g->>'slug'),'[]')into v_new_rules from jsonb_array_elements(p_document->'groups')g;
 if v_exists and v_old_rules<>v_new_rules and exists(select 1 from cosmetic_claims where event_slug=v_slug) then raise exception 'COSMETIC_EVENT_RULES_LOCKED';end if;
 insert into cosmetic_events(slug,title_key,title_i18n,description_i18n,starts_at,ends_at,status,popup_mode,audience,enabled,hide_after_claim)
 values(v_slug,'',p_document->'title',p_document->'description',v_start,v_end,p_document->>'status',p_document->>'popup_mode',p_document->>'audience',true,coalesce((p_document->>'hide_after_claim')::boolean,false))
 on conflict(slug)do update set title_i18n=excluded.title_i18n,description_i18n=excluded.description_i18n,starts_at=excluded.starts_at,ends_at=excluded.ends_at,hide_after_claim=excluded.hide_after_claim,status=excluded.status,popup_mode=excluded.popup_mode,audience=excluded.audience,enabled=true,revision=cosmetic_events.revision+1,updated_at=clock_timestamp();
 if v_old_rules is distinct from v_new_rules then
  delete from cosmetic_event_rewards where event_slug=v_slug;
  delete from cosmetic_reward_groups where event_slug=v_slug;
 end if;
 for v_group in select value from jsonb_array_elements(p_document->'groups')loop
  insert into cosmetic_reward_groups(event_slug,slug,title_i18n,mode,sort_order)values(v_slug,v_group->>'slug',v_group->'title',v_group->>'mode',v_index)
  on conflict(event_slug,slug)do update set title_i18n=excluded.title_i18n,sort_order=excluded.sort_order;
  for v_item in select value from jsonb_array_elements_text(v_group->'items')loop
   insert into cosmetic_event_rewards(event_slug,cosmetic_id,group_slug,selection_mode)values(v_slug,v_item,v_group->>'slug',case when v_group->>'mode'='all' then 'included' else 'choice' end)on conflict do nothing;
  end loop;
  v_bundle_index:=0;
  for v_bundle in select value from jsonb_array_elements(coalesce(v_group->'bundles','[]'))loop
   insert into cosmetic_reward_bundles(event_slug,group_slug,slug,title_i18n,description_i18n,available,sort_order)values(v_slug,v_group->>'slug',v_bundle->>'slug',v_bundle->'title',coalesce(v_bundle->'description','{}'),coalesce((v_bundle->>'available')::boolean,true),v_bundle_index)
    on conflict(event_slug,group_slug,slug)do update set title_i18n=excluded.title_i18n,description_i18n=excluded.description_i18n,available=excluded.available,sort_order=excluded.sort_order;
   insert into cosmetic_bundle_items(event_slug,group_slug,bundle_slug,cosmetic_id)select v_slug,v_group->>'slug',v_bundle->>'slug',i from jsonb_array_elements_text(v_bundle->'items')i on conflict do nothing;
   v_bundle_index:=v_bundle_index+1;
  end loop;v_index:=v_index+1;
 end loop;
 delete from cosmetic_event_recipients where event_slug=v_slug;
 insert into cosmetic_event_recipients(event_slug,user_id)select v_slug,value::uuid from jsonb_array_elements_text(p_document->'recipients')on conflict do nothing;
 insert into cosmetic_admin_history(actor_id,action,event_slug,details)values(v_actor,case when v_exists then 'event_updated' else 'event_created' end,v_slug,jsonb_build_object('before',to_jsonb(v_old),'after',p_document));
 return jsonb_build_object('slug',v_slug,'revision',(select revision from cosmetic_events where slug=v_slug));
end; $$;
revoke all on function public.admin_save_cosmetic_event(jsonb) from public,anon;
grant execute on function public.admin_save_cosmetic_event(jsonb) to authenticated;



notify pgrst,'reload schema';
commit;
