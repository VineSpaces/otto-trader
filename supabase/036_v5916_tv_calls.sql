-- v5.9.16 (1 Dec 2026): the true count of TradingView connector calls. TradingView allows 50 a day on Premium (resets 00:00 UTC),
-- shared with every Claude chat on the same login. One row per UTC day, tool and route; otto-proxy adds 1 before every call
-- (otto_tv_tick) and the Desk top bar and the budget read the day's total. Server only: no access for anon or signed-in users.
create table if not exists public.otto_tv_calls (
  day   date    not null,
  tool  text    not null,
  route text    not null,
  n     integer not null default 0,
  primary key (day, tool, route)
);
alter table public.otto_tv_calls enable row level security;
revoke all on public.otto_tv_calls from anon, authenticated;

create or replace function public.otto_tv_tick(p_day date, p_tool text, p_route text) returns integer
language sql security definer set search_path = public as $$
  insert into public.otto_tv_calls (day, tool, route, n) values (p_day, p_tool, p_route, 1)
    on conflict (day, tool, route) do update set n = public.otto_tv_calls.n + 1;
  select coalesce(sum(n), 0)::integer from public.otto_tv_calls where day = p_day;
$$;
revoke all on function public.otto_tv_tick(date, text, text) from public, anon, authenticated;
grant execute on function public.otto_tv_tick(date, text, text) to service_role;

-- The budget's starting numbers (every number is a setting). Kept if already set.
insert into public.otto_settings (key, value, updated_by)
  values ('tv_budget', '{"soft": 35, "total": 50, "log_every_s": 240, "idle_log": false}'::jsonb, 'v5.9.16')
  on conflict (key) do nothing;
