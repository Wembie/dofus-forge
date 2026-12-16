-- Complete the game-reference class sets without replacing any claim receipt.
begin;

insert into public.exclusive_rewards(slug,threshold,sort_order,unlock_source) values
 ('main_forgelance',null,117,'event'),
 ('main_huppermage',null,118,'event'),
 ('main_bellaphone',null,119,'event')
on conflict(slug) do nothing;

insert into public.cosmetic_items(id,kind,appearance_slug,asset_path,unlock_source,threshold,name_i18n,frame_outset) values
 ('main_forgelance_avatar','avatar','main_forgelance','/avatars/exclusive/v1/main-forgelance.webp','event',null,'{"es":"Forjalanza · Manifestación","en":"Forgelance · Manifestation","fr":"Forgelance · Manifestation","pt":"Forjalança · Manifestação"}'::jsonb,10),
 ('main_forgelance_banner','banner','main_forgelance','/banners/exclusive/v1/main-forgelance.webp','event',null,'{"es":"Forjalanza · Escenario","en":"Forgelance · Scenery","fr":"Forgelance · Décor","pt":"Forjalança · Cenário"}'::jsonb,10),
 ('main_forgelance_frame','frame',null,'/frames/v1/frame-main-forgelance.svg','event',null,'{"es":"Forjalanza · Marco de clase","en":"Forgelance · Class frame","fr":"Forgelance · Cadre de classe","pt":"Forjalança · Moldura de classe"}'::jsonb,10),
 ('main_huppermage_avatar','avatar','main_huppermage','/avatars/exclusive/v1/main-huppermage.webp','event',null,'{"es":"Hipermago · Manifestación","en":"Huppermage · Manifestation","fr":"Huppermage · Manifestation","pt":"Huppermago · Manifestação"}'::jsonb,10),
 ('main_huppermage_banner','banner','main_huppermage','/banners/exclusive/v1/main-huppermage.webp','event',null,'{"es":"Hipermago · Escenario","en":"Huppermage · Scenery","fr":"Huppermage · Décor","pt":"Huppermago · Cenário"}'::jsonb,10),
 ('main_huppermage_frame','frame',null,'/frames/v1/frame-main-huppermage.svg','event',null,'{"es":"Hipermago · Marco de clase","en":"Huppermage · Class frame","fr":"Huppermage · Cadre de classe","pt":"Huppermago · Moldura de classe"}'::jsonb,10),
 ('main_bellaphone_avatar','avatar','main_bellaphone','/avatars/exclusive/v1/main-bellaphone.webp','event',null,'{"es":"Belíade · Manifestación","en":"Bellaphone · Manifestation","fr":"Bellaphone · Manifestation","pt":"Beléfone · Manifestação"}'::jsonb,10),
 ('main_bellaphone_banner','banner','main_bellaphone','/banners/exclusive/v1/main-bellaphone.webp','event',null,'{"es":"Belíade · Escenario","en":"Bellaphone · Scenery","fr":"Bellaphone · Décor","pt":"Beléfone · Cenário"}'::jsonb,10),
 ('main_bellaphone_frame','frame',null,'/frames/v1/frame-main-bellaphone.svg','event',null,'{"es":"Belíade · Marco de clase","en":"Bellaphone · Class frame","fr":"Bellaphone · Cadre de classe","pt":"Beléfone · Moldura de classe"}'::jsonb,10)
on conflict(id) do nothing;

do $expand_main$
declare
 v_class text;
 v_before jsonb;
 v_titles jsonb := '{"forgelance":{"en":"Forgelance","es":"Forjalanza","fr":"Forgelance","pt":"Forjalança"},"huppermage":{"en":"Huppermage","es":"Hipermago","fr":"Huppermage","pt":"Huppermago"},"bellaphone":{"en":"Bellaphone","es":"Belíade","fr":"Bellaphone","pt":"Beléfone"}}'::jsonb;
 v_descriptions jsonb := '{"forgelance":{"es":"Inspirado en la lanza de la referencia del juego.","en":"Inspired by the lance in the game reference.","fr":"Inspiré de la lance de la référence du jeu.","pt":"Inspirado na lança da referência do jogo."},"huppermage":{"es":"Inspirado en el núcleo cósmico de la referencia del juego.","en":"Inspired by the cosmic core in the game reference.","fr":"Inspiré du noyau cosmique de la référence du jeu.","pt":"Inspirado no núcleo cósmico da referência do jogo."},"bellaphone":{"es":"Inspirado en el espíritu dracónico de la referencia del juego.","en":"Inspired by the draconic spirit in the game reference.","fr":"Inspiré de l’esprit draconique de la référence du jeu.","pt":"Inspirado no espírito dracônico da referência do jogo."}}'::jsonb;
 v_previous_descriptions jsonb := '{"forgelance":{"es":"Sin dios propio. Su tradición sigue la Lanza Original; dejamos su conjunto en espera.","en":"No patron god of its own. Its tradition follows the Original Lance; its set stays on hold.","fr":"Sans dieu propre. Sa tradition suit la Lance Originelle ; son ensemble reste en attente.","pt":"Sem deus próprio. Sua tradição segue a Lança Original; o conjunto fica em espera."},"huppermage":{"es":"Su devoción es la Balanza Krósmica, una fuerza sin forma divina propia. Sin conjunto por ahora.","en":"Its devotion is the Krosmic Balance, a force without its own divine figure. No set for now.","fr":"Sa dévotion va à la Balance Krosmique, une force sans figure divine propre. Aucun ensemble pour le moment.","pt":"Sua devoção é a Balança Krosmica, uma força sem figura divina própria. Sem conjunto por enquanto."},"bellaphone":{"es":"Su devoción está ligada a los dragones primordiales. Dejamos su conjunto en espera.","en":"Its devotion is tied to the Primordial Dragons. Its set stays on hold.","fr":"Sa dévotion est liée aux dragons primordiaux. Son ensemble reste en attente.","pt":"Sua devoção está ligada aos dragões primordiais. O conjunto fica em espera."}}'::jsonb;
begin
 perform pg_advisory_xact_lock(hashtextextended('cosmetic_event:choose_your_main',0));
 perform 1 from public.cosmetic_events where slug='choose_your_main' for update;
 if not found then raise exception 'CHOOSE_YOUR_MAIN_REQUIRED';end if;
 v_before:=public.cosmetic_bundles_json('choose_your_main','main');
 foreach v_class in array array['forgelance','huppermage','bellaphone'] loop
  if exists(select 1 from public.cosmetic_bundle_items where event_slug='choose_your_main' and group_slug='main' and bundle_slug=v_class
   and cosmetic_id not in ('main_'||v_class||'_avatar','main_'||v_class||'_banner','main_'||v_class||'_frame')) then
   raise exception 'CHOOSE_YOUR_MAIN_SET_CONFLICT';
  end if;
  insert into public.cosmetic_reward_bundles(event_slug,group_slug,slug,title_i18n,description_i18n,available,sort_order)
  values('choose_your_main','main',v_class,v_titles->v_class,v_descriptions->v_class,true,
   case v_class when 'forgelance' then 17 when 'huppermage' then 18 else 19 end)
  on conflict(event_slug,group_slug,slug) do update set
   available=true,
   description_i18n=case when cosmetic_reward_bundles.description_i18n=v_previous_descriptions->v_class then v_descriptions->v_class else cosmetic_reward_bundles.description_i18n end
  where not cosmetic_reward_bundles.available and not exists(select 1 from public.cosmetic_bundle_items i
   where i.event_slug='choose_your_main' and i.group_slug='main' and i.bundle_slug=v_class);
  insert into public.cosmetic_event_rewards(event_slug,cosmetic_id,group_slug,selection_mode)
  select 'choose_your_main','main_'||v_class||'_'||kind,'main','choice'
  from unnest(array['avatar','banner','frame'])kind on conflict do nothing;
  insert into public.cosmetic_bundle_items(event_slug,group_slug,bundle_slug,cosmetic_id)
  select 'choose_your_main','main',v_class,'main_'||v_class||'_'||kind
  from unnest(array['avatar','banner','frame'])kind on conflict do nothing;
 end loop;
 if v_before is distinct from public.cosmetic_bundles_json('choose_your_main','main') then
  update public.cosmetic_events set revision=revision+1,updated_at=clock_timestamp() where slug='choose_your_main';
 end if;
end;
$expand_main$;

-- Replace only prior shipped labels, preserving administrator-customized names.
update public.cosmetic_items set name_i18n='{"es":"Tymador · Divinidad","en":"Rogue · Divinity","fr":"Roublard · Divinité","pt":"Ladino · Divindade"}'::jsonb where id='main_rogue_avatar' and name_i18n in ('{"es":"Dralbour · Divinidad","en":"Dralbour · Divinity","fr":"Dralbour · Divinité","pt":"Dralbour · Divindade"}'::jsonb,'{}'::jsonb);
update public.cosmetic_items set name_i18n='{"es":"Tymador · Santuario","en":"Rogue · Sanctuary","fr":"Roublard · Sanctuaire","pt":"Ladino · Santuário"}'::jsonb where id='main_rogue_banner' and name_i18n in ('{"es":"Dralbour · Santuario","en":"Dralbour · Sanctuary","fr":"Dralbour · Sanctuaire","pt":"Dralbour · Santuário"}'::jsonb,'{}'::jsonb);
update public.cosmetic_items set name_i18n='{"es":"Tymador · Marco divino","en":"Rogue · Divine frame","fr":"Roublard · Cadre divin","pt":"Ladino · Moldura divina"}'::jsonb where id='main_rogue_frame' and name_i18n in ('{"es":"Dralbour · Marco divino","en":"Dralbour · Divine frame","fr":"Dralbour · Cadre divin","pt":"Dralbour · Moldura divina"}'::jsonb,'{}'::jsonb);
update public.cosmetic_items set name_i18n='{"es":"Zobal · Divinidad","en":"Masqueraider · Divinity","fr":"Zobal · Divinité","pt":"Zobal · Divindade"}'::jsonb where id='main_masqueraider_avatar' and name_i18n in ('{"es":"Sadida · Máscaras · Divinidad","en":"Sadida · Masks · Divinity","fr":"Sadida · Masques · Divinité","pt":"Sadida · Máscaras · Divindade"}'::jsonb,'{}'::jsonb);
update public.cosmetic_items set name_i18n='{"es":"Zobal · Santuario","en":"Masqueraider · Sanctuary","fr":"Zobal · Sanctuaire","pt":"Zobal · Santuário"}'::jsonb where id='main_masqueraider_banner' and name_i18n in ('{"es":"Sadida · Máscaras · Santuario","en":"Sadida · Masks · Sanctuary","fr":"Sadida · Masques · Sanctuaire","pt":"Sadida · Máscaras · Santuário"}'::jsonb,'{}'::jsonb);
update public.cosmetic_items set name_i18n='{"es":"Zobal · Marco divino","en":"Masqueraider · Divine frame","fr":"Zobal · Cadre divin","pt":"Zobal · Moldura divina"}'::jsonb where id='main_masqueraider_frame' and name_i18n in ('{"es":"Sadida · Máscaras · Marco divino","en":"Sadida · Masks · Divine frame","fr":"Sadida · Masques · Cadre divin","pt":"Sadida · Máscaras · Moldura divina"}'::jsonb,'{}'::jsonb);
update public.cosmetic_items set name_i18n='{"es":"Selotrop · Divinidad","en":"Eliotrope · Divinity","fr":"Eliotrope · Divinité","pt":"Eliotrope · Divindade"}'::jsonb where id='main_eliotrope_avatar' and name_i18n in ('{"es":"Rey Dios · Divinidad","en":"God-King · Divinity","fr":"Roi-Dieu · Divinité","pt":"Rei-Deus · Divindade"}'::jsonb,'{}'::jsonb);
update public.cosmetic_items set name_i18n='{"es":"Selotrop · Santuario","en":"Eliotrope · Sanctuary","fr":"Eliotrope · Sanctuaire","pt":"Eliotrope · Santuário"}'::jsonb where id='main_eliotrope_banner' and name_i18n in ('{"es":"Rey Dios · Santuario","en":"God-King · Sanctuary","fr":"Roi-Dieu · Sanctuaire","pt":"Rei-Deus · Santuário"}'::jsonb,'{}'::jsonb);
update public.cosmetic_items set name_i18n='{"es":"Selotrop · Marco divino","en":"Eliotrope · Divine frame","fr":"Eliotrope · Cadre divin","pt":"Eliotrope · Moldura divina"}'::jsonb where id='main_eliotrope_frame' and name_i18n in ('{"es":"Rey Dios · Marco divino","en":"God-King · Divine frame","fr":"Roi-Dieu · Cadre divin","pt":"Rei-Deus · Moldura divina"}'::jsonb,'{}'::jsonb);

notify pgrst,'reload schema';
commit;
