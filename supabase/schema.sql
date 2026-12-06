-- My QR Studio: Supabase schema and row-level security
-- Run this in Supabase SQL Editor after creating a new project.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  role text not null default 'user' check (role in ('admin','user')),
  status text not null default 'pending' check (status in ('pending','approved','suspended')),
  created_at timestamptz not null default now()
);

create table if not exists public.qr_pages (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  slug text not null unique default encode(gen_random_bytes(9), 'hex'),
  title text not null default '',
  body text not null default '',
  theme text not null default 'violet',
  qr_color text not null default '#050505',
  links jsonb not null default '[]'::jsonb,
  image_paths jsonb not null default '[]'::jsonb,
  is_published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists qr_pages_owner_idx on public.qr_pages(owner_id);
create index if not exists qr_pages_slug_idx on public.qr_pages(slug);

create or replace function public.is_approved_user()
returns boolean language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and status = 'approved'
  );
$$;

create or replace function public.is_admin()
returns boolean language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin' and status = 'approved'
  );
$$;

alter table public.profiles enable row level security;
alter table public.qr_pages enable row level security;

drop policy if exists "profile read own or admin" on public.profiles;
create policy "profile read own or admin" on public.profiles
for select to authenticated
using (id = auth.uid() or public.is_admin());

drop policy if exists "user can update own display name" on public.profiles;
create policy "user can update own display name" on public.profiles
for update to authenticated
using (id = auth.uid() and status = 'approved')
with check (id = auth.uid() and role = 'user');

drop policy if exists "approved users read own qr pages" on public.qr_pages;
create policy "approved users read own qr pages" on public.qr_pages
for select to authenticated
using (owner_id = auth.uid() and public.is_approved_user());

drop policy if exists "public can read published qr pages" on public.qr_pages;
create policy "public can read published qr pages" on public.qr_pages
for select to anon, authenticated
using (is_published = true);

drop policy if exists "approved users create own qr pages" on public.qr_pages;
create policy "approved users create own qr pages" on public.qr_pages
for insert to authenticated
with check (owner_id = auth.uid() and public.is_approved_user());

drop policy if exists "approved users update own qr pages" on public.qr_pages;
create policy "approved users update own qr pages" on public.qr_pages
for update to authenticated
using (owner_id = auth.uid() and public.is_approved_user())
with check (owner_id = auth.uid() and public.is_approved_user());

drop policy if exists "approved users delete own qr pages" on public.qr_pages;
create policy "approved users delete own qr pages" on public.qr_pages
for delete to authenticated
using (owner_id = auth.uid() and public.is_approved_user());

-- Create a private bucket for uploaded QR-page images.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('qr-images', 'qr-images', false, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

drop policy if exists "approved users upload own images" on storage.objects;
create policy "approved users upload own images" on storage.objects
for insert to authenticated
with check (
  bucket_id = 'qr-images'
  and (storage.foldername(name))[1] = auth.uid()::text
  and public.is_approved_user()
);

drop policy if exists "users read own images" on storage.objects;
create policy "users read own images" on storage.objects
for select to authenticated
using (
  bucket_id = 'qr-images'
  and (storage.foldername(name))[1] = auth.uid()::text
  and public.is_approved_user()
);

drop policy if exists "users delete own images" on storage.objects;
create policy "users delete own images" on storage.objects
for delete to authenticated
using (
  bucket_id = 'qr-images'
  and (storage.foldername(name))[1] = auth.uid()::text
  and public.is_approved_user()
);

-- IMPORTANT: after you create your own account, set its profile role to admin
-- using your own authenticated user UUID in the Supabase dashboard SQL editor:
-- update public.profiles set role='admin', status='approved' where id='YOUR-AUTH-USER-UUID';
