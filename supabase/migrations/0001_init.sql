-- Presales CRM – initial schema
-- Run in Supabase SQL Editor (or `supabase db push`).

-- ============ Profiles (agents) ============
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text,
  role text not null default 'agent' check (role in ('admin', 'agent')),
  created_at timestamptz not null default now()
);

-- Auto-create a profile when a user is created (invited) in Supabase Auth.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, new.email, coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)));
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer set search_path = public
as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

-- ============ Pipeline stages ============
create table public.pipeline_stages (
  id smallint primary key,
  name text not null,
  color text not null default '#64748b',
  is_closed boolean not null default false
);

insert into public.pipeline_stages (id, name, color, is_closed) values
  (1, 'ליד חדש',            '#64748b', false),
  (2, 'יצירת קשר ראשוני',   '#0ea5e9', false),
  (3, 'פגישת Discovery',    '#6366f1', false),
  (4, 'דמו',                '#8b5cf6', false),
  (5, 'POC / פיילוט',       '#d946ef', false),
  (6, 'הצעת מחיר',          '#f59e0b', false),
  (7, 'משא ומתן',           '#f97316', false),
  (8, 'נסגר – זכייה',       '#16a34a', true),
  (9, 'נסגר – הפסד',        '#dc2626', true);

-- ============ Customers / deals ============
create table public.customers (
  id uuid primary key default gen_random_uuid(),
  company_name text not null,
  contact_name text,
  contact_email text,
  contact_phone text,
  stage_id smallint not null default 1 references public.pipeline_stages (id),
  owner_id uuid references public.profiles (id) on delete set null,
  estimated_value numeric(12, 2),
  expected_close date,
  next_step text,
  next_step_date date,
  notes text,
  created_by uuid references public.profiles (id) default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  stage_changed_at timestamptz not null default now()
);

create index customers_stage_idx on public.customers (stage_id);
create index customers_owner_idx on public.customers (owner_id);

-- ============ Stage history (audit trail) ============
create table public.stage_history (
  id bigint generated always as identity primary key,
  customer_id uuid not null references public.customers (id) on delete cascade,
  from_stage smallint references public.pipeline_stages (id),
  to_stage smallint not null references public.pipeline_stages (id),
  changed_by uuid references public.profiles (id) on delete set null,
  changed_at timestamptz not null default now()
);

create index stage_history_customer_idx on public.stage_history (customer_id, changed_at desc);

create or replace function public.track_customer_changes()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  new.updated_at := now();
  if new.stage_id is distinct from old.stage_id then
    new.stage_changed_at := now();
    insert into public.stage_history (customer_id, from_stage, to_stage, changed_by)
    values (new.id, old.stage_id, new.stage_id, auth.uid());
  end if;
  return new;
end;
$$;

create trigger customers_before_update
  before update on public.customers
  for each row execute function public.track_customer_changes();

-- History row on insert must run AFTER insert (FK to customers).
create or replace function public.track_customer_insert()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.stage_history (customer_id, from_stage, to_stage, changed_by)
  values (new.id, null, new.stage_id, auth.uid());
  return new;
end;
$$;

create trigger customers_after_insert
  after insert on public.customers
  for each row execute function public.track_customer_insert();

-- ============ Activities (notes / log) ============
create table public.activities (
  id bigint generated always as identity primary key,
  customer_id uuid not null references public.customers (id) on delete cascade,
  author_id uuid references public.profiles (id) on delete set null default auth.uid(),
  body text not null check (length(body) between 1 and 5000),
  created_at timestamptz not null default now()
);

create index activities_customer_idx on public.activities (customer_id, created_at desc);

-- ============ Web Push subscriptions ============
create table public.push_subscriptions (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade default auth.uid(),
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);

-- ============ Row Level Security ============
alter table public.profiles enable row level security;
alter table public.pipeline_stages enable row level security;
alter table public.customers enable row level security;
alter table public.stage_history enable row level security;
alter table public.activities enable row level security;
alter table public.push_subscriptions enable row level security;

-- Every signed-in agent sees the whole team (that is the point: coordination).
create policy "profiles read" on public.profiles for select to authenticated using (true);
create policy "profiles update self" on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid() and role = (select role from public.profiles where id = auth.uid()));
create policy "profiles admin update" on public.profiles for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy "stages read" on public.pipeline_stages for select to authenticated using (true);

create policy "customers read" on public.customers for select to authenticated using (true);
create policy "customers insert" on public.customers for insert to authenticated with check (true);
create policy "customers update" on public.customers for update to authenticated using (true) with check (true);
create policy "customers delete admin" on public.customers for delete to authenticated using (public.is_admin());

create policy "history read" on public.stage_history for select to authenticated using (true);
-- No insert/update/delete policies: rows are written only by the security-definer trigger.

create policy "activities read" on public.activities for select to authenticated using (true);
create policy "activities insert own" on public.activities for insert to authenticated
  with check (author_id = auth.uid());
create policy "activities delete own" on public.activities for delete to authenticated
  using (author_id = auth.uid() or public.is_admin());

create policy "push own" on public.push_subscriptions for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ============ Realtime (live board for all agents) ============
alter publication supabase_realtime add table public.customers;
