-- Add eleventh heads with usual outfits and twenty client-based landscapes.
-- Insert exact bundled paths only; preserve existing profiles and permissions.
begin;

insert into public.profile_avatar_catalog (path) values
  ('/avatars/classes/v1/cra-look-11-m.webp'),
  ('/avatars/classes/v1/cra-look-11-f.webp'),
  ('/avatars/classes/v1/ecaflip-look-11-m.webp'),
  ('/avatars/classes/v1/ecaflip-look-11-f.webp'),
  ('/avatars/classes/v1/eniripsa-look-11-m.webp'),
  ('/avatars/classes/v1/eniripsa-look-11-f.webp'),
  ('/avatars/classes/v1/enutrof-look-11-m.webp'),
  ('/avatars/classes/v1/enutrof-look-11-f.webp'),
  ('/avatars/classes/v1/eliotrope-look-11-m.webp'),
  ('/avatars/classes/v1/eliotrope-look-11-f.webp'),
  ('/avatars/classes/v1/feca-look-11-m.webp'),
  ('/avatars/classes/v1/feca-look-11-f.webp'),
  ('/avatars/classes/v1/foggernaut-look-11-m.webp'),
  ('/avatars/classes/v1/foggernaut-look-11-f.webp'),
  ('/avatars/classes/v1/forgelance-look-11-m.webp'),
  ('/avatars/classes/v1/forgelance-look-11-f.webp'),
  ('/avatars/classes/v1/huppermage-look-11-m.webp'),
  ('/avatars/classes/v1/huppermage-look-11-f.webp'),
  ('/avatars/classes/v1/iop-look-11-m.webp'),
  ('/avatars/classes/v1/iop-look-11-f.webp'),
  ('/avatars/classes/v1/masqueraider-look-11-m.webp'),
  ('/avatars/classes/v1/masqueraider-look-11-f.webp'),
  ('/avatars/classes/v1/osamodas-look-11-m.webp'),
  ('/avatars/classes/v1/osamodas-look-11-f.webp'),
  ('/avatars/classes/v1/ouginak-look-11-m.webp'),
  ('/avatars/classes/v1/ouginak-look-11-f.webp'),
  ('/avatars/classes/v1/pandawa-look-11-m.webp'),
  ('/avatars/classes/v1/pandawa-look-11-f.webp'),
  ('/avatars/classes/v1/rogue-look-11-m.webp'),
  ('/avatars/classes/v1/rogue-look-11-f.webp'),
  ('/avatars/classes/v1/sacrier-look-11-m.webp'),
  ('/avatars/classes/v1/sacrier-look-11-f.webp'),
  ('/avatars/classes/v1/sadida-look-11-m.webp'),
  ('/avatars/classes/v1/sadida-look-11-f.webp'),
  ('/avatars/classes/v1/sram-look-11-m.webp'),
  ('/avatars/classes/v1/sram-look-11-f.webp'),
  ('/avatars/classes/v1/xelor-look-11-m.webp'),
  ('/avatars/classes/v1/xelor-look-11-f.webp')
on conflict (path) do nothing;

insert into public.profile_banner_catalog (path) values
  ('/banners/locations/v1/royal-gobball-court.webp'),
  ('/banners/locations/v1/royal-tofu-house.webp'),
  ('/banners/locations/v1/sandcastle.webp'),
  ('/banners/locations/v1/soft-oak-clearing.webp'),
  ('/banners/locations/v1/silf-rasboul-gully.webp'),
  ('/banners/locations/v1/otomai-ark.webp'),
  ('/banners/locations/v1/skeunk-hideout.webp'),
  ('/banners/locations/v1/wreck-of-the-hesperus.webp'),
  ('/banners/locations/v1/royal-pingwin-excavation.webp'),
  ('/banners/locations/v1/snowfoux-den.webp'),
  ('/banners/locations/v1/korriander-lair.webp'),
  ('/banners/locations/v1/celestial-bearbarian-anteroom.webp'),
  ('/banners/locations/v1/count-harebourg-dungeon.webp'),
  ('/banners/locations/v1/missiz-freezz-forgefrost.webp'),
  ('/banners/locations/v1/nileza-laboratory.webp'),
  ('/banners/locations/v1/klime-private-suites.webp'),
  ('/banners/locations/v1/sylargh-carrier.webp'),
  ('/banners/locations/v1/king-nidas-palace.webp'),
  ('/banners/locations/v1/vortex-eye.webp'),
  ('/banners/locations/v1/shogun-tofugawa-tomb.webp')
on conflict (path) do nothing;

commit;
