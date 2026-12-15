-- My QR Studio: immediate 7-day Free Trial for every NEW self-registration.
-- Safe/non-destructive: does not touch qr_pages, storage objects, QR images, or RLS policies.
-- Run this migration ONCE in Supabase SQL Editor.
begin;

alter table public.profiles
  add column if not exists trial_started_at timestamptz,
  add column if not exists access_until timestamptz;

-- Convert any old pending self-registrations to the new immediate-trial rule.
-- Existing approved/unlimited and suspended accounts are left unchanged.
update public.profiles
set status = 'approved',
    trial_started_at = coalesce(trial_started_at, now()),
    access_until = coalesce(access_until, now() + interval '7 days')
where role = 'user' and status = 'pending';

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, display_name, role, status, trial_started_at, access_until)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'display_name', ''),
    'user',
    'approved',
    now(),
    now() + interval '7 days'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute procedure public.handle_new_user();

commit;
