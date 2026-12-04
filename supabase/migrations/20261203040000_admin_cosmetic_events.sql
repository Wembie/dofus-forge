begin;

alter table public.cosmetic_events
  add column title_i18n jsonb not null default '{}',
  add column description_i18n jsonb not null default '{}',
  add column status text not null default 'draft' check (status in ('draft','published','paused','archived')),
  add column popup_mode text not null default 'auto' check (popup_mode in ('auto','manual','none')),
  add column audience text not null default 'everyone' check (audience in ('everyone','selected')),
  add column revision integer not null default 1,
  add column updated_at timestamptz not null default clock_timestamp();
alter table public.cosmetic_items add column name_i18n jsonb not null default '{}',
  add column frame_outset numeric not null default 10 check (frame_outset between 0 and 25);
alter table public.cosmetic_items drop constraint cosmetic_items_check1;
alter table public.cosmetic_items add constraint cosmetic_item_unlock_source check (
  (unlock_source='event' and threshold is null) or (unlock_source='streak' and threshold is not null and threshold>0));

create table public.cosmetic_reward_groups (
  event_slug text not null references public.cosmetic_events(slug) on delete cascade,
  slug text not null check (slug ~ '^[a-z][a-z0-9_]{0,59}$'),
  title_i18n jsonb not null default '{}',
  mode text not null check (mode in ('one','all')),
  sort_order integer not null default 0,
  primary key(event_slug,slug)
);
grant all on public.cosmetic_reward_groups to service_role;
create table public.cosmetic_event_recipients (
  event_slug text not null references public.cosmetic_events(slug) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  primary key(event_slug,user_id)
);
grant all on public.cosmetic_event_recipients to service_role;
create table public.cosmetic_admin_history (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null,
  event_slug text references public.cosmetic_events(slug) on delete restrict,
  target_user_id uuid references public.profiles(id) on delete set null,
  cosmetic_id text references public.cosmetic_items(id) on delete restrict,
  note text not null default '',
  details jsonb not null default '{}',
  created_at timestamptz not null default clock_timestamp()
);
grant all on public.cosmetic_admin_history to service_role;
alter table public.cosmetic_reward_groups enable row level security;
alter table public.cosmetic_event_recipients enable row level security;
alter table public.cosmetic_admin_history enable row level security;
revoke all on public.cosmetic_reward_groups,public.cosmetic_event_recipients,public.cosmetic_admin_history from public,anon,authenticated;
grant select on public.cosmetic_admin_history to authenticated;
drop policy if exists "cosmetic admin history" on public.cosmetic_admin_history;
create policy "cosmetic admin history" on public.cosmetic_admin_history for select to authenticated
  using (exists(select 1 from public.profiles where id=(select auth.uid()) and role='admin'));
drop policy if exists "cosmetic events public read" on public.cosmetic_events;
create policy "cosmetic events public read" on public.cosmetic_events for select using
 (enabled and status='published' and audience='everyone');
-- Public reward rows follow campaign visibility; private campaigns use the narrow RPC.
drop policy if exists "cosmetic rewards public read" on public.cosmetic_event_rewards;
create policy "cosmetic rewards public read" on public.cosmetic_event_rewards for select using
 (exists(select 1 from public.cosmetic_events e where e.slug=event_slug));
alter table public.cosmetic_event_rewards add column group_slug text;
alter table public.cosmetic_event_rewards add constraint cosmetic_group_fk foreign key(event_slug,group_slug)
  references public.cosmetic_reward_groups(event_slug,slug) on delete restrict;
insert into public.cosmetic_reward_groups(event_slug,slug,mode,sort_order)
 select distinct r.event_slug,case when r.selection_mode='included' then 'included' else i.kind end,
 case when r.selection_mode='included' then 'all' else 'one' end,
 case when r.selection_mode='included' then 3 when i.kind='avatar' then 1 else 2 end
 from public.cosmetic_event_rewards r join public.cosmetic_items i on i.id=r.cosmetic_id;
update public.cosmetic_event_rewards r set group_slug=case when r.selection_mode='included' then 'included' else i.kind end
 from public.cosmetic_items i where i.id=r.cosmetic_id;
alter table public.cosmetic_event_rewards alter column group_slug set not null;
alter table public.user_cosmetics alter column event_slug drop not null;
alter table public.user_cosmetics add column grant_id uuid references public.cosmetic_admin_history(id) on delete restrict;
alter table public.user_cosmetics add constraint cosmetic_inventory_source check (
 (event_slug is not null and grant_id is null) or (event_slug is null and grant_id is not null));

create function public.require_cosmetic_admin() returns uuid
language plpgsql stable security definer set search_path=public as $$
begin
 if not exists(select 1 from profiles where id=auth.uid() and role='admin') then
   raise exception 'ADMIN_REQUIRED' using errcode='42501';
 end if;
 return auth.uid();
end; $$;
revoke all on function public.require_cosmetic_admin() from public,anon,authenticated;

create function public.cosmetic_localized_valid(p_value jsonb,p_limit integer,p_required boolean) returns boolean
language sql immutable set search_path=public as $$
 select case when p_value is null or jsonb_typeof(p_value)<>'object' then false else
  not exists(select 1 from jsonb_each(p_value) e where e.key not in ('es','en','fr','pt')
    or jsonb_typeof(e.value)<>'string' or length(e.value#>>'{}')>p_limit)
  and (not p_required or length(trim(coalesce(p_value->>'es','')))>0) end;
$$;
revoke all on function public.cosmetic_localized_valid(jsonb,integer,boolean) from public,anon,authenticated;

create function public.cosmetic_catalog_json() returns jsonb
language sql stable security definer set search_path=public as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',i.id,'kind',i.kind,'appearance_slug',i.appearance_slug,
 'asset_path',i.asset_path,'name_i18n',i.name_i18n,'frame_outset',i.frame_outset,
 'unlock_source',i.unlock_source,'threshold',i.threshold) order by i.kind,i.id),'[]') from cosmetic_items i;
$$;
revoke all on function public.cosmetic_catalog_json() from public;
grant execute on function public.cosmetic_catalog_json() to anon,authenticated;

create or replace function public.get_cosmetic_events() returns jsonb
language sql volatile security definer set search_path=public as $$
 with clock as materialized(select clock_timestamp() as server_now)
 select coalesce(jsonb_agg(jsonb_build_object('slug',e.slug,'title_key',e.title_key,'title_i18n',e.title_i18n,
 'description_i18n',e.description_i18n,'starts_at',e.starts_at,'ends_at',e.ends_at,'server_now',clock.server_now,
 'state',cosmetic_event_state(e.starts_at,e.ends_at,clock.server_now),'popup_mode',e.popup_mode,
 'claimed_at',c.claimed_at,'choices',coalesce(c.choices,'{}'),
 'groups',(select coalesce(jsonb_agg(jsonb_build_object('slug',g.slug,'title_i18n',g.title_i18n,'mode',g.mode) order by g.sort_order,g.slug),'[]') from cosmetic_reward_groups g where g.event_slug=e.slug),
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
  where r.event_slug=p_event_slug and g.mode='one' and g.slug=c.key and r.cosmetic_id=(c.value#>>'{}')))
  or exists(select 1 from cosmetic_reward_groups g where g.event_slug=p_event_slug and g.mode='one' and not(p_choices?g.slug)) then raise exception 'COSMETIC_CHOICES_INVALID';end if;
 insert into cosmetic_claims(user_id,event_slug,claimed_at,choices) values(v_user,p_event_slug,v_now,p_choices)
 on conflict(user_id,event_slug) do nothing returning * into v_claim;v_inserted:=found;
 if v_inserted then
  insert into user_cosmetics(user_id,cosmetic_id,event_slug,acquired_at)
  select v_user,r.cosmetic_id,p_event_slug,v_claim.claimed_at from cosmetic_event_rewards r
  join cosmetic_reward_groups g on g.event_slug=r.event_slug and g.slug=r.group_slug
  where r.event_slug=p_event_slug and (g.mode='all' or r.cosmetic_id=(p_choices->>g.slug)) on conflict(user_id,cosmetic_id) do nothing;
 else select * into v_claim from cosmetic_claims where user_id=v_user and event_slug=p_event_slug;end if;
 return jsonb_build_object('event_slug',p_event_slug,'claimed_at',v_claim.claimed_at,'choices',v_claim.choices,'already_claimed',not v_inserted);
end; $$;

create or replace function public.can_use_profile_cosmetic(p_user uuid,p_slug text,p_kind text,p_role public.user_role,p_best integer)
returns boolean language sql stable security definer set search_path=public as $$
 select coalesce((select p_role='admin' or (r.unlock_source='streak' and p_best>=r.threshold)
 or exists(select 1 from cosmetic_items i join user_cosmetics u on u.cosmetic_id=i.id where i.appearance_slug=r.slug and i.kind=p_kind and u.user_id=p_user)
 from exclusive_rewards r where r.slug=p_slug),false);
$$;
create or replace function public.get_my_cosmetics() returns jsonb
language sql stable security definer set search_path=public as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',i.id,'kind',i.kind,'appearance_slug',i.appearance_slug,'asset_path',i.asset_path,
 'name_i18n',i.name_i18n,'frame_outset',i.frame_outset,'unlock_source',i.unlock_source,'threshold',i.threshold,'acquired_at',u.acquired_at,
 'owned',u.user_id is not null or (i.unlock_source='streak' and p.login_streak_best>=i.threshold),
 'eligible',p.role='admin' or u.user_id is not null or (i.unlock_source='streak' and p.login_streak_best>=i.threshold)) order by i.kind,i.id),'[]')
 from cosmetic_items i cross join profiles p left join user_cosmetics u on u.cosmetic_id=i.id and u.user_id=p.id where p.id=auth.uid();
$$;

create function public.admin_cosmetic_workspace() returns jsonb
language plpgsql stable security definer set search_path=public as $$
begin
 perform require_cosmetic_admin();
 return jsonb_build_object('items',cosmetic_catalog_json(),
 'events',(select coalesce(jsonb_agg(to_jsonb(e)||jsonb_build_object('claim_count',(select count(*) from cosmetic_claims c where c.event_slug=e.slug),
 'recipient_users',(select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'username',p.username)),'[]') from cosmetic_event_recipients a join profiles p on p.id=a.user_id where a.event_slug=e.slug),
 'recipients',(select coalesce(jsonb_agg(a.user_id),'[]') from cosmetic_event_recipients a where a.event_slug=e.slug),
 'groups',(select coalesce(jsonb_agg(to_jsonb(g)||jsonb_build_object('items',(select coalesce(jsonb_agg(r.cosmetic_id order by r.cosmetic_id),'[]') from cosmetic_event_rewards r where r.event_slug=g.event_slug and r.group_slug=g.slug)) order by g.sort_order,g.slug),'[]') from cosmetic_reward_groups g where g.event_slug=e.slug)) order by e.updated_at desc),'[]') from cosmetic_events e),
 'history',(select coalesce(jsonb_agg(row_to_json(h)),'[]') from(select a.*,p.username as target_username,q.username as actor_username from cosmetic_admin_history a left join profiles p on p.id=a.target_user_id left join profiles q on q.id=a.actor_id order by a.created_at desc limit 100)h));
end; $$;
revoke all on function public.admin_cosmetic_workspace() from public,anon;
grant execute on function public.admin_cosmetic_workspace() to authenticated;

create function public.admin_save_cosmetic_event(p_document jsonb) returns jsonb
language plpgsql security definer set search_path=public as $$
declare v_actor uuid:=require_cosmetic_admin();v_old cosmetic_events;v_slug text:=p_document->>'slug';v_group jsonb;v_index integer:=0;v_item text;
 v_old_rules jsonb;v_new_rules jsonb;v_start timestamptz;v_end timestamptz;v_exists boolean;
begin
 if v_slug is null or v_slug!~'^[a-z][a-z0-9_]{0,59}$' or not cosmetic_localized_valid(p_document->'title',120,true)
 or not cosmetic_localized_valid(p_document->'description',2000,false) or coalesce(p_document->>'status','') not in ('draft','published','paused','archived')
 or coalesce(p_document->>'popup_mode','') not in ('auto','manual','none') or coalesce(p_document->>'audience','') not in ('everyone','selected') then raise exception 'COSMETIC_EVENT_INVALID';end if;
 v_start:=(p_document->>'starts_at')::timestamptz;v_end:=(p_document->>'ends_at')::timestamptz;
 if v_start is null or v_end is null or not isfinite(v_start) or not isfinite(v_end) or v_end<=v_start then raise exception 'COSMETIC_EVENT_INVALID';end if;
 if jsonb_typeof(p_document->'groups') is distinct from 'array' or jsonb_array_length(p_document->'groups')>12
 or (p_document->>'status'='published' and jsonb_array_length(p_document->'groups')=0) then raise exception 'COSMETIC_GROUPS_INVALID';end if;
 for v_group in select value from jsonb_array_elements(p_document->'groups') loop
  if coalesce(v_group->>'slug','')!~'^[a-z][a-z0-9_]{0,59}$' or coalesce(v_group->>'mode','') not in ('one','all') or not cosmetic_localized_valid(v_group->'title',120,true)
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
 perform pg_advisory_xact_lock(hashtextextended('cosmetic_event:'||v_slug,0));
 select * into v_old from cosmetic_events where slug=v_slug for update;v_exists:=found;
 if v_exists and v_old.revision<>coalesce((p_document->>'revision')::integer,0) then raise exception 'COSMETIC_EVENT_CONFLICT';end if;
 if not v_exists and coalesce((p_document->>'revision')::integer,0)<>0 then raise exception 'COSMETIC_EVENT_CONFLICT';end if;
 select coalesce(jsonb_agg(jsonb_build_object('slug',g.slug,'mode',g.mode,'items',(select jsonb_agg(r.cosmetic_id order by r.cosmetic_id)from cosmetic_event_rewards r where r.event_slug=g.event_slug and r.group_slug=g.slug))order by g.slug),'[]')into v_old_rules from cosmetic_reward_groups g where g.event_slug=v_slug;
 select coalesce(jsonb_agg(jsonb_build_object('slug',g->>'slug','mode',g->>'mode','items',(select jsonb_agg(i order by i)from jsonb_array_elements_text(g->'items')i))order by g->>'slug'),'[]')into v_new_rules from jsonb_array_elements(p_document->'groups')g;
 if v_exists and v_old_rules<>v_new_rules and exists(select 1 from cosmetic_claims where event_slug=v_slug) then raise exception 'COSMETIC_EVENT_RULES_LOCKED';end if;
 insert into cosmetic_events(slug,title_key,title_i18n,description_i18n,starts_at,ends_at,status,popup_mode,audience,enabled)
 values(v_slug,'',p_document->'title',p_document->'description',v_start,v_end,p_document->>'status',p_document->>'popup_mode',p_document->>'audience',true)
 on conflict(slug)do update set title_i18n=excluded.title_i18n,description_i18n=excluded.description_i18n,starts_at=excluded.starts_at,ends_at=excluded.ends_at,status=excluded.status,popup_mode=excluded.popup_mode,audience=excluded.audience,enabled=true,revision=cosmetic_events.revision+1,updated_at=clock_timestamp();
 if v_old_rules is distinct from v_new_rules then
  delete from cosmetic_event_rewards where event_slug=v_slug;
  delete from cosmetic_reward_groups where event_slug=v_slug;
 end if;
 for v_group in select value from jsonb_array_elements(p_document->'groups')loop
  insert into cosmetic_reward_groups(event_slug,slug,title_i18n,mode,sort_order)values(v_slug,v_group->>'slug',v_group->'title',v_group->>'mode',v_index)
  on conflict(event_slug,slug)do update set title_i18n=excluded.title_i18n,sort_order=excluded.sort_order;
  for v_item in select value from jsonb_array_elements_text(v_group->'items')loop
   insert into cosmetic_event_rewards(event_slug,cosmetic_id,group_slug,selection_mode)values(v_slug,v_item,v_group->>'slug',case when v_group->>'mode'='all' then 'included' else 'choice' end)on conflict do nothing;
  end loop;v_index:=v_index+1;
 end loop;
 delete from cosmetic_event_recipients where event_slug=v_slug;
 insert into cosmetic_event_recipients(event_slug,user_id)select v_slug,value::uuid from jsonb_array_elements_text(p_document->'recipients')on conflict do nothing;
 insert into cosmetic_admin_history(actor_id,action,event_slug,details)values(v_actor,case when v_exists then 'event_updated' else 'event_created' end,v_slug,jsonb_build_object('before',to_jsonb(v_old),'after',p_document));
 return jsonb_build_object('slug',v_slug,'revision',(select revision from cosmetic_events where slug=v_slug));
end; $$;
revoke all on function public.admin_save_cosmetic_event(jsonb) from public,anon;
grant execute on function public.admin_save_cosmetic_event(jsonb) to authenticated;

create function public.admin_grant_cosmetic(p_user_id uuid,p_cosmetic_id text,p_note text)returns jsonb
language plpgsql security definer set search_path=public as $$
declare v_actor uuid:=require_cosmetic_admin();v_id uuid;v_inserted boolean;
begin
 if p_note is null or length(trim(p_note)) not between 3 and 500 or not exists(select 1 from profiles where id=p_user_id)
 or not exists(select 1 from cosmetic_items where id=p_cosmetic_id)then raise exception 'COSMETIC_GRANT_INVALID';end if;
 insert into cosmetic_admin_history(actor_id,action,target_user_id,cosmetic_id,note)values(v_actor,'cosmetic_granted',p_user_id,p_cosmetic_id,trim(p_note))returning id into v_id;
 insert into user_cosmetics(user_id,cosmetic_id,grant_id)values(p_user_id,p_cosmetic_id,v_id)on conflict(user_id,cosmetic_id)do nothing;v_inserted:=found;
 return jsonb_build_object('already_owned',not v_inserted,'id',v_id);
end; $$;
revoke all on function public.admin_grant_cosmetic(uuid,text,text) from public,anon;
grant execute on function public.admin_grant_cosmetic(uuid,text,text) to authenticated;

create function public.admin_register_cosmetic(p_item jsonb)returns void
language plpgsql security definer set search_path=public as $$
declare v_actor uuid:=require_cosmetic_admin();v_id text:=p_item->>'id';v_kind text:=p_item->>'kind';v_slug text:=p_item->>'appearance_slug';v_path text:=p_item->>'asset_path';
begin
 if v_id is null or v_id!~'^[a-z][a-z0-9_]{0,79}$' or coalesce(v_kind,'') not in ('avatar','banner','frame')
 or not cosmetic_localized_valid(p_item->'name',120,true)then raise exception 'COSMETIC_ITEM_INVALID';end if;
 if v_kind='frame' then
  if v_path is null or v_path!~'^/frames/v1/[a-z][a-z0-9-]*[.](svg|png|webp)$'or coalesce((p_item->>'frame_outset')::numeric,10)not between 0 and 25 then raise exception 'COSMETIC_ITEM_INVALID';end if;v_slug:=null;
 else
  if v_slug is null or v_slug!~'^[a-z][a-z0-9_]{0,59}$' or v_path is distinct from ('/'||case v_kind when 'avatar' then 'avatars' else 'banners' end||'/exclusive/v1/'||replace(v_slug,'_','-')||'.webp') then raise exception 'COSMETIC_ITEM_INVALID';end if;
  insert into exclusive_rewards(slug,threshold,unlock_source)values(v_slug,null,'event')on conflict do nothing;
 end if;
 perform pg_advisory_xact_lock(hashtextextended('cosmetic_item:'||v_id,0));
 if exists(select 1 from cosmetic_items where id=v_id and (kind<>v_kind or asset_path<>v_path or appearance_slug is distinct from v_slug))then raise exception 'COSMETIC_ITEM_IDENTITY_LOCKED';end if;
 insert into cosmetic_items(id,kind,appearance_slug,asset_path,name_i18n,frame_outset)values(v_id,v_kind,v_slug,v_path,p_item->'name',coalesce((p_item->>'frame_outset')::numeric,10))
 on conflict(id)do update set name_i18n=excluded.name_i18n,frame_outset=excluded.frame_outset;
 insert into cosmetic_admin_history(actor_id,action,cosmetic_id,details)values(v_actor,'cosmetic_saved',v_id,p_item);
end; $$;
revoke all on function public.admin_register_cosmetic(jsonb)from public,anon;
grant execute on function public.admin_register_cosmetic(jsonb)to authenticated;

-- Translated launch data is populated below; future events are authored in admin.
-- Launch catalog translations
update public.cosmetic_events set title_i18n='{"es":"Navidad 2026","en":"Christmas 2026","fr":"Nowel 2026","pt":"Natal 2026"}'::jsonb,description_i18n='{"es":"Celebra la Navidad con Kerubim y Evangelyne: elige tu retrato y tu banner, y recibe el marco de acebo.","en":"Celebrate Christmas with Kerub and Evangelyne: choose your portrait and banner, and receive the holly frame.","fr":"Fêtez Noël avec Kerubim et Evangelyne : choisissez votre portrait et votre bannière, et recevez le cadre de houx.","pt":"Celebre o Natal com Kerubim e Evangelyne: escolha seu retrato e banner, e receba a moldura de azevinho."}'::jsonb,status='published' where slug='christmas_2026';
insert into public.cosmetic_items(id,kind,appearance_slug,asset_path,unlock_source,threshold,name_i18n)select 'kerubim_avatar','avatar','kerubim','/avatars/exclusive/v1/kerubim.webp','streak',threshold,'{"es":"Kerubim Crepin","en":"Kerubim Crepin","fr":"Kerubim Crepin","pt":"Kerubim Crepin"}'::jsonb from public.exclusive_rewards where slug='kerubim' on conflict do nothing;
insert into public.cosmetic_items(id,kind,appearance_slug,asset_path,unlock_source,threshold,name_i18n)select 'kerubim_banner','banner','kerubim','/banners/exclusive/v1/kerubim.webp','streak',threshold,'{"es":"Kerubim Crepin","en":"Kerubim Crepin","fr":"Kerubim Crepin","pt":"Kerubim Crepin"}'::jsonb from public.exclusive_rewards where slug='kerubim' on conflict do nothing;
insert into public.cosmetic_items(id,kind,appearance_slug,asset_path,unlock_source,threshold,name_i18n)select 'joris_avatar','avatar','joris','/avatars/exclusive/v1/joris.webp','streak',threshold,'{"es":"Joris Jurgen","en":"Joris Jurgen","fr":"Joris Jurgen","pt":"Joris Jurgen"}'::jsonb from public.exclusive_rewards where slug='joris' on conflict do nothing;
insert into public.cosmetic_items(id,kind,appearance_slug,asset_path,unlock_source,threshold,name_i18n)select 'joris_banner','banner','joris','/banners/exclusive/v1/joris.webp','streak',threshold,'{"es":"Joris Jurgen","en":"Joris Jurgen","fr":"Joris Jurgen","pt":"Joris Jurgen"}'::jsonb from public.exclusive_rewards where slug='joris' on conflict do nothing;
insert into public.cosmetic_items(id,kind,appearance_slug,asset_path,unlock_source,threshold,name_i18n)select 'atcham_avatar','avatar','atcham','/avatars/exclusive/v1/atcham.webp','streak',threshold,'{"es":"Atcham Crepin","en":"Atcham Crepin","fr":"Atcham Crépin","pt":"Atcham Crepin"}'::jsonb from public.exclusive_rewards where slug='atcham' on conflict do nothing;
insert into public.cosmetic_items(id,kind,appearance_slug,asset_path,unlock_source,threshold,name_i18n)select 'atcham_banner','banner','atcham','/banners/exclusive/v1/atcham.webp','streak',threshold,'{"es":"Atcham Crepin","en":"Atcham Crepin","fr":"Atcham Crépin","pt":"Atcham Crepin"}'::jsonb from public.exclusive_rewards where slug='atcham' on conflict do nothing;
insert into public.cosmetic_items(id,kind,appearance_slug,asset_path,unlock_source,threshold,name_i18n)select 'julith_avatar','avatar','julith','/avatars/exclusive/v1/julith.webp','streak',threshold,'{"es":"Julith","en":"Julith","fr":"Julith","pt":"Julith"}'::jsonb from public.exclusive_rewards where slug='julith' on conflict do nothing;
insert into public.cosmetic_items(id,kind,appearance_slug,asset_path,unlock_source,threshold,name_i18n)select 'julith_banner','banner','julith','/banners/exclusive/v1/julith.webp','streak',threshold,'{"es":"Julith","en":"Julith","fr":"Julith","pt":"Julith"}'::jsonb from public.exclusive_rewards where slug='julith' on conflict do nothing;
insert into public.cosmetic_items(id,kind,appearance_slug,asset_path,unlock_source,threshold,name_i18n)select 'bakara_avatar','avatar','bakara','/avatars/exclusive/v1/bakara.webp','streak',threshold,'{"es":"Bakara Jurgen","en":"Bakara Jurgen","fr":"Bakara Jurgen","pt":"Bakara Jurgen"}'::jsonb from public.exclusive_rewards where slug='bakara' on conflict do nothing;
insert into public.cosmetic_items(id,kind,appearance_slug,asset_path,unlock_source,threshold,name_i18n)select 'bakara_banner','banner','bakara','/banners/exclusive/v1/bakara.webp','streak',threshold,'{"es":"Bakara Jurgen","en":"Bakara Jurgen","fr":"Bakara Jurgen","pt":"Bakara Jurgen"}'::jsonb from public.exclusive_rewards where slug='bakara' on conflict do nothing;
insert into public.cosmetic_items(id,kind,appearance_slug,asset_path,unlock_source,threshold,name_i18n)select 'jahash_avatar','avatar','jahash','/avatars/exclusive/v1/jahash.webp','streak',threshold,'{"es":"Jahash Jurgen","en":"Jahash Jurgen","fr":"Jahash Jurgen","pt":"Jahash Jurgen"}'::jsonb from public.exclusive_rewards where slug='jahash' on conflict do nothing;
insert into public.cosmetic_items(id,kind,appearance_slug,asset_path,unlock_source,threshold,name_i18n)select 'jahash_banner','banner','jahash','/banners/exclusive/v1/jahash.webp','streak',threshold,'{"es":"Jahash Jurgen","en":"Jahash Jurgen","fr":"Jahash Jurgen","pt":"Jahash Jurgen"}'::jsonb from public.exclusive_rewards where slug='jahash' on conflict do nothing;
insert into public.cosmetic_items(id,kind,appearance_slug,asset_path,unlock_source,threshold,name_i18n)select 'otomai_avatar','avatar','otomai','/avatars/exclusive/v1/otomai.webp','streak',threshold,'{"es":"Otomaï","en":"Otomaï","fr":"Otomaï","pt":"Otomaï"}'::jsonb from public.exclusive_rewards where slug='otomai' on conflict do nothing;
insert into public.cosmetic_items(id,kind,appearance_slug,asset_path,unlock_source,threshold,name_i18n)select 'otomai_banner','banner','otomai','/banners/exclusive/v1/otomai.webp','streak',threshold,'{"es":"Otomaï","en":"Otomaï","fr":"Otomaï","pt":"Otomaï"}'::jsonb from public.exclusive_rewards where slug='otomai' on conflict do nothing;
insert into public.cosmetic_items(id,kind,appearance_slug,asset_path,unlock_source,threshold,name_i18n)select 'bakara_tipsy_avatar','avatar','bakara_tipsy','/avatars/exclusive/v1/bakara-tipsy.webp','streak',threshold,'{"es":"Bakara borracha","en":"Tipsy Bakara","fr":"Bakara éméchée","pt":"Bakara bêbada"}'::jsonb from public.exclusive_rewards where slug='bakara_tipsy' on conflict do nothing;
insert into public.cosmetic_items(id,kind,appearance_slug,asset_path,unlock_source,threshold,name_i18n)select 'bakara_tipsy_banner','banner','bakara_tipsy','/banners/exclusive/v1/bakara-tipsy.webp','streak',threshold,'{"es":"Bakara borracha","en":"Tipsy Bakara","fr":"Bakara éméchée","pt":"Bakara bêbada"}'::jsonb from public.exclusive_rewards where slug='bakara_tipsy' on conflict do nothing;
insert into public.cosmetic_items(id,kind,appearance_slug,asset_path,unlock_source,threshold,name_i18n)select 'goultard_avatar','avatar','goultard','/avatars/exclusive/v1/goultard.webp','streak',threshold,'{"es":"Gúltar","en":"Goultard","fr":"Goultard","pt":"Goultard"}'::jsonb from public.exclusive_rewards where slug='goultard' on conflict do nothing;
insert into public.cosmetic_items(id,kind,appearance_slug,asset_path,unlock_source,threshold,name_i18n)select 'goultard_banner','banner','goultard','/banners/exclusive/v1/goultard.webp','streak',threshold,'{"es":"Gúltar","en":"Goultard","fr":"Goultard","pt":"Goultard"}'::jsonb from public.exclusive_rewards where slug='goultard' on conflict do nothing;
insert into public.cosmetic_items(id,kind,appearance_slug,asset_path,unlock_source,threshold,name_i18n)select 'bakara_drunk_book_avatar','avatar','bakara_drunk_book','/avatars/exclusive/v1/bakara-drunk-book.webp','streak',threshold,'{"es":"Bakara · El libro","en":"Bakara · The book","fr":"Bakara · Le livre","pt":"Bakara · O livro"}'::jsonb from public.exclusive_rewards where slug='bakara_drunk_book' on conflict do nothing;
insert into public.cosmetic_items(id,kind,appearance_slug,asset_path,unlock_source,threshold,name_i18n)select 'bakara_drunk_book_banner','banner','bakara_drunk_book','/banners/exclusive/v1/bakara-drunk-book.webp','streak',threshold,'{"es":"Bakara · El libro","en":"Bakara · The book","fr":"Bakara · Le livre","pt":"Bakara · O livro"}'::jsonb from public.exclusive_rewards where slug='bakara_drunk_book' on conflict do nothing;
insert into public.cosmetic_items(id,kind,appearance_slug,asset_path,unlock_source,threshold,name_i18n)select 'dathura_avatar','avatar','dathura','/avatars/exclusive/v1/dathura.webp','streak',threshold,'{"es":"Dathura","en":"Dathura","fr":"Dathura","pt":"Dathura"}'::jsonb from public.exclusive_rewards where slug='dathura' on conflict do nothing;
insert into public.cosmetic_items(id,kind,appearance_slug,asset_path,unlock_source,threshold,name_i18n)select 'dathura_banner','banner','dathura','/banners/exclusive/v1/dathura.webp','streak',threshold,'{"es":"Dathura","en":"Dathura","fr":"Dathura","pt":"Dathura"}'::jsonb from public.exclusive_rewards where slug='dathura' on conflict do nothing;
insert into public.cosmetic_items(id,kind,appearance_slug,asset_path,unlock_source,threshold,name_i18n)select 'bakara_drunk_lecture_avatar','avatar','bakara_drunk_lecture','/avatars/exclusive/v1/bakara-drunk-lecture.webp','streak',threshold,'{"es":"Bakara · El sermón","en":"Bakara · The lecture","fr":"Bakara · La leçon","pt":"Bakara · O sermão"}'::jsonb from public.exclusive_rewards where slug='bakara_drunk_lecture' on conflict do nothing;
insert into public.cosmetic_items(id,kind,appearance_slug,asset_path,unlock_source,threshold,name_i18n)select 'bakara_drunk_lecture_banner','banner','bakara_drunk_lecture','/banners/exclusive/v1/bakara-drunk-lecture.webp','streak',threshold,'{"es":"Bakara · El sermón","en":"Bakara · The lecture","fr":"Bakara · La leçon","pt":"Bakara · O sermão"}'::jsonb from public.exclusive_rewards where slug='bakara_drunk_lecture' on conflict do nothing;
insert into public.cosmetic_items(id,kind,appearance_slug,asset_path,unlock_source,threshold,name_i18n)select 'djaul_avatar','avatar','djaul','/avatars/exclusive/v1/djaul.webp','streak',threshold,'{"es":"Djaul","en":"Djaul","fr":"Djaul","pt":"Djaul"}'::jsonb from public.exclusive_rewards where slug='djaul' on conflict do nothing;
insert into public.cosmetic_items(id,kind,appearance_slug,asset_path,unlock_source,threshold,name_i18n)select 'djaul_banner','banner','djaul','/banners/exclusive/v1/djaul.webp','streak',threshold,'{"es":"Djaul","en":"Djaul","fr":"Djaul","pt":"Djaul"}'::jsonb from public.exclusive_rewards where slug='djaul' on conflict do nothing;
insert into public.cosmetic_items(id,kind,appearance_slug,asset_path,unlock_source,threshold,name_i18n)select 'bakara_drunk_toast_avatar','avatar','bakara_drunk_toast','/avatars/exclusive/v1/bakara-drunk-toast.webp','streak',threshold,'{"es":"Bakara · El brindis","en":"Bakara · The toast","fr":"Bakara · Le toast","pt":"Bakara · O brinde"}'::jsonb from public.exclusive_rewards where slug='bakara_drunk_toast' on conflict do nothing;
insert into public.cosmetic_items(id,kind,appearance_slug,asset_path,unlock_source,threshold,name_i18n)select 'bakara_drunk_toast_banner','banner','bakara_drunk_toast','/banners/exclusive/v1/bakara-drunk-toast.webp','streak',threshold,'{"es":"Bakara · El brindis","en":"Bakara · The toast","fr":"Bakara · Le toast","pt":"Bakara · O brinde"}'::jsonb from public.exclusive_rewards where slug='bakara_drunk_toast' on conflict do nothing;
insert into public.cosmetic_items(id,kind,appearance_slug,asset_path,unlock_source,threshold,name_i18n)select 'jiva_avatar','avatar','jiva','/avatars/exclusive/v1/jiva.webp','streak',threshold,'{"es":"Jiva","en":"Jiva","fr":"Jiva","pt":"Jiva"}'::jsonb from public.exclusive_rewards where slug='jiva' on conflict do nothing;
insert into public.cosmetic_items(id,kind,appearance_slug,asset_path,unlock_source,threshold,name_i18n)select 'jiva_banner','banner','jiva','/banners/exclusive/v1/jiva.webp','streak',threshold,'{"es":"Jiva","en":"Jiva","fr":"Jiva","pt":"Jiva"}'::jsonb from public.exclusive_rewards where slug='jiva' on conflict do nothing;
insert into public.cosmetic_items(id,kind,appearance_slug,asset_path,unlock_source,threshold,name_i18n)select 'ogrest_avatar','avatar','ogrest','/avatars/exclusive/v1/ogrest.webp','streak',threshold,'{"es":"Ogrest pequeño","en":"Young Ogrest","fr":"Petit Ogrest","pt":"Ogrest pequeno"}'::jsonb from public.exclusive_rewards where slug='ogrest' on conflict do nothing;
insert into public.cosmetic_items(id,kind,appearance_slug,asset_path,unlock_source,threshold,name_i18n)select 'ogrest_banner','banner','ogrest','/banners/exclusive/v1/ogrest.webp','streak',threshold,'{"es":"Ogrest pequeño","en":"Young Ogrest","fr":"Petit Ogrest","pt":"Ogrest pequeno"}'::jsonb from public.exclusive_rewards where slug='ogrest' on conflict do nothing;
update public.cosmetic_items set name_i18n='{"es":"Kerubim · Navidad 2026","en":"Kerub · Christmas 2026","fr":"Kérubim · Nowel 2026","pt":"Kerubim · Natal 2026"}'::jsonb where appearance_slug='kerubim_nowel_2026';
update public.cosmetic_items set name_i18n='{"es":"Evangelyne · Navidad 2026","en":"Evangelyne · Christmas 2026","fr":"Evangelyne · Noël 2026","pt":"Evangelyne · Natal 2026"}'::jsonb where appearance_slug='evangelyne_nowel_2026';
update public.cosmetic_items set name_i18n='{"es":"Bronce","en":"Bronze","fr":"Bronze","pt":"Bronze"}'::jsonb where id='frame_bronze';
update public.cosmetic_items set name_i18n='{"es":"Plata","en":"Silver","fr":"Argent","pt":"Prata"}'::jsonb where id='frame_silver';
update public.cosmetic_items set name_i18n='{"es":"Oro","en":"Gold","fr":"Or","pt":"Ouro"}'::jsonb where id='frame_gold';
update public.cosmetic_items set name_i18n='{"es":"Ancestral","en":"Ancestral","fr":"Ancestral","pt":"Ancestral"}'::jsonb where id='frame_ancestral';
update public.cosmetic_items set name_i18n='{"es":"Acebo · Navidad 2026","en":"Holly · Christmas 2026","fr":"Houx · Nowel 2026","pt":"Azevinho · Natal 2026"}'::jsonb where id='frame_nowel_2026';
update public.cosmetic_reward_groups set title_i18n='{"es":"Elige un retrato","en":"Choose one portrait","fr":"Choisissez un portrait","pt":"Escolha um retrato"}'::jsonb where event_slug='christmas_2026'and slug='avatar';
update public.cosmetic_reward_groups set title_i18n='{"es":"Elige un banner","en":"Choose one banner","fr":"Choisissez une bannière","pt":"Escolha um banner"}'::jsonb where event_slug='christmas_2026'and slug='banner';
-- Default included group title
update public.cosmetic_reward_groups set title_i18n='{"es":"Incluidas","en":"Included","fr":"Incluses","pt":"Incluídas"}'::jsonb where event_slug='christmas_2026' and slug='included';
notify pgrst,'reload schema';
commit;
