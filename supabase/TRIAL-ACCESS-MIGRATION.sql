-- My QR Studio: secure trial/access + private QR delivery + QR types.
-- Review and run ONCE in Supabase SQL Editor after existing schema/migrations.
begin;

alter table public.profiles add column if not exists trial_started_at timestamptz, add column if not exists access_until timestamptz;
alter table public.qr_pages add column if not exists qr_type text not null default 'page', add column if not exists destination_url text, add column if not exists page_layout text not null default 'classic';

update public.qr_pages set qr_type='page' where qr_type is null;
do $$ begin
 if not exists(select 1 from pg_constraint where conname='qr_pages_qr_type_check' and conrelid='public.qr_pages'::regclass) then
  alter table public.qr_pages add constraint qr_pages_qr_type_check check(qr_type in ('page','image_only','website'));
 end if;
end $$;
do $$ begin
 if not exists(select 1 from pg_constraint where conname='qr_pages_page_layout_check' and conrelid='public.qr_pages'::regclass) then
  alter table public.qr_pages add constraint qr_pages_page_layout_check check(page_layout in ('classic','elegant','gallery','minimal','poster'));
 end if;
end $$;

-- Existing user accounts get one initial 7-day period only when no expiry exists.
update public.profiles set trial_started_at=coalesce(trial_started_at,now()), access_until=coalesce(access_until,now()+interval '7 days'), status=case when status='pending' then 'approved' else status end where role='user';

create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path=public as $$
begin
 insert into public.profiles(id,display_name,role,status,trial_started_at,access_until)
 values(new.id,coalesce(new.raw_user_meta_data->>'display_name',''),'user','approved',now(),now()+interval '7 days')
 on conflict(id) do nothing;
 return new;
end;$$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute procedure public.handle_new_user();

create or replace function public.is_approved_user() returns boolean language sql stable security definer set search_path=public as $$
 select exists(select 1 from public.profiles where id=auth.uid() and status='approved' and (role='admin' or access_until is null or access_until>now()));
$$;
create or replace function public.is_admin() returns boolean language sql stable security definer set search_path=public as $$
 select exists(select 1 from public.profiles where id=auth.uid() and role='admin' and status='approved');
$$;

alter table public.profiles enable row level security;
alter table public.qr_pages enable row level security;

drop policy if exists "profile read own or admin" on public.profiles;
create policy "profile read own or admin" on public.profiles for select to authenticated using(id=auth.uid() or public.is_admin());
drop policy if exists "user can update own display name" on public.profiles;
create policy "user can update own display name" on public.profiles for update to authenticated using(id=auth.uid() and role='user' and status='approved') with check(id=auth.uid() and role='user' and status='approved');
revoke update on public.profiles from authenticated;
grant update(display_name) on public.profiles to authenticated;

-- No anonymous direct table reads. Public QR delivery goes through Netlify functions,
-- which check the owner's current access before returning any content.
do $$ declare pol record; begin
 for pol in select policyname from pg_policies where schemaname='public' and tablename='qr_pages' loop
  execute format('drop policy if exists %I on public.qr_pages',pol.policyname);
 end loop;
end $$;
create policy "users read own qr pages after expiry" on public.qr_pages for select to authenticated using(owner_id=auth.uid() or public.is_admin());
revoke all on public.qr_pages from anon;
revoke insert,update,delete on public.qr_pages from authenticated;
grant select on public.qr_pages to authenticated;

-- Writes must go through save-qr-page/delete-qr-page Netlify functions so moderation
-- and trial checks cannot be bypassed from browser JavaScript.
drop policy if exists "approved users create own qr pages" on public.qr_pages;
drop policy if exists "active users create own qr pages" on public.qr_pages;
drop policy if exists "approved users update own qr pages" on public.qr_pages;
drop policy if exists "active users update own qr pages" on public.qr_pages;
drop policy if exists "approved users delete own qr pages" on public.qr_pages;
drop policy if exists "active users delete own qr pages" on public.qr_pages;

-- QR images are private. Public display uses short-lived signed URLs after access checks.
update storage.buckets set public=false,file_size_limit=5242880,allowed_mime_types=array['image/jpeg','image/png','image/webp'] where id='qr-images';
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('qr-images','qr-images',false,5242880,array['image/jpeg','image/png','image/webp']) on conflict(id) do update set public=false,file_size_limit=5242880,allowed_mime_types=array['image/jpeg','image/png','image/webp'];
drop policy if exists "users read own images" on storage.objects;
drop policy if exists "users read own private images" on storage.objects;
drop policy if exists "active users upload own images" on storage.objects;
drop policy if exists "approved users upload own images" on storage.objects;
drop policy if exists "users delete own images" on storage.objects;
create policy "users read own private images" on storage.objects for select to authenticated using(bucket_id='qr-images' and (storage.foldername(name))[1]=auth.uid()::text);
-- Inserts/deletes use the service-role server function only; no authenticated write policy.

commit;
