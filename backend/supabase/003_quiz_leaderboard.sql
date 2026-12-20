-- 003_quiz_leaderboard.sql: run once in the Supabase SQL Editor. Safe to run again.
--
-- The old "public read leaderboard" policy let anyone read whole game_progress rows,
-- including every answer in `history`. Row-level security works on rows, not columns,
-- so the table becomes private and a function returns only the leaderboard fields.
-- A function, not a view: an owner-rights view of one table is also writable.
begin;

alter table public.game_progress add column if not exists display_name text;

drop policy if exists "public read leaderboard" on public.game_progress;
revoke all on public.game_progress from anon;

create or replace function public.quiz_leaderboard()
returns table (place bigint, player text, high_score integer, total integer, correct integer, is_me boolean)
language sql stable security definer set search_path = ''
as $$
  select * from (
    select row_number() over (order by g.high_score desc, g.updated_at) as place,
           coalesce(nullif(btrim(g.display_name), ''), 'Player-' || left(g.user_id::text, 4)) as player,
           g.high_score, g.total, g.correct,
           coalesce(g.user_id = auth.uid(), false) as is_me
    from public.game_progress g
  ) ranked
  where ranked.place <= 10 or (ranked.is_me and ranked.high_score > 0)
  order by ranked.place
$$;

revoke all on function public.quiz_leaderboard() from public;
grant execute on function public.quiz_leaderboard() to anon, authenticated;

do $$
begin
  if exists (select 1 from pg_policies
             where schemaname = 'public' and tablename = 'game_progress' and qual = 'true') then
    raise exception 'game_progress is still public: drop the remaining policy that uses (true)';
  end if;
end $$;

commit;
