-- ════════════════════════════════════════════════════════════
--  НАГАДУВАННЯ ЗАДАЧ У TELEGRAM
--
--  «зробив таск і треба щоб мені нагадало в якийсь день в якісь годині».
--  remind_at — коли нагадати; reminded_at — коли вже нагадали (порожнє —
--  ще ні). Кнопка «⏰ +1 h / Tomorrow» у Telegram переставляє remind_at і
--  чистить reminded_at.
--
--  Крон щохвилини, але функцію task-remind кличе лише тоді, коли є що
--  слати (where exists) — порожня хвилина нічого не коштує. URL і ключ —
--  ті самі секрети, що в правил (fb_rules_url → /task-remind).
--
--  ВИМКНУТИ: select cron.unschedule('task-remind');
-- ════════════════════════════════════════════════════════════

alter table public.tasks add column if not exists remind_at   timestamptz;
alter table public.tasks add column if not exists reminded_at timestamptz;

create index if not exists tasks_remind_due_idx
  on public.tasks (remind_at) where reminded_at is null and remind_at is not null;

select cron.unschedule(jobid) from cron.job where jobname = 'task-remind';
select cron.schedule('task-remind', '* * * * *', $$
  select net.http_post(
    url := replace((select decrypted_secret from vault.decrypted_secrets where name = 'fb_rules_url'),
                   '/fb-rules', '/task-remind'),
    headers := jsonb_build_object(
      'content-type', 'application/json',
      'x-cron-key',   (select decrypted_secret from vault.decrypted_secrets
                        where name = 'fb_rules_cron_key')),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  )
  where exists (select 1 from public.tasks
                 where remind_at <= now() and reminded_at is null
                   and status is distinct from 'Completed');
$$);
