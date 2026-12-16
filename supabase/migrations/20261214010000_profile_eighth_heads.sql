-- Register only the 40 completed eighth-head class portraits.
-- Preserve existing profiles, catalog entries and permissions.
begin;

insert into public.profile_avatar_catalog (path) values
  ('/avatars/classes/v1/cra-look-8-m.webp'),
  ('/avatars/classes/v1/cra-look-8-f.webp'),
  ('/avatars/classes/v1/ecaflip-look-8-m.webp'),
  ('/avatars/classes/v1/ecaflip-look-8-f.webp'),
  ('/avatars/classes/v1/eniripsa-look-8-m.webp'),
  ('/avatars/classes/v1/eniripsa-look-8-f.webp'),
  ('/avatars/classes/v1/enutrof-look-8-m.webp'),
  ('/avatars/classes/v1/enutrof-look-8-f.webp'),
  ('/avatars/classes/v1/eliotrope-look-8-m.webp'),
  ('/avatars/classes/v1/eliotrope-look-8-f.webp'),
  ('/avatars/classes/v1/feca-look-8-m.webp'),
  ('/avatars/classes/v1/feca-look-8-f.webp'),
  ('/avatars/classes/v1/foggernaut-look-8-m.webp'),
  ('/avatars/classes/v1/foggernaut-look-8-f.webp'),
  ('/avatars/classes/v1/forgelance-look-8-m.webp'),
  ('/avatars/classes/v1/forgelance-look-8-f.webp'),
  ('/avatars/classes/v1/huppermage-look-8-m.webp'),
  ('/avatars/classes/v1/huppermage-look-8-f.webp'),
  ('/avatars/classes/v1/iop-look-8-m.webp'),
  ('/avatars/classes/v1/iop-look-8-f.webp'),
  ('/avatars/classes/v1/masqueraider-look-8-m.webp'),
  ('/avatars/classes/v1/masqueraider-look-8-f.webp'),
  ('/avatars/classes/v1/osamodas-look-8-m.webp'),
  ('/avatars/classes/v1/osamodas-look-8-f.webp'),
  ('/avatars/classes/v1/ouginak-look-8-m.webp'),
  ('/avatars/classes/v1/ouginak-look-8-f.webp'),
  ('/avatars/classes/v1/pandawa-look-8-m.webp'),
  ('/avatars/classes/v1/pandawa-look-8-f.webp'),
  ('/avatars/classes/v1/rogue-look-8-m.webp'),
  ('/avatars/classes/v1/rogue-look-8-f.webp'),
  ('/avatars/classes/v1/sacrier-look-8-m.webp'),
  ('/avatars/classes/v1/sacrier-look-8-f.webp'),
  ('/avatars/classes/v1/sadida-look-8-m.webp'),
  ('/avatars/classes/v1/sadida-look-8-f.webp'),
  ('/avatars/classes/v1/sram-look-8-m.webp'),
  ('/avatars/classes/v1/sram-look-8-f.webp'),
  ('/avatars/classes/v1/xelor-look-8-m.webp'),
  ('/avatars/classes/v1/xelor-look-8-f.webp'),
  ('/avatars/classes/v1/bellaphone-look-8-m.webp'),
  ('/avatars/classes/v1/bellaphone-look-8-f.webp')
on conflict (path) do nothing;

commit;
