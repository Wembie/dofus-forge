-- Register Bellaphone male/female portraits for heads 1 through 7.
-- Keep existing profiles and catalog permissions unchanged.
begin;

insert into public.profile_avatar_catalog (path) values
  ('/avatars/classes/v1/bellaphone-m.webp'),
  ('/avatars/classes/v1/bellaphone-f.webp'),
  ('/avatars/classes/v1/bellaphone-look-2-m.webp'),
  ('/avatars/classes/v1/bellaphone-look-2-f.webp'),
  ('/avatars/classes/v1/bellaphone-look-3-m.webp'),
  ('/avatars/classes/v1/bellaphone-look-3-f.webp'),
  ('/avatars/classes/v1/bellaphone-look-4-m.webp'),
  ('/avatars/classes/v1/bellaphone-look-4-f.webp'),
  ('/avatars/classes/v1/bellaphone-look-5-m.webp'),
  ('/avatars/classes/v1/bellaphone-look-5-f.webp'),
  ('/avatars/classes/v1/bellaphone-look-6-m.webp'),
  ('/avatars/classes/v1/bellaphone-look-6-f.webp'),
  ('/avatars/classes/v1/bellaphone-look-7-m.webp'),
  ('/avatars/classes/v1/bellaphone-look-7-f.webp')
on conflict (path) do nothing;

commit;
