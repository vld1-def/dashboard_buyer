-- Мітки кабінетів (Accounts → Tags, видно й у FB LIVE).
alter table public.accounts_mapping add column if not exists tags text[] not null default '{}';
