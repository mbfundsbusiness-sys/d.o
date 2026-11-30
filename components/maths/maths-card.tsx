"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Calculator, Flame, X } from "lucide-react";
import { supabase } from "@/lib/supabase/client";
import {
  adjust,
  isCorrect,
  nextQuestion,
  playStreak,
  points,
  rng,
  SPRINT_SECONDS,
  startLevel,
  type Question,
  type Session,
} from "@/lib/maths/game";
import { todayISO } from "@/lib/utils/dates";
import { cn } from "@/lib/utils";

// Today panel card + full-screen 60-second sprint. Rounds are saved to maths_sessions
// straight from the browser (RLS keeps them to the user). The sprint is its own Radix
// dialog portalled to <body>: on phones the panel lives in a sliding sheet whose transform
// would otherwise trap a `fixed` overlay inside the sheet's 380px.

type Row = Session & { created_at: string };

function Sprint({
  start,
  best,
  onDone,
  onClose,
}: {
  start: number;
  best: number;
  onDone: (s: Omit<Session, "played_on">) => void;
  onClose: () => void;
}) {
  const rand = useRef(rng(Date.now()));
  const [level, setLevel] = useState(start);
  const [streak, setStreak] = useState(0);
  const [q, setQ] = useState<Question>(() => nextQuestion(rand.current, start));
  const [input, setInput] = useState("");
  const [left, setLeft] = useState(SPRINT_SECONDS);
  const [score, setScore] = useState(0);
  const [correct, setCorrect] = useState(0);
  const [attempts, setAttempts] = useState(0);
  const [flash, setFlash] = useState<null | { ok: boolean; answer: number }>(
    null,
  );
  const [over, setOver] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const saved = useRef(false);

  useEffect(() => {
    if (over) return;
    const t = setInterval(() => setLeft((s) => s - 1), 1000);
    return () => clearInterval(t);
  }, [over]);

  useEffect(() => {
    if (left <= 0 && !over) setOver(true);
  }, [left, over]);

  useEffect(() => {
    if (over && !saved.current) {
      saved.current = true;
      onDone({ score, correct, attempts, end_level: level });
    }
  }, [over, score, correct, attempts, level, onDone]);

  const answer = (given: string | null) => {
    if (over) return;
    const ok = given !== null && isCorrect(q, given);
    setAttempts((a) => a + 1);
    if (ok) {
      setCorrect((c) => c + 1);
      setScore((s) => s + points(q));
    }
    setFlash({ ok, answer: q.answer });
    setTimeout(() => setFlash(null), ok ? 350 : 1200);
    const next = adjust(level, streak, ok);
    setLevel(next.level);
    setStreak(next.streak);
    setQ(nextQuestion(rand.current, next.level));
    setInput("");
    inputRef.current?.focus();
  };

  return (
    <DialogPrimitive.Root open onOpenChange={(o) => !o && onClose()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Content
          aria-describedby={undefined}
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            inputRef.current?.focus();
          }}
          className="fixed inset-0 z-[60] flex h-[100dvh] w-screen flex-col bg-background outline-none"
        >
          <DialogPrimitive.Title className="sr-only">
            Mental maths sprint
          </DialogPrimitive.Title>
          <div className="flex items-center justify-between px-5 py-3 text-sm text-muted-foreground">
            <span className="tabular-nums">
              Level {level} · {score} pts
            </span>
            <span
              className={cn(
                "tabular-nums",
                left <= 10 && !over && "text-amber-300",
              )}
            >
              {over ? "Time" : `${left}s`}
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="rounded p-1 hover:bg-accent"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          <div className="h-1 bg-muted">
            <div
              className="h-full bg-indigo-400 transition-all duration-1000 ease-linear"
              style={{
                width: `${(Math.max(0, left) / SPRINT_SECONDS) * 100}%`,
              }}
            />
          </div>

          {!over ? (
            <form
              className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-start gap-5 px-5 pt-8 sm:justify-center sm:gap-6 sm:pt-0"
              onSubmit={(e) => {
                e.preventDefault();
                if (input.trim()) answer(input);
              }}
            >
              <div className="text-xs uppercase tracking-wide text-muted-foreground">
                {q.category === "trading"
                  ? "Trading maths"
                  : q.category === "percent"
                    ? "Percentages"
                    : "Arithmetic"}
              </div>
              <div className="text-2xl font-medium leading-snug sm:text-3xl">
                {q.prompt}
              </div>
              <input
                ref={inputRef}
                autoFocus
                inputMode="decimal"
                autoComplete="off"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                aria-label="Your answer"
                className="w-full rounded-lg border border-border bg-transparent px-4 py-3 text-2xl tabular-nums outline-none focus:border-foreground"
              />
              <div className="flex items-center justify-between text-sm">
                <span
                  className={cn(
                    "h-5",
                    flash?.ok && "text-emerald-400",
                    flash && !flash.ok && "text-red-400",
                  )}
                >
                  {flash ? (flash.ok ? "Right" : `It was ${flash.answer}`) : ""}
                </span>
                <span className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => answer(null)}
                    className="rounded-md border border-border px-3 py-1.5 text-muted-foreground hover:bg-accent"
                  >
                    Skip
                  </button>
                  <button
                    type="submit"
                    className="rounded-md bg-foreground px-3 py-1.5 text-background"
                  >
                    Enter
                  </button>
                </span>
              </div>
            </form>
          ) : (
            <div className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center gap-4 px-5 text-center">
              <div className="text-5xl font-medium tabular-nums">{score}</div>
              <div className="text-sm text-muted-foreground">
                {correct}/{attempts} right · reached level {level}
              </div>
              <div
                className={cn(
                  "text-sm",
                  score > best ? "text-emerald-400" : "text-muted-foreground",
                )}
              >
                {score > best
                  ? best > 0
                    ? `New best, up from ${best}`
                    : "First score on the board"
                  : `Best is ${best}`}
              </div>
              <button
                type="button"
                onClick={onClose}
                className="mx-auto mt-2 rounded-md border border-border px-4 py-2 text-sm hover:bg-accent"
              >
                Done
              </button>
            </div>
          )}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

export function MathsCard() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [playing, setPlaying] = useState(false);
  const [round, setRound] = useState(0);
  const today = todayISO();

  const load = useCallback(async () => {
    const { data } = await supabase
      .from("maths_sessions")
      .select("played_on, score, correct, attempts, end_level, created_at")
      .order("created_at", { ascending: false })
      .limit(200);
    setRows((data ?? []) as Row[]);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const save = useCallback(
    async (s: Omit<Session, "played_on">) => {
      if (s.attempts === 0) return;
      await supabase
        .from("maths_sessions")
        .insert({ played_on: todayISO(), ...s });
      load();
    },
    [load],
  );

  if (!rows) return null;
  const best = rows.reduce((m, r) => Math.max(m, r.score), 0);
  const todayBest = rows
    .filter((r) => r.played_on === today)
    .reduce((m, r) => Math.max(m, r.score), 0);
  const streak = playStreak(rows, today);
  // Best score per day, last 14 days, oldest first.
  const days = Array.from({ length: 14 }, (_, i) =>
    new Date(Date.parse(today + "T00:00:00Z") - (13 - i) * 86_400_000)
      .toISOString()
      .slice(0, 10),
  );
  const daily = days.map((d) =>
    rows
      .filter((r) => r.played_on === d)
      .reduce((m, r) => Math.max(m, r.score), 0),
  );
  const top = Math.max(1, ...daily);

  return (
    <section>
      <div className="flex items-baseline justify-between">
        <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          Mental maths
        </h3>
        <span
          className="flex items-center gap-1 text-xs text-muted-foreground"
          title="Days in a row with a round played"
        >
          <Flame className={cn("h-3 w-3", streak > 0 && "text-orange-400")} />
          {streak} day{streak === 1 ? "" : "s"}
        </span>
      </div>
      <div className="mt-2 flex items-end gap-3">
        <button
          type="button"
          onClick={() => {
            setRound((n) => n + 1);
            setPlaying(true);
          }}
          className={cn(
            "flex items-center gap-2 rounded-md border px-3 py-1.5 text-sm hover:bg-accent",
            todayBest === 0 ? "border-indigo-400/60" : "border-border",
          )}
        >
          <Calculator className="h-4 w-4" />{" "}
          {todayBest === 0 ? "60s sprint" : "Again"}
        </button>
        <div
          className="flex h-8 flex-1 items-end gap-0.5"
          aria-label="Best score per day, last 14 days"
        >
          {daily.map((v, i) => (
            <div
              key={days[i]}
              title={`${days[i]}: ${v || "not played"}`}
              className={cn(
                "flex-1 rounded-sm",
                v ? "bg-indigo-400/70" : "bg-muted",
              )}
              style={{ height: `${v ? Math.max(12, (v / top) * 100) : 8}%` }}
            />
          ))}
        </div>
      </div>
      <p className="mt-1 text-xs text-muted-foreground">
        Today {todayBest || "–"} · best {best || "–"}
      </p>
      {playing && (
        <Sprint
          key={round}
          start={startLevel(rows)}
          best={best}
          onDone={save}
          onClose={() => setPlaying(false)}
        />
      )}
    </section>
  );
}
