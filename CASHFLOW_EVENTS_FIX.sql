-- Cashflow Overview repair. Run once in Supabase SQL Editor.
-- Existing cron remains unchanged; future archive cleanup preserves chart events.
-- Restore ownership only for old FB events with exactly one matching owner
-- in the same team. No RLS changes, no fabricated timestamps.
do $$
begin
  if exists (select 1 from information_schema.columns
      where table_schema = 'public' and table_name = 'account_events' and column_name = 'created_by') then
    with candidates as (
      select e.id, (array_agg(distinct f.created_by))[1] as owner
      from public.account_events e
      join public.fb_accounts f on f.team_name = e.team_name and f.created_at <= e.at
        and regexp_replace(f.account_id, '^act_', '', 'i') = regexp_replace(e.account_id, '^act_', '', 'i')
      where e.created_by is null and e.source = 'fb' and f.created_by is not null
      group by e.id having count(distinct f.created_by) = 1
    )
    update public.account_events e set created_by = c.owner
    from candidates c where e.id = c.id and e.created_by is null;
  end if;
end $$;

create or replace function public.fb_archive_purge()
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare n integer;
begin
  create temp table _ids on commit drop as
    select m.id as row_id, x.aid
      from public.accounts_mapping m
      cross join lateral (values (regexp_replace(coalesce(m.account_id, ''), '\D', '', 'g')),
                                 (regexp_replace(coalesce(m.fb_account_id, ''), '\D', '', 'g'))) as x(aid)
     where lower(m.status) = 'archive' and m.purged_at is null
       and m.archived_at < now() - interval '3 days' and x.aid <> '';
  -- Keep the small state-history records used by Cashflow Overview.
  delete from public.account_events where account_id in (select aid from _ids)
    and not (kind in ('state', 'account_ban') and to_state in ('banned', 'running'));
  delete from public.fb_spend_daily  where account_id in (select aid from _ids);
  delete from public.fb_ad_today     where account_id in (select aid from _ids);
  delete from public.fb_ad_moderation where account_id in (select aid from _ids);
  delete from public.fb_rule_log     where account_id in (select aid from _ids);
  update public.accounts_mapping set purged_at = now() where id in (select row_id from _ids);
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke all on function public.fb_archive_purge() from public, anon, authenticated;

