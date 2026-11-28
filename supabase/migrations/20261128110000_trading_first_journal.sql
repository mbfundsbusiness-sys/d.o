-- Trading is the number one priority. Economics joins the study tracks (1h a day of the
-- study time), and a per-trade journal lets the user test their numerology against
-- their own results (lib/trading/journal.ts groups trades by the date's day numbers).

alter table public.todo_items drop constraint if exists todo_items_module_key_check;
alter table public.todo_items add constraint todo_items_module_key_check
  check (module_key in ('economics', 'numerology', 'trading_edge', 'money', 'language', 'programming', 'circuits', 'maths', 'engsci'));
alter table public.plan_items drop constraint if exists plan_items_module_key_check;
alter table public.plan_items add constraint plan_items_module_key_check
  check (module_key in ('economics', 'numerology', 'trading_edge', 'money', 'language', 'programming', 'circuits', 'maths', 'engsci'));

create table if not exists public.trades (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- London date the trade was opened; its Universal/Personal Day numbers come from this.
  trade_date date not null,
  market text not null check (market in ('futures', 'forex', 'indices', 'crypto', 'other')),
  instrument text not null,
  -- e.g. "FTMO 100k", "personal"; prop-firm rules depend on it.
  account text,
  direction text not null check (direction in ('long', 'short')),
  entry_time time,
  exit_time time,
  -- Result in R (multiples of the planned risk) and in £. Null while the trade is open.
  result_r numeric,
  result_gbp numeric,
  -- The setup, in the words of the user's trading notes.
  setup text,
  rules_followed boolean,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists trades_user_date_idx on public.trades (user_id, trade_date desc);
alter table public.trades enable row level security;
create policy "own trades" on public.trades
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create trigger trades_touch before update on public.trades
  for each row execute function public.touch_updated_at();

-- Mental maths sprints (lib/maths/game.ts): one row per round, so improvement can be shown.
create table if not exists public.maths_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  played_on date not null,
  score int not null check (score >= 0),
  correct int not null check (correct >= 0),
  attempts int not null check (attempts >= 0),
  end_level int not null check (end_level between 1 and 10),
  created_at timestamptz not null default now()
);
create index if not exists maths_sessions_user_idx on public.maths_sessions (user_id, created_at desc);
alter table public.maths_sessions enable row level security;
create policy "own maths_sessions" on public.maths_sessions
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
