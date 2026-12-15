-- My QR Studio: secure Admin ON/OFF control for OpenAI Moderation.
-- Run once in Supabase SQL Editor. Default is ON (fail-safe).
begin;
create table if not exists public.app_settings (
 id text primary key check (id = 'global'),
 moderation_enabled boolean not null default true,
 updated_at timestamptz not null default now(),
 updated_by uuid references auth.users(id) on delete set null
);
insert into public.app_settings(id,moderation_enabled) values('global',true) on conflict(id) do nothing;
alter table public.app_settings enable row level security;
revoke all on public.app_settings from anon, authenticated;
commit;
