-- Life update: university and DPD are over. Work is now a self-employed day-rate job
-- on a changing rota, and free time goes to self-study (GG33 numerology, numbers and
-- trading, money) alongside languages.

-- Work days are paid a flat day rate. It is stored on each shift when it is added, so a
-- later rate change never rewrites past pay. Old DPD shifts keep their drops.
alter table public.work_shifts
  add column if not exists day_rate numeric check (day_rate >= 0);

-- Study tracks replace the uni modules. The old keys stay valid so history still loads.
alter table public.todo_items drop constraint if exists todo_items_module_key_check;
alter table public.todo_items add constraint todo_items_module_key_check
  check (module_key in ('numerology', 'trading_edge', 'money', 'language', 'programming', 'circuits', 'maths', 'engsci'));
alter table public.plan_items drop constraint if exists plan_items_module_key_check;
alter table public.plan_items add constraint plan_items_module_key_check
  check (module_key in ('numerology', 'trading_edge', 'money', 'language', 'programming', 'circuits', 'maths', 'engsci'));

-- A study goal with a date (e.g. "finish the numerology basics by Friday") is a "study" to-do.
alter table public.todo_items drop constraint if exists todo_items_category_check;
alter table public.todo_items add constraint todo_items_category_check
  check (category in ('study', 'exams', 'coursework', 'trading', 'botcouncil', 'gym', 'language', 'task', 'other'));

-- Which syllabus lessons are done, per track (the syllabus itself lives in code: lib/study/tracks.ts).
create table if not exists public.study_progress (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  track text not null,
  lesson_key text not null,
  completed_at timestamptz not null default now(),
  unique (user_id, track, lesson_key)
);
alter table public.study_progress enable row level security;
create policy "own study_progress" on public.study_progress
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Research notes: what the user takes from videos, books and their own testing, in their words.
create table if not exists public.study_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  track text not null,
  title text not null,
  body text not null default '',
  source text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists study_notes_user_track_idx on public.study_notes (user_id, track, created_at);
alter table public.study_notes enable row level security;
create policy "own study_notes" on public.study_notes
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create trigger study_notes_touch before update on public.study_notes
  for each row execute function public.touch_updated_at();
