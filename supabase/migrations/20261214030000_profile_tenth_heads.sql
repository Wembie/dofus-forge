-- Register only the 40 completed tenth-head class portraits.
-- Preserve existing profiles, catalog entries and permissions.
begin;

insert into public.profile_avatar_catalog (path) values
  ('/avatars/classes/v1/cra-look-10-m.webp'),
  ('/avatars/classes/v1/cra-look-10-f.webp'),
  ('/avatars/classes/v1/ecaflip-look-10-m.webp'),
  ('/avatars/classes/v1/ecaflip-look-10-f.webp'),
  ('/avatars/classes/v1/eniripsa-look-10-m.webp'),
  ('/avatars/classes/v1/eniripsa-look-10-f.webp'),
  ('/avatars/classes/v1/enutrof-look-10-m.webp'),
  ('/avatars/classes/v1/enutrof-look-10-f.webp'),
  ('/avatars/classes/v1/eliotrope-look-10-m.webp'),
  ('/avatars/classes/v1/eliotrope-look-10-f.webp'),
  ('/avatars/classes/v1/feca-look-10-m.webp'),
  ('/avatars/classes/v1/feca-look-10-f.webp'),
  ('/avatars/classes/v1/foggernaut-look-10-m.webp'),
  ('/avatars/classes/v1/foggernaut-look-10-f.webp'),
  ('/avatars/classes/v1/forgelance-look-10-m.webp'),
  ('/avatars/classes/v1/forgelance-look-10-f.webp'),
  ('/avatars/classes/v1/huppermage-look-10-m.webp'),
  ('/avatars/classes/v1/huppermage-look-10-f.webp'),
  ('/avatars/classes/v1/iop-look-10-m.webp'),
  ('/avatars/classes/v1/iop-look-10-f.webp'),
  ('/avatars/classes/v1/masqueraider-look-10-m.webp'),
  ('/avatars/classes/v1/masqueraider-look-10-f.webp'),
  ('/avatars/classes/v1/osamodas-look-10-m.webp'),
  ('/avatars/classes/v1/osamodas-look-10-f.webp'),
  ('/avatars/classes/v1/ouginak-look-10-m.webp'),
  ('/avatars/classes/v1/ouginak-look-10-f.webp'),
  ('/avatars/classes/v1/pandawa-look-10-m.webp'),
  ('/avatars/classes/v1/pandawa-look-10-f.webp'),
  ('/avatars/classes/v1/rogue-look-10-m.webp'),
  ('/avatars/classes/v1/rogue-look-10-f.webp'),
  ('/avatars/classes/v1/sacrier-look-10-m.webp'),
  ('/avatars/classes/v1/sacrier-look-10-f.webp'),
  ('/avatars/classes/v1/sadida-look-10-m.webp'),
  ('/avatars/classes/v1/sadida-look-10-f.webp'),
  ('/avatars/classes/v1/sram-look-10-m.webp'),
  ('/avatars/classes/v1/sram-look-10-f.webp'),
  ('/avatars/classes/v1/xelor-look-10-m.webp'),
  ('/avatars/classes/v1/xelor-look-10-f.webp'),
  ('/avatars/classes/v1/bellaphone-look-10-m.webp'),
  ('/avatars/classes/v1/bellaphone-look-10-f.webp')
on conflict (path) do nothing;

commit;
