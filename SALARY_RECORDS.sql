-- Run once in the Supabase SQL Editor. Independent from Payslip and campaign finances.
begin;
create table if not exists public.salary_records (
  id bigint generated always as identity primary key,
  created_by uuid not null default auth.uid() references auth.users(id) on delete cascade,
  team_name text not null check (length(trim(team_name)) > 0),
  paid_at date not null,
  salary_month date not null check (extract(day from salary_month) = 1),
  kind text not null check (kind in ('salary', 'advance', 'bonus')),
  amount numeric(14,2) not null check (amount > 0 and amount < 1000000000000),
  currency text not null default 'USD' check (currency in ('USD', 'UAH', 'EUR')),
  note text not null default '' check (length(note) <= 1000),
  created_at timestamptz not null default now()
);
create index if not exists salary_records_owner_team_paid_idx
  on public.salary_records (created_by, team_name, paid_at desc, id desc);
alter table public.salary_records enable row level security;
revoke all on public.salary_records from anon, public;
grant select, insert, update, delete on public.salary_records to authenticated;
grant usage, select on sequence public.salary_records_id_seq to authenticated;

drop policy if exists salary_records_select_own on public.salary_records;
create policy salary_records_select_own on public.salary_records
  for select to authenticated using (created_by = (select auth.uid()));
drop policy if exists salary_records_insert_own on public.salary_records;
create policy salary_records_insert_own on public.salary_records
  for insert to authenticated with check (created_by = (select auth.uid()));
drop policy if exists salary_records_update_own on public.salary_records;
create policy salary_records_update_own on public.salary_records
  for update to authenticated using (created_by = (select auth.uid()))
  with check (created_by = (select auth.uid()));
drop policy if exists salary_records_delete_own on public.salary_records;
create policy salary_records_delete_own on public.salary_records
  for delete to authenticated using (created_by = (select auth.uid()));
commit;
