-- Run once in Supabase SQL Editor. Safe to re-run.
create extension if not exists pgcrypto;

do $$ begin create type public.issue_status as enum ('new', 'assigned', 'pending_verify', 'closed', 'reopened'); exception when duplicate_object then null; end $$;
do $$ begin create type public.task_status as enum ('assigned', 'in_progress', 'completed', 'rejected', 'cancelled'); exception when duplicate_object then null; end $$;
do $$ begin create type public.verdict_type as enum ('verified', 'suspicious', 'failed'); exception when duplicate_object then null; end $$;
do $$ begin create type public.issue_category as enum ('garbage_overflow', 'illegal_dumping', 'pothole', 'waterlogging', 'streetlight', 'road_damage', 'sewage', 'other'); exception when duplicate_object then null; end $$;

create table if not exists public.users (
  id text primary key,
  clerk_user_id text not null unique,
  name text,
  role text not null default 'citizen' check (role in ('admin', 'citizen', 'worker')),
  ward text,
  phone text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.wards (
  id uuid primary key default gen_random_uuid(),
  ward_name_or_number text not null,
  incharge_name text not null,
  incharge_designation text not null default 'Ward Officer',
  incharge_photo_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.issues (
  id uuid primary key default gen_random_uuid(),
  category public.issue_category not null,
  severity smallint not null check (severity between 1 and 5),
  ai_reason text not null,
  ai_confidence real not null check (ai_confidence between 0 and 1),
  needs_review boolean not null default false,
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  report_count integer not null default 1 check (report_count > 0),
  priority_score real not null default 0 check (priority_score between 0 and 100),
  status public.issue_status not null default 'new',
  ward_id uuid references public.wards(id) on delete set null,
  ward_name_or_number text,
  ward_incharge text,
  ward_incharge_photo_path text,
  incharge_designation text,
  overdue_since timestamptz,
  accountability_share_count integer not null default 0 check (accountability_share_count >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  issue_id uuid not null references public.issues(id) on delete cascade,
  citizen_id text references public.users(id) on delete set null,
  ticket_token uuid not null unique default gen_random_uuid(),
  photo_path text not null,
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  description text check (char_length(description) <= 1000),
  device_hash text not null,
  gps_accuracy real check (gps_accuracy >= 0),
  created_at timestamptz not null default now()
);

create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  issue_id uuid not null references public.issues(id) on delete cascade,
  worker_id text not null references public.users(id),
  assigned_by text not null references public.users(id),
  status public.task_status not null default 'assigned',
  assigned_at timestamptz not null default now(),
  completed_at timestamptz
);

create table if not exists public.verifications (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id),
  issue_id uuid not null references public.issues(id),
  after_photo_path text not null,
  after_lat double precision not null check (after_lat between -90 and 90),
  after_lng double precision not null check (after_lng between -180 and 180),
  gps_distance_m real not null check (gps_distance_m >= 0),
  same_place boolean not null,
  issue_resolved boolean not null,
  confidence real not null check (confidence between 0 and 1),
  verdict public.verdict_type not null,
  reason text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.status_history (
  id uuid primary key default gen_random_uuid(),
  issue_id uuid not null references public.issues(id) on delete cascade,
  changed_by text references public.users(id) on delete set null,
  from_status public.issue_status,
  to_status public.issue_status not null,
  note text,
  created_at timestamptz not null default now()
);

-- Upgrade tables created by an earlier CivicPulse schema. CREATE TABLE IF NOT
-- EXISTS does not add new columns, so these statements make this file safe to
-- run over the original prototype schema without deleting existing data.
alter table public.users add column if not exists clerk_user_id text;
alter table public.users add column if not exists name text;
alter table public.users alter column name drop not null;
alter table public.users add column if not exists ward text;
alter table public.users add column if not exists phone text;
alter table public.users add column if not exists created_at timestamptz not null default now();
alter table public.users add column if not exists updated_at timestamptz not null default now();
update public.users set clerk_user_id = id::text where clerk_user_id is null;
alter table public.users drop constraint if exists users_role_check;
alter table public.users alter column role drop default;
alter table public.users alter column role type text using role::text;
update public.users set role = 'admin' where role = 'official';
update public.users set role = 'citizen' where role not in ('admin', 'citizen', 'worker') or role is null;
alter table public.users alter column role set default 'citizen';
alter table public.users alter column role set not null;
alter table public.users add constraint users_role_check check (role in ('admin', 'citizen', 'worker'));
create unique index if not exists users_clerk_user_id_idx on public.users(clerk_user_id);

alter table public.wards add column if not exists incharge_photo_path text;

alter table public.issues add column if not exists needs_review boolean not null default false;
alter table public.issues add column if not exists report_count integer not null default 1;
alter table public.issues add column if not exists priority_score real not null default 0;
alter table public.issues add column if not exists ward_id uuid references public.wards(id) on delete set null;
alter table public.issues add column if not exists ward_name_or_number text;
alter table public.issues add column if not exists ward_incharge text;
alter table public.issues add column if not exists ward_incharge_photo_path text;
alter table public.issues add column if not exists incharge_designation text;
alter table public.issues add column if not exists overdue_since timestamptz;
alter table public.issues add column if not exists accountability_share_count integer not null default 0;
alter table public.issues add column if not exists updated_at timestamptz not null default now();

alter table public.reports add column if not exists citizen_id text references public.users(id) on delete set null;
alter table public.reports add column if not exists ticket_token uuid default gen_random_uuid();
alter table public.reports add column if not exists photo_path text;
alter table public.reports add column if not exists gps_accuracy real;
alter table public.reports drop constraint if exists reports_description_check;
alter table public.reports add constraint reports_description_check check (char_length(description) <= 1000);
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'reports' and column_name = 'photo_url'
  ) then
    execute 'update public.reports set photo_path = photo_url where photo_path is null';
  end if;
end $$;
update public.reports set ticket_token = gen_random_uuid() where ticket_token is null;
alter table public.reports alter column ticket_token set default gen_random_uuid();
alter table public.reports alter column ticket_token set not null;
create unique index if not exists reports_ticket_token_idx on public.reports(ticket_token);

alter table public.tasks add column if not exists completed_at timestamptz;

alter table public.verifications add column if not exists gps_distance_m real not null default 0;
alter table public.verifications add column if not exists after_photo_path text;
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'verifications' and column_name = 'after_photo_url'
  ) then
    execute 'update public.verifications set after_photo_path = after_photo_url where after_photo_path is null';
  end if;
end $$;

alter table public.status_history add column if not exists note text;

-- Legacy trigger compatibility: define calculate_priority matching src/lib/geo.js
create or replace function public.calculate_priority(
  p_severity smallint,
  p_report_count bigint,
  p_created_at timestamptz
)
returns real
language sql
stable
as $$
  select round((
    100.0 * (
      0.4 * least(coalesce(p_severity, 1)::double precision / 5.0, 1.0)
      + 0.3 * least(greatest(coalesce(p_report_count, 0), 0)::double precision / 10.0, 1.0)
      + 0.3 * least(greatest(extract(epoch from (now() - coalesce(p_created_at, now()))) / 86400.0, 0.0) / 14.0, 1.0)
    )
  )::numeric, 2)::real;
$$;

create index if not exists issues_queue_idx on public.issues(status, priority_score desc);
create index if not exists issues_location_idx on public.issues(category, lat, lng);
create index if not exists issues_overdue_idx on public.issues(status, created_at) where overdue_since is null;
create index if not exists reports_issue_idx on public.reports(issue_id);
create index if not exists reports_device_time_idx on public.reports(device_hash, created_at desc);
create index if not exists reports_citizen_idx on public.reports(citizen_id, created_at desc);
create index if not exists tasks_worker_idx on public.tasks(worker_id, status);
create index if not exists history_issue_idx on public.status_history(issue_id, created_at desc);

alter table public.wards enable row level security;
alter table public.users enable row level security;
alter table public.issues enable row level security;
alter table public.reports enable row level security;
alter table public.tasks enable row level security;
alter table public.verifications enable row level security;
alter table public.status_history enable row level security;

-- The API uses the service-role key only on the server. No browser gets direct table access.
revoke all on all tables in schema public from anon, authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('civicpulse-private', 'civicpulse-private', false, 8388608, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "deny direct private reads" on storage.objects;
create policy "deny direct private reads" on storage.objects for select to anon, authenticated using (false);

