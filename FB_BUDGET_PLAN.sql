-- ════════════════════════════════════════════════════════════
--  БЮДЖЕТ ЗА РОЗКЛАДОМ — fb_budget_plan
-- ════════════════════════════════════════════════════════════
--  «так як лімітку ставимо scheduled, так само ставити час, коли
--  піднімати бюджет».
--
--  Вибрані кампанії / адсети → кнопка «⏰ Schedule budget» на смузі
--  вибраного: на скільки (+20% · +10$ · 50) → о котрій (можна кілька:
--  «10:00, 14:00, 18:00») → необовʼязкова стеля «не вище $X».
--  Один рядок = один обʼєкт × один час.
--
--  Виконує fb-limit за тим самим щохвилинним розкладом, що й ліміт
--  (fb-limit-plans): читає ЖИВИЙ бюджет у Facebook у момент виконання
--  (тож +20% о 10:00 і ще +20% о 14:00 складаються), рахує, пише
--  daily_budget, кладе результат у рядок і в Telegram автора.
--
--  Межі: запізнення понад 30 хв не виконується (missed); стеля cap_major
--  — бюджет не підніметься вище неї; удесятеро й більше за крок —
--  відмова; менше 1.00 — не ставимо.
--
--  Виконати можна повторно.
-- ════════════════════════════════════════════════════════════

create table if not exists public.fb_budget_plan (
  id          bigserial primary key,
  created_by  uuid        not null default auth.uid(),
  team_name   text,
  account_id  text        not null,             -- без act_
  obj_id      text        not null,             -- кампанія або адсет, що тримає бюджет
  obj_kind    text        not null default 'campaign' check (obj_kind in ('campaign','ad set')),
  obj_name    text,
  mode        text        not null check (mode in ('pct','add','set')),
  val         numeric     not null,             -- pct: +20 / -10; add: +15 / -5; set: 50
  cap_major   numeric     check (cap_major is null or cap_major > 0),
  run_at      timestamptz not null,
  status      text        not null default 'pending'
              check (status in ('pending','running','done','failed','missed','cancelled','skipped')),
  result      text,
  was_major   numeric,
  now_major   numeric,
  done_at     timestamptz,
  created_at  timestamptz not null default now()
);

create index if not exists fb_budget_plan_due_idx   on public.fb_budget_plan (status, run_at);
create index if not exists fb_budget_plan_owner_idx on public.fb_budget_plan (created_by, account_id);

alter table public.fb_budget_plan enable row level security;

drop policy if exists fb_budget_plan_own_select on public.fb_budget_plan;
create policy fb_budget_plan_own_select on public.fb_budget_plan
  for select to authenticated using (created_by = auth.uid());

drop policy if exists fb_budget_plan_own_insert on public.fb_budget_plan;
create policy fb_budget_plan_own_insert on public.fb_budget_plan
  for insert to authenticated with check (created_by = auth.uid() and status = 'pending');

drop policy if exists fb_budget_plan_own_cancel on public.fb_budget_plan;
create policy fb_budget_plan_own_cancel on public.fb_budget_plan
  for update to authenticated
  using (created_by = auth.uid() and status = 'pending')
  with check (created_by = auth.uid() and status = 'cancelled');

grant select, insert, update on public.fb_budget_plan to authenticated;
grant usage, select on sequence public.fb_budget_plan_id_seq to authenticated;

-- Той самий розклад, що й ліміт: стукає у fb-limit лише коли є що
-- виконувати — у будь-якій із двох таблиць.
select cron.schedule(
  'fb-limit-plans',
  '* * * * *',
  $$
  select net.http_post(
    url := replace((select decrypted_secret from vault.decrypted_secrets where name = 'fb_rules_url'),
                   '/fb-rules', '/fb-limit'),
    headers := jsonb_build_object(
      'content-type', 'application/json',
      'x-cron-key',   (select decrypted_secret from vault.decrypted_secrets
                        where name = 'fb_rules_cron_key')),
    body := '{"cron":"plans"}'::jsonb,
    timeout_milliseconds := 60000
  )
  where exists (select 1 from public.fb_limit_plan
                 where status = 'pending' and run_at <= now())
     or exists (select 1 from public.fb_budget_plan
                 where status = 'pending' and run_at <= now())
     or exists (select 1 from public.fb_limit_ladder where status = 'active');
  $$);

-- ПЕРЕВІРКА
--   select id, obj_name, mode, val, cap_major, run_at, status, result, was_major, now_major
--     from public.fb_budget_plan order by id desc limit 20;
