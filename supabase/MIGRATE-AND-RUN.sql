-- My QR Studio migration (run in Supabase SQL Editor after the original schema.sql)
-- Creates profiles for future signups, strengthens admin boundaries and enables public QR images.
create extension if not exists pgcrypto;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  insert into public.profiles(id, display_name, role, status)
  values (new.id, coalesce(new.raw_user_meta_data->>'display_name',''), 'user', 'pending')
  on conflict (id) do nothing;
  return new;
end;
$$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
for each row execute procedure public.handle_new_user();

create or replace function public.is_approved_user()
returns boolean language sql stable security definer set search_path=public
as $$ select exists(select 1 from public.profiles where id=auth.uid() and status='approved'); $$;
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path=public
as $$ select exists(select 1 from public.profiles where id=auth.uid() and role='admin' and status='approved'); $$;

alter table public.profiles enable row level security;
alter table public.qr_pages enable row level security;

drop policy if exists "profile read own or admin" on public.profiles;
create policy "profile read own or admin" on public.profiles for select to authenticated
using (id=auth.uid() or public.is_admin());
drop policy if exists "user can update own display name" on public.profiles;
create policy "user can update own display name" on public.profiles for update to authenticated
using (id=auth.uid() and role='user' and status='approved')
with check (id=auth.uid() and role='user' and status='approved');
-- No client-side profile insert/delete/update of role or status. Admin moderation uses a server function.

drop policy if exists "approved users read own qr pages" on public.qr_pages;
create policy "approved users read own qr pages" on public.qr_pages for select to authenticated
using (owner_id=auth.uid() and public.is_approved_user());
drop policy if exists "public can read published qr pages" on public.qr_pages;
create policy "public can read published qr pages" on public.qr_pages for select to anon, authenticated
using (is_published=true);
drop policy if exists "admin can read all qr pages" on public.qr_pages;
create policy "admin can read all qr pages" on public.qr_pages for select to authenticated
using (public.is_admin());
drop policy if exists "approved users create own qr pages" on public.qr_pages;
create policy "approved users create own qr pages" on public.qr_pages for insert to authenticated
with check (owner_id=auth.uid() and public.is_approved_user());
drop policy if exists "approved users update own qr pages" on public.qr_pages;
create policy "approved users update own qr pages" on public.qr_pages for update to authenticated
using (owner_id=auth.uid() and public.is_approved_user())
with check (owner_id=auth.uid() and public.is_approved_user());
drop policy if exists "approved users delete own qr pages" on public.qr_pages;
create policy "approved users delete own qr pages" on public.qr_pages for delete to authenticated
using (owner_id=auth.uid() and public.is_approved_user());

-- QR images must be publicly viewable by anyone scanning a public QR page.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('qr-images','qr-images',true,5242880,array['image/jpeg','image/png','image/webp'])
on conflict(id) do update set public=true, file_size_limit=5242880, allowed_mime_types=array['image/jpeg','image/png','image/webp'];
drop policy if exists "approved users upload own images" on storage.objects;
create policy "approved users upload own images" on storage.objects for insert to authenticated
with check(bucket_id='qr-images' and (storage.foldername(name))[1]=auth.uid()::text and public.is_approved_user());
drop policy if exists "users delete own images" on storage.objects;
create policy "users delete own images" on storage.objects for delete to authenticated
using(bucket_id='qr-images' and (storage.foldername(name))[1]=auth.uid()::text and public.is_approved_user());

-- Ensure current Admin row remains approved; the owner should verify their own UUID.
-- update public.profiles set role='admin', status='approved' where id='YOUR-ADMIN-UUID';
