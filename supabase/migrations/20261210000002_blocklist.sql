-- Blocklist for user names, group names and star elf names, plus the
-- profile trigger that validates every new account.
-- Keep in sync with js/core/blocklist.js (checked by a unit test).

create table private.blocked_words (word text primary key);

insert into private.blocked_words (word) values
  ('admin'), ('moderator'), ('support'), ('jinglebelt'), ('official'), ('fuck'), ('fick'), ('shit'), 
  ('scheisse'), ('scheise'), ('bitch'), ('cunt'), ('dick'), ('pussy'), ('penis'), ('vagina'), 
  ('whore'), ('hure'), ('slut'), ('nutte'), ('fotze'), ('wichser'), ('arschloch'), ('asshole'), 
  ('bastard'), ('missgeburt'), ('nazi'), ('hitler'), ('siegheil'), ('nigg'), ('neger'), ('kanake'), 
  ('faggot'), ('schwuchtel'), ('retard'), ('spast'), ('mongo'), ('porn'), ('porno'), ('sex'), ('rape'), 
  ('vergewalt'), ('suicide'), ('terror'), ('kkk'), ('kike'), ('hurensohn'), ('opfer'), ('schlampe'), 
  ('idiot'), ('dummkopf'), ('loser');

-- Same normalisation as normaliseForBlocklist() in js/core/names.js:
-- lowercase, fold leetspeak and umlauts, drop everything that is not a-z.
create or replace function public.normalise_name(p text) returns text
language sql immutable set search_path = '' as $$
  select regexp_replace(
    replace(replace(replace(replace(
      translate(lower(p), '01234578@$!', 'oizeastbasi'),
    'ß', 'ss'), 'ä', 'ae'), 'ö', 'oe'), 'ü', 'ue'),
    '[^a-z]', '', 'g')
$$;

create or replace function public.name_allowed(p text) returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (
    select 1 from private.blocked_words w where public.normalise_name(p) like '%' || w.word || '%'
  )
$$;

-- Every new auth user gets a profile. Invalid or offensive names abort the sign-up.
create or replace function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_name text := new.raw_user_meta_data ->> 'username';
begin
  if v_name is null or v_name !~ '^[A-Za-z0-9_]{3,20}$' then
    raise exception 'JB:username_invalid';
  end if;
  if not public.name_allowed(v_name) then
    raise exception 'JB:username_invalid';
  end if;
  if exists (select 1 from public.profiles where lower(username) = lower(v_name)) then
    raise exception 'JB:username_taken';
  end if;
  insert into public.profiles (id, username) values (new.id, v_name);
  return new;
end
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();
