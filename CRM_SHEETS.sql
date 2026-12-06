-- Sheets → own tables (not Google): created and edited right in the CRM.
-- cols: [{n: name, t: 'text'|'num'|'money'|'pct'|'date'|'check', w: width px}]
-- rows: [[cell, cell, …], …] — raw values as typed (formulas start with '=').
-- Visible to the author; with shared = true also to the author's team
-- (they can edit it too). Only the author deletes it.
create table if not exists public.crm_sheets (
  id         uuid primary key default gen_random_uuid(),
  created_by uuid not null default auth.uid() references auth.users(id) on delete cascade,
  team_name  text default public.my_team(),
  name       text not null default 'Untitled',
  cols       jsonb not null default '[]'::jsonb,
  rows       jsonb not null default '[]'::jsonb,
  shared     boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid()
);
alter table public.crm_sheets enable row level security;

drop policy if exists crm_sheets_read on public.crm_sheets;
create policy crm_sheets_read on public.crm_sheets for select to authenticated
  using (created_by = auth.uid() or (shared and team_name is not distinct from public.my_team()));
drop policy if exists crm_sheets_insert on public.crm_sheets;
create policy crm_sheets_insert on public.crm_sheets for insert to authenticated
  with check (created_by = auth.uid());
drop policy if exists crm_sheets_update on public.crm_sheets;
create policy crm_sheets_update on public.crm_sheets for update to authenticated
  using (created_by = auth.uid() or (shared and team_name is not distinct from public.my_team()))
  with check (created_by = auth.uid() or (shared and team_name is not distinct from public.my_team()));
drop policy if exists crm_sheets_delete on public.crm_sheets;
create policy crm_sheets_delete on public.crm_sheets for delete to authenticated
  using (created_by = auth.uid());
create index if not exists crm_sheets_by_user on public.crm_sheets (created_by, updated_at desc);
create index if not exists crm_sheets_by_team on public.crm_sheets (team_name) where shared;

-- Merged cells: [{r, c, rs, cs}] — top-left cell and how many rows/columns it spans.
alter table public.crm_sheets add column if not exists merges jsonb not null default '[]'::jsonb;

-- Cell format: {"r:c": {bg: '#hex|rgba', fg: '#hex', w: true}} — fill, text colour, wrap text.
alter table public.crm_sheets add column if not exists fmt jsonb not null default '{}'::jsonb;
