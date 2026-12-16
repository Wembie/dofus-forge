begin;

alter table public.cosmetic_events alter column ends_at drop not null;
alter table public.cosmetic_events add column hide_after_claim boolean not null default false;

create or replace function public.cosmetic_event_state(p_start timestamptz,p_end timestamptz,p_now timestamptz)
returns text language sql immutable set search_path=public as $$
 select case when p_now<p_start then 'scheduled' when p_end is null or p_now<p_end then 'active' else 'ended' end;
$$;

create or replace function public.get_cosmetic_events() returns jsonb
language sql volatile security definer set search_path=public as $$
 with clock as materialized(select clock_timestamp() as server_now)
 select coalesce(jsonb_agg(jsonb_build_object('slug',e.slug,'title_key',e.title_key,'title_i18n',e.title_i18n,
 'description_i18n',e.description_i18n,'starts_at',e.starts_at,'ends_at',e.ends_at,'server_now',clock.server_now,
 'state',cosmetic_event_state(e.starts_at,e.ends_at,clock.server_now),'popup_mode',e.popup_mode,'hide_after_claim',e.hide_after_claim,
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

create or replace function public.admin_save_cosmetic_event(p_document jsonb) returns jsonb
language plpgsql security definer set search_path=public as $$
declare v_actor uuid:=require_cosmetic_admin();v_old cosmetic_events;v_slug text:=p_document->>'slug';v_group jsonb;v_index integer:=0;v_item text;
 v_old_rules jsonb;v_new_rules jsonb;v_start timestamptz;v_end timestamptz;v_exists boolean;
begin
 if v_slug is null or v_slug!~'^[a-z][a-z0-9_]{0,59}$' or not cosmetic_localized_valid(p_document->'title',120,true)
 or not cosmetic_localized_valid(p_document->'description',2000,false) or coalesce(p_document->>'status','') not in ('draft','published','paused','archived')
 or coalesce(p_document->>'popup_mode','') not in ('auto','manual','none') or coalesce(p_document->>'audience','') not in ('everyone','selected') then raise exception 'COSMETIC_EVENT_INVALID';end if;
 v_start:=(p_document->>'starts_at')::timestamptz;v_end:=(p_document->>'ends_at')::timestamptz;
 if v_start is null or not isfinite(v_start) or (v_end is not null and (not isfinite(v_end) or v_end<=v_start)) then raise exception 'COSMETIC_EVENT_INVALID';end if;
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
