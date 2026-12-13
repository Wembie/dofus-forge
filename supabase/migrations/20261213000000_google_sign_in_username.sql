-- Accounts created through "Sign in with Google" carry no username in their
-- metadata. handle_new_user used the email's local part instead, which made
-- part of the email public and broke the sign-up when it was shorter than
-- username_format's 3 characters (ab@gmail.com). They now get a placeholder
-- built from the account id, and choose their name in the app afterwards.
-- create or replace resets the function's settings, so search_path is set again.
begin;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  requested_username text := new.raw_user_meta_data->>'username';
  base_username       text;
  candidate           text;
  suffix              int := 0;
begin
  if requested_username is not null and requested_username ~ '^[a-z0-9_-]{3,30}$' then
    base_username := requested_username;
  else
    base_username := 'player_' || left(replace(new.id::text, '-', ''), 10);
  end if;
  loop
    candidate := case when suffix = 0 then base_username else base_username || suffix::text end;
    exit when not exists (select 1 from public.profiles where username = candidate);
    suffix := suffix + 1;
  end loop;
  insert into public.profiles(id, username)
  values (new.id, candidate);
  return new;
end;
$$;

commit;
