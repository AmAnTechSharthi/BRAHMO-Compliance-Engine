create extension if not exists pgcrypto;

create table if not exists clients (
  id text primary key,
  name text not null,
  created_at timestamptz not null default now()
);

create table if not exists users (
  id text primary key,
  name text not null,
  email text not null unique,
  role text not null check (role in ('partner', 'associate', 'paralegal')),
  sra_number text
);

create table if not exists matters (
  id text primary key,
  client_id text not null references clients(id) on delete restrict,
  matter_name text not null,
  practice_area text not null,
  court text,
  status text not null default 'active'
);

create table if not exists matter_permissions (
  user_id text not null references users(id) on delete cascade,
  matter_id text not null references matters(id) on delete cascade,
  permission_level text not null check (permission_level in ('full', 'read_only')),
  granted_at timestamptz not null default now(),
  granted_by text not null,
  primary key (user_id, matter_id)
);

create table if not exists ai_sessions (
  id text primary key,
  user_id text not null references users(id) on delete restrict,
  matter_id text not null references matters(id) on delete restrict,
  session_start timestamptz not null default now(),
  session_end timestamptz,
  query_type text not null check (query_type in ('draft', 'research', 'review')),
  output_token_count integer,
  output_hash text,
  review_status text not null default 'pending' check (review_status in ('pending', 'reviewed', 'rejected')),
  reviewer_id text references users(id) on delete restrict,
  review_timestamp timestamptz,
  review_decision text check (review_decision in ('approved', 'approved_with_edits', 'rejected', 'changes_requested')),
  review_notes text,
  privilege_class text not null default 'attorney_client'
    check (privilege_class in ('attorney_client', 'litigation', 'work_product', 'internal_research')),
  created_at timestamptz not null default now()
);

create table if not exists blocked_access_log (
  event_id text primary key,
  user_id text not null references users(id) on delete restrict,
  attempted_matter_id text not null,
  reason text not null,
  details text,
  timestamp timestamptz not null default now(),
  alert_tier text not null default 'info' check (alert_tier in ('info', 'warning', 'critical')),
  previous_hash text,
  record_hash text
);

create index if not exists idx_matter_permissions_user on matter_permissions(user_id);
create index if not exists idx_matter_permissions_matter on matter_permissions(matter_id);
create index if not exists idx_ai_sessions_matter on ai_sessions(matter_id);
create index if not exists idx_ai_sessions_review_status on ai_sessions(review_status);
create index if not exists idx_blocked_access_user_time on blocked_access_log(user_id, timestamp desc);

create or replace function current_app_user_id()
returns text
language sql
stable
as $$
  select coalesce(
    nullif(auth.jwt() ->> 'sub', ''),
    nullif(current_setting('app.current_user_id', true), '')
  )
$$;

create or replace function is_partner(check_user_id text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from users
    where id = check_user_id
      and role = 'partner'
  )
$$;

alter table clients enable row level security;
alter table users enable row level security;
alter table matters enable row level security;
alter table matter_permissions enable row level security;
alter table ai_sessions enable row level security;
alter table blocked_access_log enable row level security;

drop policy if exists "Users can read own profile and partners can read users" on users;
create policy "Users can read own profile and partners can read users"
on users for select
using (
  id = current_app_user_id()
  or is_partner(current_app_user_id())
);

drop policy if exists "Users see permitted clients only" on clients;
create policy "Users see permitted clients only"
on clients for select
using (
  exists (
    select 1
    from matters m
    join matter_permissions mp on mp.matter_id = m.id
    where m.client_id = clients.id
      and mp.user_id = current_app_user_id()
  )
);

drop policy if exists "Users see permitted matters only" on matters;
create policy "Users see permitted matters only"
on matters for select
using (
  exists (
    select 1
    from matter_permissions mp
    where mp.matter_id = matters.id
      and mp.user_id = current_app_user_id()
  )
);

drop policy if exists "Users see own permission rows" on matter_permissions;
create policy "Users see own permission rows"
on matter_permissions for select
using (
  user_id = current_app_user_id()
  or is_partner(current_app_user_id())
);

drop policy if exists "Users see sessions for permitted matters" on ai_sessions;
create policy "Users see sessions for permitted matters"
on ai_sessions for select
using (
  exists (
    select 1
    from matter_permissions mp
    where mp.matter_id = ai_sessions.matter_id
      and mp.user_id = current_app_user_id()
  )
);

drop policy if exists "Users insert sessions for permitted matters" on ai_sessions;
create policy "Users insert sessions for permitted matters"
on ai_sessions for insert
with check (
  user_id = current_app_user_id()
  and exists (
    select 1
    from matter_permissions mp
    where mp.matter_id = ai_sessions.matter_id
      and mp.user_id = current_app_user_id()
      and mp.permission_level = 'full'
  )
);

drop policy if exists "Partners update review fields" on ai_sessions;
create policy "Partners update review fields"
on ai_sessions for update
using (
  is_partner(current_app_user_id())
)
with check (
  is_partner(current_app_user_id())
);

drop policy if exists "All authenticated can append blocked access" on blocked_access_log;
create policy "All authenticated can append blocked access"
on blocked_access_log for insert
with check (true);

drop policy if exists "Partners can read blocked access log" on blocked_access_log;
create policy "Partners can read blocked access log"
on blocked_access_log for select
using (
  is_partner(current_app_user_id())
);

revoke update, delete on blocked_access_log from authenticated;
revoke update, delete on blocked_access_log from anon;
revoke truncate on blocked_access_log from authenticated;
revoke truncate on blocked_access_log from anon;

grant select on clients, users, matters, matter_permissions, ai_sessions to authenticated;
grant insert, update on ai_sessions to authenticated;
grant insert, select on blocked_access_log to authenticated;

comment on table blocked_access_log is 'Append-only evidence table. UPDATE/DELETE/TRUNCATE are revoked for anon/authenticated roles; record_hash forms a forensic hash chain.';
