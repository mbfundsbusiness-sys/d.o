'use client';

import { useCallback, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import type { ScholarshipSummary } from '@/lib/server/scholarship';
import { MEANING } from '@/lib/numerology';
import { daysBetween } from '@/lib/scholarship/study';
import { apiGet } from '@/lib/api';
import { cn } from '@/lib/utils';
import type { PanelProps } from '@/components/chat/chat-view';

const hours = (min: number) => (min >= 60 ? `${Math.round((min / 60) * 10) / 10}h` : `${min}m`);

function dueLabel(today: string, due: string) {
  const d = daysBetween(today, due);
  if (d < 0) return { text: `${-d}d overdue`, urgent: true };
  if (d === 0) return { text: 'today', urgent: true };
  if (d === 1) return { text: 'tomorrow', urgent: true };
  return { text: `in ${d}d`, urgent: d <= 7 };
}

function Num({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="rounded-lg border border-border px-2 py-1.5 text-center">
      <div className="text-lg font-medium tabular-nums">{value}</div>
      <div className="text-[10px] uppercase tracking-wide text-muted-foreground">{label}</div>
    </div>
  );
}

export function ScholarshipPanel({ refreshKey, ask, draft }: PanelProps) {
  const [data, setData] = useState<ScholarshipSummary | null>(null);
  const [err, setErr] = useState(false);

  const load = useCallback(async () => {
    try {
      setData((await apiGet<{ summary: ScholarshipSummary }>('/api/scholarship')).summary);
      setErr(false);
    } catch {
      setErr(true);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load, refreshKey]);

  if (err) return <p className="p-5 text-sm text-muted-foreground">Couldn&apos;t load your study.</p>;
  if (!data) return <Loader2 className="m-5 h-4 w-4 animate-spin text-muted-foreground" />;

  const { numbers } = data;
  const p = numbers.profile;
  const goals = data.tracks
    .flatMap((t) => t.goals.map((g) => ({ ...g, track: t.short })))
    .sort((a, b) => a.due.localeCompare(b.due));

  return (
    <div className="flex flex-col gap-6 p-5">
      <section>
        <h2 className="mb-2 font-medium">Your numbers</h2>
        {p ? (
          <>
            <div className="grid grid-cols-4 gap-1.5">
              <Num label="Life Path" value={p.lifePath} />
              <Num label="Pers. Year" value={p.personalYear} />
              <Num label="Pers. Day" value={p.personalDay} />
              <Num label="Univ. Day" value={numbers.universalDay} />
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              Birthday {p.birthday} · {p.zodiac.element} {p.zodiac.animal} · today: {MEANING[p.personalDay]}
            </p>
          </>
        ) : (
          <button type="button" onClick={() => draft('My date of birth is ')} className="text-left text-xs text-amber-300 underline">
            Universal Day {numbers.universalDay}. Add your birth date for your personal numbers
          </button>
        )}
      </section>

      <section>
        <h3 className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">Tracks · study, last 7 days</h3>
        {data.tracks.map((t) => (
          <div key={t.key} className="py-2">
            <div className="flex items-baseline justify-between text-sm">
              <span className="truncate">{t.short}</span>
              <span className="text-xs tabular-nums text-muted-foreground">
                {t.done}/{t.total} ·{' '}
                <span className={cn(t.recentMin === 0 && 'text-amber-300')}>{hours(t.recentMin)}</span>
                {t.notes > 0 && ` · ${t.notes} note${t.notes === 1 ? '' : 's'}`}
              </span>
            </div>
            <div className="mt-1 h-1 overflow-hidden rounded bg-muted">
              <div className="h-full bg-indigo-400" style={{ width: `${(t.done / t.total) * 100}%` }} />
            </div>
            <button
              type="button"
              onClick={() => ask(t.next ? `Teach me the next ${t.short} lesson: ${t.next.title}` : `I've finished the ${t.short} syllabus. What should I go deeper on?`)}
              className="mt-2 w-full rounded-md border border-border px-3 py-2 text-left text-sm hover:bg-accent"
            >
              {t.next ? (
                <>
                  Next: <span className="text-muted-foreground">{t.next.title}</span>
                </>
              ) : (
                'Syllabus done. Go deeper'
              )}
            </button>
          </div>
        ))}
        <button type="button" onClick={() => draft('Notes from a Gary the Numbers Guy video: ')} className="mt-1 text-xs text-muted-foreground hover:text-foreground">
          + Save research notes
        </button>
      </section>

      <section>
        <div className="mb-2 flex items-center justify-between">
          <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Goals</h3>
          <button type="button" onClick={() => draft('Study goal: ')} className="text-xs text-muted-foreground hover:text-foreground">
            + Add
          </button>
        </div>
        {goals.length === 0 && <p className="text-sm text-muted-foreground">None set. Give a goal a date and I&apos;ll plan time for it.</p>}
        {goals.map((g) => {
          const due = dueLabel(data.today, g.due);
          return (
            <div key={g.id} className="flex items-baseline justify-between gap-3 py-1.5 text-sm">
              <span className="min-w-0 flex-1">
                <span className="block truncate">{g.title}</span>
                <span className="text-xs text-muted-foreground">{g.track}</span>
              </span>
              <span className={cn('shrink-0 text-xs tabular-nums', due.urgent ? 'text-amber-300' : 'text-muted-foreground')}>{due.text}</span>
            </div>
          );
        })}
      </section>

      <section>
        <div className="mb-2 flex items-baseline justify-between">
          <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Languages</h3>
          <span className="text-xs text-muted-foreground">{hours(data.languageRecentMin)} this week</span>
        </div>
        {data.languages.length === 0 && <p className="text-sm text-muted-foreground">No modules yet.</p>}
        {data.languages.map((lang) => (
          <div key={lang.language} className="py-2">
            <div className="flex items-baseline justify-between text-sm">
              <span>{lang.language}</span>
              <span className="text-xs text-muted-foreground">
                {lang.completed}/{lang.total} done
              </span>
            </div>
            <div className="mt-1 h-1 overflow-hidden rounded bg-muted">
              <div className="h-full bg-emerald-500" style={{ width: `${lang.total ? (lang.completed / lang.total) * 100 : 0}%` }} />
            </div>
            <button
              type="button"
              onClick={() => ask(lang.next ? `Teach me ${lang.language} module ${lang.next.module_number}: ${lang.next.title}` : `Write my next ${lang.language} module.`)}
              className="mt-2 w-full rounded-md border border-border px-3 py-2 text-left text-sm hover:bg-accent"
            >
              {lang.next ? (
                <>
                  Next: <span className="text-muted-foreground">#{lang.next.module_number} {lang.next.title}</span>
                </>
              ) : (
                'All done. Write the next module'
              )}
            </button>
          </div>
        ))}
      </section>
    </div>
  );
}
