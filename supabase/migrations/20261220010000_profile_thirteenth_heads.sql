-- Preserve saved profiles, earlier catalog entries and permissions.
begin;

-- Thirteenth heads with usual outfits; exact bundled paths only.
insert into public.profile_avatar_catalog (path) values
  ('/avatars/classes/v1/cra-look-13-m.webp'),
  ('/avatars/classes/v1/cra-look-13-f.webp'),
  ('/avatars/classes/v1/ecaflip-look-13-m.webp'),
  ('/avatars/classes/v1/ecaflip-look-13-f.webp'),
  ('/avatars/classes/v1/eniripsa-look-13-m.webp'),
  ('/avatars/classes/v1/eniripsa-look-13-f.webp'),
  ('/avatars/classes/v1/enutrof-look-13-m.webp'),
  ('/avatars/classes/v1/enutrof-look-13-f.webp'),
  ('/avatars/classes/v1/eliotrope-look-13-m.webp'),
  ('/avatars/classes/v1/eliotrope-look-13-f.webp'),
  ('/avatars/classes/v1/feca-look-13-m.webp'),
  ('/avatars/classes/v1/feca-look-13-f.webp'),
  ('/avatars/classes/v1/foggernaut-look-13-m.webp'),
  ('/avatars/classes/v1/foggernaut-look-13-f.webp'),
  ('/avatars/classes/v1/forgelance-look-13-m.webp'),
  ('/avatars/classes/v1/forgelance-look-13-f.webp'),
  ('/avatars/classes/v1/huppermage-look-13-m.webp'),
  ('/avatars/classes/v1/huppermage-look-13-f.webp'),
  ('/avatars/classes/v1/iop-look-13-m.webp'),
  ('/avatars/classes/v1/iop-look-13-f.webp'),
  ('/avatars/classes/v1/masqueraider-look-13-m.webp'),
  ('/avatars/classes/v1/masqueraider-look-13-f.webp'),
  ('/avatars/classes/v1/osamodas-look-13-m.webp'),
  ('/avatars/classes/v1/osamodas-look-13-f.webp'),
  ('/avatars/classes/v1/ouginak-look-13-m.webp'),
  ('/avatars/classes/v1/ouginak-look-13-f.webp'),
  ('/avatars/classes/v1/pandawa-look-13-m.webp'),
  ('/avatars/classes/v1/pandawa-look-13-f.webp'),
  ('/avatars/classes/v1/rogue-look-13-m.webp'),
  ('/avatars/classes/v1/rogue-look-13-f.webp'),
  ('/avatars/classes/v1/sacrier-look-13-m.webp'),
  ('/avatars/classes/v1/sacrier-look-13-f.webp'),
  ('/avatars/classes/v1/sadida-look-13-m.webp'),
  ('/avatars/classes/v1/sadida-look-13-f.webp'),
  ('/avatars/classes/v1/sram-look-13-m.webp'),
  ('/avatars/classes/v1/sram-look-13-f.webp'),
  ('/avatars/classes/v1/xelor-look-13-m.webp'),
  ('/avatars/classes/v1/xelor-look-13-f.webp')
on conflict (path) do nothing;

commit;
