-- Preserve saved profiles, earlier catalog entries and permissions.
begin;

-- Twelfth heads with usual outfits; exact bundled paths only.
insert into public.profile_avatar_catalog (path) values
  ('/avatars/classes/v1/cra-look-12-m.webp'),
  ('/avatars/classes/v1/cra-look-12-f.webp'),
  ('/avatars/classes/v1/ecaflip-look-12-m.webp'),
  ('/avatars/classes/v1/ecaflip-look-12-f.webp'),
  ('/avatars/classes/v1/eniripsa-look-12-m.webp'),
  ('/avatars/classes/v1/eniripsa-look-12-f.webp'),
  ('/avatars/classes/v1/enutrof-look-12-m.webp'),
  ('/avatars/classes/v1/enutrof-look-12-f.webp'),
  ('/avatars/classes/v1/eliotrope-look-12-m.webp'),
  ('/avatars/classes/v1/eliotrope-look-12-f.webp'),
  ('/avatars/classes/v1/feca-look-12-m.webp'),
  ('/avatars/classes/v1/feca-look-12-f.webp'),
  ('/avatars/classes/v1/foggernaut-look-12-m.webp'),
  ('/avatars/classes/v1/foggernaut-look-12-f.webp'),
  ('/avatars/classes/v1/forgelance-look-12-m.webp'),
  ('/avatars/classes/v1/forgelance-look-12-f.webp'),
  ('/avatars/classes/v1/huppermage-look-12-m.webp'),
  ('/avatars/classes/v1/huppermage-look-12-f.webp'),
  ('/avatars/classes/v1/iop-look-12-m.webp'),
  ('/avatars/classes/v1/iop-look-12-f.webp'),
  ('/avatars/classes/v1/masqueraider-look-12-m.webp'),
  ('/avatars/classes/v1/masqueraider-look-12-f.webp'),
  ('/avatars/classes/v1/osamodas-look-12-m.webp'),
  ('/avatars/classes/v1/osamodas-look-12-f.webp'),
  ('/avatars/classes/v1/ouginak-look-12-m.webp'),
  ('/avatars/classes/v1/ouginak-look-12-f.webp'),
  ('/avatars/classes/v1/pandawa-look-12-m.webp'),
  ('/avatars/classes/v1/pandawa-look-12-f.webp'),
  ('/avatars/classes/v1/rogue-look-12-m.webp'),
  ('/avatars/classes/v1/rogue-look-12-f.webp'),
  ('/avatars/classes/v1/sacrier-look-12-m.webp'),
  ('/avatars/classes/v1/sacrier-look-12-f.webp'),
  ('/avatars/classes/v1/sadida-look-12-m.webp'),
  ('/avatars/classes/v1/sadida-look-12-f.webp'),
  ('/avatars/classes/v1/sram-look-12-m.webp'),
  ('/avatars/classes/v1/sram-look-12-f.webp'),
  ('/avatars/classes/v1/xelor-look-12-m.webp'),
  ('/avatars/classes/v1/xelor-look-12-f.webp')
on conflict (path) do nothing;

commit;
