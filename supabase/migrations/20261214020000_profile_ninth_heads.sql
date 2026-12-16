-- Register only the 40 completed ninth-head class portraits.
-- Preserve existing profiles, catalog entries and permissions.
begin;

insert into public.profile_avatar_catalog (path) values
  ('/avatars/classes/v1/cra-look-9-m.webp'),
  ('/avatars/classes/v1/cra-look-9-f.webp'),
  ('/avatars/classes/v1/ecaflip-look-9-m.webp'),
  ('/avatars/classes/v1/ecaflip-look-9-f.webp'),
  ('/avatars/classes/v1/eniripsa-look-9-m.webp'),
  ('/avatars/classes/v1/eniripsa-look-9-f.webp'),
  ('/avatars/classes/v1/enutrof-look-9-m.webp'),
  ('/avatars/classes/v1/enutrof-look-9-f.webp'),
  ('/avatars/classes/v1/eliotrope-look-9-m.webp'),
  ('/avatars/classes/v1/eliotrope-look-9-f.webp'),
  ('/avatars/classes/v1/feca-look-9-m.webp'),
  ('/avatars/classes/v1/feca-look-9-f.webp'),
  ('/avatars/classes/v1/foggernaut-look-9-m.webp'),
  ('/avatars/classes/v1/foggernaut-look-9-f.webp'),
  ('/avatars/classes/v1/forgelance-look-9-m.webp'),
  ('/avatars/classes/v1/forgelance-look-9-f.webp'),
  ('/avatars/classes/v1/huppermage-look-9-m.webp'),
  ('/avatars/classes/v1/huppermage-look-9-f.webp'),
  ('/avatars/classes/v1/iop-look-9-m.webp'),
  ('/avatars/classes/v1/iop-look-9-f.webp'),
  ('/avatars/classes/v1/masqueraider-look-9-m.webp'),
  ('/avatars/classes/v1/masqueraider-look-9-f.webp'),
  ('/avatars/classes/v1/osamodas-look-9-m.webp'),
  ('/avatars/classes/v1/osamodas-look-9-f.webp'),
  ('/avatars/classes/v1/ouginak-look-9-m.webp'),
  ('/avatars/classes/v1/ouginak-look-9-f.webp'),
  ('/avatars/classes/v1/pandawa-look-9-m.webp'),
  ('/avatars/classes/v1/pandawa-look-9-f.webp'),
  ('/avatars/classes/v1/rogue-look-9-m.webp'),
  ('/avatars/classes/v1/rogue-look-9-f.webp'),
  ('/avatars/classes/v1/sacrier-look-9-m.webp'),
  ('/avatars/classes/v1/sacrier-look-9-f.webp'),
  ('/avatars/classes/v1/sadida-look-9-m.webp'),
  ('/avatars/classes/v1/sadida-look-9-f.webp'),
  ('/avatars/classes/v1/sram-look-9-m.webp'),
  ('/avatars/classes/v1/sram-look-9-f.webp'),
  ('/avatars/classes/v1/xelor-look-9-m.webp'),
  ('/avatars/classes/v1/xelor-look-9-f.webp'),
  ('/avatars/classes/v1/bellaphone-look-9-m.webp'),
  ('/avatars/classes/v1/bellaphone-look-9-f.webp')
on conflict (path) do nothing;

commit;
