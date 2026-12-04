-- Terms + Privacy Policy acceptance (server/legal.js): which document version each account
-- accepted, when, and when they confirmed they are 18 or older (Terms §4, §40).
-- Only the API (service connection) writes these columns. Users can read their own profile row
-- (existing RLS self policy) but have no UPDATE grant on these columns, and the profile guard
-- trigger below refuses changes from the authenticated / anon roles anyway.

alter table public.profiles
  add column if not exists legal_accepted_version text check (legal_accepted_version is null or length(legal_accepted_version) between 1 and 40),
  add column if not exists legal_accepted_at timestamptz,
  add column if not exists age_confirmed_at timestamptz;

-- Belt and braces: a signed-in user must never be able to mark their own acceptance directly.
revoke update (legal_accepted_version, legal_accepted_at, age_confirmed_at) on public.profiles from anon, authenticated;

create or replace function public.guard_profile_legal_columns()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('anon', 'authenticated') and (
    new.legal_accepted_version is distinct from old.legal_accepted_version or
    new.legal_accepted_at is distinct from old.legal_accepted_at or
    new.age_confirmed_at is distinct from old.age_confirmed_at
  ) then
    raise exception 'legal acceptance is recorded by the AID server only' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_guard_legal_columns on public.profiles;
create trigger profiles_guard_legal_columns
  before update on public.profiles
  for each row execute function public.guard_profile_legal_columns();
