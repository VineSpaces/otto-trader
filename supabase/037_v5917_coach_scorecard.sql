-- v5.9.17 (1 Dec 2026): the coach scorecard. A frozen card of Winston's last 10 trades + 3 telling skips + questions, opened by a
-- private link (coach.html#k=<key>) for 14 days; the coach's (or Ifoma's) grades go into Winston's brain.
-- Server only: Winston reads and writes these with the service role; no access for anon or signed-in users.
create table if not exists public.winston_coach_cards (
  id         bigserial   primary key,
  key        text        not null unique check (key ~ '^[0-9a-f]{48}$'),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  snapshot   jsonb       not null
);
create table if not exists public.winston_coach_notes (
  id         bigserial   primary key,
  card_id    bigint      not null references public.winston_coach_cards(id) on delete cascade,
  item       text        not null,
  label      text        not null default '',
  grade      text        check (grade in ('good', 'wrong', 'right_skip', 'should_take')),
  note       text        not null default '' check (length(note) <= 1000),
  author     text        not null default 'coach' check (author in ('coach', 'ifoma')),
  created_at timestamptz not null default now()
);
create index if not exists winston_coach_notes_card on public.winston_coach_notes (card_id, created_at);
alter table public.winston_coach_cards enable row level security;
alter table public.winston_coach_notes enable row level security;
revoke all on public.winston_coach_cards from anon, authenticated;
revoke all on public.winston_coach_notes from anon, authenticated;

-- Every Wednesday at 4:20 PM New York in winter (21:20 UTC; 5:20 PM in summer time) Winston makes the week's card.
-- Same pattern as 031: copy URL, key and secret from an existing otto-* job; only the function, fn= and the schedule change.
do $$
declare base text; cmd text;
begin
  select command into base from cron.job where jobname like 'otto-%' and command ~ 'fn=cron_[a-z_]+' order by jobid limit 1;
  if base is null then raise exception 'coach card cron: no existing otto-* cron job to copy the URL and secret from'; end if;
  cmd := replace(base, '/functions/v1/otto-proxy', '/functions/v1/winston');
  cmd := regexp_replace(cmd, 'fn=cron_[a-z_]+', 'fn=coach_make');
  if position('/functions/v1/winston' in cmd) = 0 or position('fn=coach_make' in cmd) = 0 then
    raise exception 'coach card cron: could not rewrite the otto-proxy job command';
  end if;
  if exists (select 1 from cron.job where jobname = 'winston-coach-card') then perform cron.unschedule('winston-coach-card'); end if;
  perform cron.schedule('winston-coach-card', '20 21 * * 3', cmd);
end $$;
select jobname, schedule, (command like '%fn=coach_make%') as ok from cron.job where jobname = 'winston-coach-card';

-- This week's questions for the coach (the cron sends none; Winston reads this setting). Change the setting any week, no deploy.
insert into public.winston_settings (key, value, updated_at)
  values ('coach_questions', '["Monday 30 Nov: did you say Micron 712? Our listener heard \"7.12\" and threw it out.", "Monday 30 Nov: did you mean NNE $12 and PATH $12 / $15? Our listener filed them under Marvell and Ulta."]'::jsonb, now())
  on conflict (key) do update set value = excluded.value, updated_at = now();
