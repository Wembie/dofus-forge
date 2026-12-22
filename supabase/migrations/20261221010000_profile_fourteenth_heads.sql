-- Preserve saved profiles, earlier catalog rows and permissions.
begin;

-- Fourteenth heads with usual outfits; exact bundled paths only.
insert into public.profile_avatar_catalog (path) values
  ('/avatars/classes/v1/cra-look-14-m.webp'),
  ('/avatars/classes/v1/cra-look-14-f.webp'),
  ('/avatars/classes/v1/ecaflip-look-14-m.webp'),
  ('/avatars/classes/v1/ecaflip-look-14-f.webp'),
  ('/avatars/classes/v1/eniripsa-look-14-m.webp'),
  ('/avatars/classes/v1/eniripsa-look-14-f.webp'),
  ('/avatars/classes/v1/enutrof-look-14-m.webp'),
  ('/avatars/classes/v1/enutrof-look-14-f.webp'),
  ('/avatars/classes/v1/eliotrope-look-14-m.webp'),
  ('/avatars/classes/v1/eliotrope-look-14-f.webp'),
  ('/avatars/classes/v1/feca-look-14-m.webp'),
  ('/avatars/classes/v1/feca-look-14-f.webp'),
  ('/avatars/classes/v1/foggernaut-look-14-m.webp'),
  ('/avatars/classes/v1/foggernaut-look-14-f.webp'),
  ('/avatars/classes/v1/forgelance-look-14-m.webp'),
  ('/avatars/classes/v1/forgelance-look-14-f.webp'),
  ('/avatars/classes/v1/huppermage-look-14-m.webp'),
  ('/avatars/classes/v1/huppermage-look-14-f.webp'),
  ('/avatars/classes/v1/iop-look-14-m.webp'),
  ('/avatars/classes/v1/iop-look-14-f.webp'),
  ('/avatars/classes/v1/masqueraider-look-14-m.webp'),
  ('/avatars/classes/v1/masqueraider-look-14-f.webp'),
  ('/avatars/classes/v1/osamodas-look-14-m.webp'),
  ('/avatars/classes/v1/osamodas-look-14-f.webp'),
  ('/avatars/classes/v1/ouginak-look-14-m.webp'),
  ('/avatars/classes/v1/ouginak-look-14-f.webp'),
  ('/avatars/classes/v1/pandawa-look-14-m.webp'),
  ('/avatars/classes/v1/pandawa-look-14-f.webp'),
  ('/avatars/classes/v1/rogue-look-14-m.webp'),
  ('/avatars/classes/v1/rogue-look-14-f.webp'),
  ('/avatars/classes/v1/sacrier-look-14-m.webp'),
  ('/avatars/classes/v1/sacrier-look-14-f.webp'),
  ('/avatars/classes/v1/sadida-look-14-m.webp'),
  ('/avatars/classes/v1/sadida-look-14-f.webp'),
  ('/avatars/classes/v1/sram-look-14-m.webp'),
  ('/avatars/classes/v1/sram-look-14-f.webp'),
  ('/avatars/classes/v1/xelor-look-14-m.webp'),
  ('/avatars/classes/v1/xelor-look-14-f.webp')
on conflict (path) do nothing;

commit;
