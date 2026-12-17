-- LEARNSCAPE — Supabase Free-Tier Schema, RLS & Storage Policies
-- Run this in your Supabase SQL Editor before running app/supabase/migrate.mjs

-- 1. Site Metadata (singleton row id = 'main')
create table if not exists public.site_meta (
  id text primary key default 'main',
  title text not null,
  tagline text not null,
  school_name text not null,
  event_date text not null,
  event_time text not null,
  vision text not null,
  belief text not null,
  school_logo text not null default '',
  footer_credit text not null default 'Designed & Developed by Vitesh',
  last_updated timestamptz not null default now()
);

-- 2. Exhibition Experiences (6 experiences)
create table if not exists public.experiences (
  id text primary key,
  slug text unique not null,
  name text not null,
  subtitle text not null,
  grade_range text not null,
  description text not null,
  visitor_learning text not null,
  status text not null default 'active',
  coming_soon_message text not null default '',
  sort_order integer not null default 0
);

-- 3. Room Directory (21 rooms)
create table if not exists public.rooms (
  id text primary key,
  number text not null,
  name text not null,
  experience_id text not null references public.experiences(id) on update cascade,
  subject text not null default '',
  notes text not null default ''
);

-- 4. Exhibition Projects (84 projects)
create table if not exists public.projects (
  id text primary key,
  experience_id text not null references public.experiences(id) on update cascade,
  subject text not null,
  sub_category text not null default '',
  theme text not null default '',
  title text not null,
  grade text not null default '',
  section text not null default '',
  room text not null default 'Pending confirmation',
  preparation_time text not null default '',
  students jsonb not null default '[]'::jsonb,
  students_status text not null default 'Not provided',
  description text not null default '',
  resources text not null default 'Not provided',
  takeaway text not null default '',
  status text not null default 'Completed',
  image text not null default '',
  image_type text not null default '',
  image_credit text not null default '',
  notes text not null default '',
  updated_at timestamptz not null default now()
);

-- 5. Unassigned / Pending Students (12 English records)
create table if not exists public.pending_students (
  id text primary key,
  name text not null,
  grade text not null default '',
  section text not null default '',
  subject text not null default '',
  room text not null default '',
  resources text not null default 'Not provided',
  takeaway text not null default 'Not provided',
  status text not null default 'Completed'
);

-- 6. Admin Audit Changelog
create table if not exists public.changelog (
  id uuid primary key default gen_random_uuid(),
  timestamp timestamptz not null default now(),
  action text not null,
  summary text not null
);

-- Enable Row Level Security (RLS) on ALL tables
alter table public.site_meta enable row level security;
alter table public.experiences enable row level security;
alter table public.rooms enable row level security;
alter table public.projects enable row level security;
alter table public.pending_students enable row level security;
alter table public.changelog enable row level security;

-- Public Read-Only Policies (anon + authenticated can SELECT public exhibition data)
drop policy if exists "Public read site_meta" on public.site_meta;
create policy "Public read site_meta"
  on public.site_meta for select
  using (true);

drop policy if exists "Public read experiences" on public.experiences;
create policy "Public read experiences"
  on public.experiences for select
  using (true);

drop policy if exists "Public read rooms" on public.rooms;
  create policy "Public read rooms"
  on public.rooms for select
  using (true);

drop policy if exists "Public read projects" on public.projects;
create policy "Public read projects"
  on public.projects for select
  using (true);

-- Note: pending_students and changelog have NO public anon SELECT policy.
-- All Admin writes and private reads go through the Vercel backend using SUPABASE_SERVICE_ROLE_KEY
-- after verifying the Argon2id Admin session cookie. Never expose SUPABASE_SERVICE_ROLE_KEY to the browser.

-- 7. Storage Bucket for actual school photographs & logos (Free plan: 1GB included)
insert into storage.buckets (id, name, public)
values ('learnscape-media', 'learnscape-media', true)
on conflict (id) do nothing;

drop policy if exists "Public read learnscape-media" on storage.objects;
create policy "Public read learnscape-media"
  on storage.objects for select
  using (bucket_id = 'learnscape-media');
