-- Rules → «Cut the budget» and the buttons under Telegram alerts.
--
-- fb_budget_cuts: what the rule last set on a campaign / ad set budget.
--   The rule cuts ONCE. It cuts again only when the budget on Facebook
--   is no longer the number it set (someone changed it by hand) and the
--   ad is still bad.
-- tg_actions: what a button under a Telegram alert undoes
--   (turn the stopped ads back on / put the old budget back).
-- Both are written only by the edge functions (service role).

create table if not exists public.fb_budget_cuts (
  holder_id  text primary key,          -- campaign or ad set id that holds daily_budget
  holder_level text,                    -- 'campaign' | 'adset'
  account_id text,
  created_by uuid references auth.users(id) on delete cascade,
  rule_id    text,
  was        bigint,                    -- minor units, before the cut
  set_to     bigint,                    -- minor units, what the rule set
  at         timestamptz not null default now()
);
alter table public.fb_budget_cuts enable row level security;
drop policy if exists fb_budget_cuts_read_own on public.fb_budget_cuts;
create policy fb_budget_cuts_read_own on public.fb_budget_cuts
  for select using (auth.uid() = created_by);

create table if not exists public.tg_actions (
  id         uuid primary key default gen_random_uuid(),
  created_by uuid references auth.users(id) on delete cascade,
  kind       text not null,             -- 'on' | 'budget'
  payload    jsonb not null,
  created_at timestamptz not null default now(),
  done_at    timestamptz,
  done_note  text
);
alter table public.tg_actions enable row level security;
create index if not exists tg_actions_at on public.tg_actions (created_at);

-- Where the dashboard lives, for the «Open FB LIVE» button under alerts.
-- The page writes it itself (build/tg.js) once the user is logged in.
alter table public.tg_links add column if not exists dash_url text;
