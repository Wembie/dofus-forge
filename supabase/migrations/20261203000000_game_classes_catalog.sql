begin;

create table if not exists public.game_classes (
  slug text primary key check (slug ~ '^[a-z][a-z0-9]*(-[a-z0-9]+)*$' and length(slug) <= 64),
  breed_id integer not null unique check (breed_id between 1 and 9999)
);
grant all on public.game_classes to service_role;
alter table game_classes enable row level security;
revoke all on game_classes from anon, authenticated;
grant select on game_classes to anon, authenticated;
drop policy if exists game_classes_read on game_classes;
create policy game_classes_read on game_classes for select using (true);
insert into game_classes (slug, breed_id) values
  ('cra', 9), ('ecaflip', 6), ('eniripsa', 7), ('enutrof', 3), ('eliotrope', 16),
  ('feca', 1), ('foggernaut', 15), ('forgelance', 20), ('huppermage', 17), ('iop', 8),
  ('masqueraider', 14), ('osamodas', 2), ('ouginak', 18), ('pandawa', 12),
  ('rogue', 13), ('sacrier', 11), ('sadida', 10), ('sram', 4), ('xelor', 5)
on conflict (slug) do nothing;

alter table builds drop constraint if exists builds_class_slug_check;
alter table builds drop constraint if exists builds_class_slug_fkey;
alter table builds add constraint builds_class_slug_fkey foreign key (class_slug) references game_classes(slug);

commit;
