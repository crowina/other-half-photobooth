-- Other Half Photobooth — Supabase Schema
-- Run this SQL in your Supabase Dashboard -> SQL Editor

create table if not exists public.sessions (
  id text primary key,
  status text not null default 'waiting' check (status in ('waiting', 'completed')),
  max_participants integer not null default 2 check (max_participants in (2, 3, 4)),
  participants jsonb not null default '[]'::jsonb,
  creator_device_id text not null,
  creator_user_id uuid references auth.users(id) on delete set null,
  creator_name text not null default '',
  creator_city text not null default '',
  partner_device_id text,
  partner_user_id uuid references auth.users(id) on delete set null,
  partner_name text not null default '',
  partner_city text not null default '',
  filter text not null default 'bw',
  frame_style text not null default 'black',
  captions jsonb not null default '[]'::jsonb,
  left_photos jsonb not null default '[]'::jsonb,
  right_photos jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create index if not exists idx_sessions_creator_device on public.sessions(creator_device_id);
create index if not exists idx_sessions_partner_device on public.sessions(partner_device_id);
create index if not exists idx_sessions_creator_user on public.sessions(creator_user_id);
create index if not exists idx_sessions_partner_user on public.sessions(partner_user_id);
create index if not exists idx_sessions_participants on public.sessions using gin (participants);
create index if not exists idx_sessions_created_at on public.sessions(created_at desc);

-- Enable Row Level Security (API routes use the service_role key on the server)
alter table public.sessions enable row level security;

-- Explicit grants for service_role (required on newer Supabase projects with sb_secret_* keys)
grant usage on schema public to service_role;
grant all on table public.sessions to service_role;

-- Create public storage bucket for captured frames
insert into storage.buckets (id, name, public)
values ('photobooth', 'photobooth', true)
on conflict (id) do nothing;

-- Allow public read access to stored photobooth frames
create policy "Public read access for photobooth images"
on storage.objects for select
using (bucket_id = 'photobooth');
