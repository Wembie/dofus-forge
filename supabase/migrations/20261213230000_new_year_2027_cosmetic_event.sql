-- New Year 2027: one portrait, one independent banner and a shared frame.
-- Seed a normal editable campaign without changing existing events or receipts.
begin;

insert into public.exclusive_rewards (slug, threshold, sort_order, unlock_source) values
  ('bakara_new_year_2027', null, 60, 'event'),
  ('tristepin_new_year_2027', null, 61, 'event')
on conflict (slug) do nothing;

insert into public.cosmetic_items (id, kind, appearance_slug, asset_path, unlock_source, threshold, name_i18n, frame_outset) values
  ('bakara_new_year_2027_avatar', 'avatar', 'bakara_new_year_2027', '/avatars/exclusive/v1/bakara-new-year-2027.webp', 'event', null, '{"es":"Bakara · Año Nuevo 2027","en":"Bakara · New Year 2027","fr":"Bakara · Nouvel An 2027","pt":"Bakara · Ano Novo 2027"}'::jsonb, 10),
  ('bakara_new_year_2027_banner', 'banner', 'bakara_new_year_2027', '/banners/exclusive/v1/bakara-new-year-2027.webp', 'event', null, '{"es":"Bakara · Año Nuevo 2027","en":"Bakara · New Year 2027","fr":"Bakara · Nouvel An 2027","pt":"Bakara · Ano Novo 2027"}'::jsonb, 10),
  ('tristepin_new_year_2027_avatar', 'avatar', 'tristepin_new_year_2027', '/avatars/exclusive/v1/tristepin-new-year-2027.webp', 'event', null, '{"es":"Tristepin · Año Nuevo 2027","en":"Percedal · New Year 2027","fr":"Tristepin · Nouvel An 2027","pt":"Tristepin · Ano Novo 2027"}'::jsonb, 10),
  ('tristepin_new_year_2027_banner', 'banner', 'tristepin_new_year_2027', '/banners/exclusive/v1/tristepin-new-year-2027.webp', 'event', null, '{"es":"Tristepin · Año Nuevo 2027","en":"Percedal · New Year 2027","fr":"Tristepin · Nouvel An 2027","pt":"Tristepin · Ano Novo 2027"}'::jsonb, 10),
  ('frame_new_year_2027', 'frame', null, '/frames/v1/frame-new-year-2027.svg', 'event', null, '{"es":"Medianoche · Año Nuevo 2027","en":"Midnight · New Year 2027","fr":"Minuit · Nouvel An 2027","pt":"Meia-noite · Ano Novo 2027"}'::jsonb, 10)
on conflict (id) do nothing;

-- Replaying the seed must also preserve later admin edits to groups or rewards.
do $seed$
declare v_created boolean;
begin
  insert into public.cosmetic_events (slug, title_key, title_i18n, description_i18n, starts_at, ends_at, status, popup_mode, audience, enabled)
  values ('new_year_2027', '', '{"es":"Año Nuevo 2027","en":"New Year 2027","fr":"Nouvel An 2027","pt":"Ano Novo 2027"}'::jsonb, '{"es":"Despide el año con Bakara y Tristepin. Elige un retrato y un banner por separado y recibe el marco Medianoche. Tus recompensas serán tuyas para siempre.","en":"Welcome the new year with Bakara and Percedal. Choose one portrait and one banner independently and receive the Midnight frame. Your rewards are yours to keep.","fr":"Fêtez la nouvelle année avec Bakara et Tristepin. Choisissez séparément un portrait et une bannière et recevez le cadre Minuit. Vos récompenses restent à vous.","pt":"Celebre o Ano Novo com Bakara e Tristepin. Escolha um retrato e um banner separadamente e receba a moldura Meia-noite. Suas recompensas ficam com você para sempre."}'::jsonb, '2026-12-31T00:00:00Z', '2027-01-02T00:00:00Z', 'published', 'auto', 'everyone', true)
  on conflict (slug) do nothing returning true into v_created;

  if v_created then
    insert into public.cosmetic_reward_groups (event_slug, slug, title_i18n, mode, sort_order) values
      ('new_year_2027', 'avatar', '{"es":"Elige un retrato","en":"Choose one portrait","fr":"Choisissez un portrait","pt":"Escolha um retrato"}'::jsonb, 'one', 0),
      ('new_year_2027', 'banner', '{"es":"Elige un banner","en":"Choose one banner","fr":"Choisissez une bannière","pt":"Escolha um banner"}'::jsonb, 'one', 1),
      ('new_year_2027', 'included', '{"es":"Incluido con tu elección","en":"Included with your choice","fr":"Inclus avec votre choix","pt":"Incluído com sua escolha"}'::jsonb, 'all', 2);

    insert into public.cosmetic_event_rewards (event_slug, cosmetic_id, group_slug, selection_mode) values
      ('new_year_2027', 'bakara_new_year_2027_avatar', 'avatar', 'choice'),
      ('new_year_2027', 'tristepin_new_year_2027_avatar', 'avatar', 'choice'),
      ('new_year_2027', 'bakara_new_year_2027_banner', 'banner', 'choice'),
      ('new_year_2027', 'tristepin_new_year_2027_banner', 'banner', 'choice'),
      ('new_year_2027', 'frame_new_year_2027', 'included', 'included');
  end if;
end;
$seed$;

notify pgrst, 'reload schema';
commit;
