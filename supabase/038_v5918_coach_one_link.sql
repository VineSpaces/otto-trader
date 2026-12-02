-- v5.9.18 (2 Dec 2026): the coach scorecard on ONE permanent link (/coach) with a one-time code.
-- Server only, same as 037. Safe to run twice.
--  * a card remembers whether Ifoma was told the coach finished (pushed_all) or answered part of it (pushed_at), so he is told once;
--  * the grade "skip" (the coach tapped "Skip this one"): it counts as answered on the page and never reaches Winston's brain.
alter table public.winston_coach_cards add column if not exists pushed_at  timestamptz;
alter table public.winston_coach_cards add column if not exists pushed_all boolean not null default false;
alter table public.winston_coach_notes drop constraint if exists winston_coach_notes_grade_check;
alter table public.winston_coach_notes add constraint winston_coach_notes_grade_check
  check (grade in ('good', 'wrong', 'right_skip', 'should_take', 'skip'));
select column_name from information_schema.columns
 where table_schema = 'public' and table_name = 'winston_coach_cards' and column_name in ('pushed_at', 'pushed_all');
