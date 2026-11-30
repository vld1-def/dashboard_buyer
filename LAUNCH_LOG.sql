-- Історія автозаливу (Templates → History): кожна створена чи невдала кампанія.
create table if not exists public.launch_log (
  id bigint generated always as identity primary key,
  team_name text,
  created_by uuid default auth.uid(),
  created_at timestamptz default now(),
  template_id bigint,
  template_name text,
  geo text,
  account_id text,
  account_name text,
  campaign_id text,
  campaign_name text,
  ok boolean,
  live boolean default false,
  ads_made int,
  ads_of int,
  error text
);
alter table public.launch_log enable row level security;
create policy ll_read on public.launch_log for select using (auth.uid() = created_by);
create policy ll_insert on public.launch_log for insert with check (auth.uid() = created_by);
create policy ll_delete on public.launch_log for delete using (auth.uid() = created_by);
create index if not exists launch_log_by_user on public.launch_log (created_by, created_at desc);
