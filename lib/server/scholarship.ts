import type { SupabaseClient } from '@supabase/supabase-js';
import type { LanguageModule, TodoItem } from '@/lib/supabase/types';
import { VISIBLE_TRACKS, trackByKey, type Lesson, type TrackKey } from '@/lib/study/tracks';
import { recentWindow, type ModuleStudy } from '@/lib/scholarship/study';
import { dayNumbers, type DayNumbers } from '@/lib/numerology';
import type { Rules } from '@/lib/rules';
import { minutesOfDay, todayISO } from '@/lib/utils/dates';

// The Study assistant's data (it was "Scholarship" while the user was at uni; the key
// stays so chat history keeps its home): self-study tracks, study goals, research
// notes, the language course and the user's numbers.

export type Goal = { id: string; title: string; due: string; track: TrackKey | 'language' | null };

export type TrackView = ModuleStudy & {
  title: string;
  done: number;
  total: number;
  next: Lesson | null;
  goals: Goal[];
  notes: number;
};

export type LanguageView = {
  language: string;
  completed: number;
  total: number;
  next: { id: string; module_number: number; title: string; focus_area: string } | null;
};

export type ScholarshipSummary = {
  today: string;
  numbers: DayNumbers;
  tracks: TrackView[];
  languages: LanguageView[];
  /** Minutes of language study (all languages) in the last 7 days. */
  languageRecentMin: number;
  undated: Goal[];
};

const londonDate = (iso: string) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(new Date(iso));

export async function scholarshipSummary(db: SupabaseClient, userId: string, rules: Rules, today = todayISO()): Promise<ScholarshipSummary> {
  const { from, to } = recentWindow(today);
  const [progressRes, notesRes, todosRes, planRes, langRes] = await Promise.all([
    db.from('study_progress').select('track, lesson_key').eq('user_id', userId),
    db.from('study_notes').select('track').eq('user_id', userId),
    db.from('todo_items').select('*').eq('user_id', userId).eq('completed', false).eq('category', 'study'),
    db.from('plan_items').select('module_key, start_time, end_time').eq('user_id', userId).eq('status', 'done').gte('plan_date', from).lte('plan_date', to).not('module_key', 'is', null),
    db.from('language_modules').select('id, language, module_number, title, focus_area, completed').eq('user_id', userId).order('module_number'),
  ]);

  const recent = new Map<string, number>();
  for (const p of (planRes.data ?? []) as { module_key: string; start_time: string; end_time: string }[]) {
    recent.set(p.module_key, (recent.get(p.module_key) ?? 0) + minutesOfDay(p.end_time) - minutesOfDay(p.start_time));
  }
  const doneKeys = new Set(((progressRes.data ?? []) as { track: string; lesson_key: string }[]).map((r) => `${r.track}/${r.lesson_key}`));
  const noteCount = new Map<string, number>();
  for (const n of (notesRes.data ?? []) as { track: string }[]) noteCount.set(n.track, (noteCount.get(n.track) ?? 0) + 1);

  const todos = (todosRes.data ?? []) as TodoItem[];
  const goals: Goal[] = todos
    .filter((t) => t.due_at)
    .map((t) => ({ id: t.id, title: t.title, due: londonDate(t.due_at!), track: t.module_key }))
    .sort((a, b) => a.due.localeCompare(b.due));
  const undated: Goal[] = todos.filter((t) => !t.due_at).map((t) => ({ id: t.id, title: t.title, due: '', track: t.module_key }));

  const tracks: TrackView[] = VISIBLE_TRACKS().map((t) => {
    const mine = goals.filter((g) => g.track === t.key && g.due >= today);
    const next = t.syllabus.find((l) => !doneKeys.has(`${t.key}/${l.key}`)) ?? null;
    return {
      key: t.key,
      short: t.short,
      title: t.title,
      nextDue: mine[0]?.due ?? null,
      recentMin: recent.get(t.key) ?? 0,
      done: t.syllabus.filter((l) => doneKeys.has(`${t.key}/${l.key}`)).length,
      total: t.syllabus.length,
      next,
      goals: mine,
      notes: noteCount.get(t.key) ?? 0,
    };
  });

  const lang = (langRes.data ?? []) as Pick<LanguageModule, 'id' | 'language' | 'module_number' | 'title' | 'focus_area' | 'completed'>[];
  const languages: LanguageView[] = Array.from(new Set(lang.map((l) => l.language)))
    .sort()
    .map((language) => {
      const mine = lang.filter((l) => l.language === language);
      const next = mine.find((l) => !l.completed) ?? null;
      return {
        language,
        completed: mine.filter((l) => l.completed).length,
        total: mine.length,
        next: next ? { id: next.id, module_number: next.module_number, title: next.title, focus_area: next.focus_area } : null,
      };
    });
  return {
    today,
    numbers: dayNumbers(today, rules.profile.birth_date),
    tracks,
    undated,
    languages,
    languageRecentMin: recent.get('language') ?? 0,
  };
}

/** With more than one language on the go, the daily language block alternates between them by date. */
export function languageForDay(languages: LanguageView[], today: string): LanguageView | undefined {
  const open = languages.filter((l) => l.next);
  if (open.length === 0) return undefined;
  const dayNumber = Math.floor(Date.parse(today + 'T00:00:00Z') / 86_400_000);
  return open[dayNumber % open.length];
}

/** What the planner needs: per-track goals/recent study (labelled with the next lesson), and the next language lesson. */
export async function studyInputs(db: SupabaseClient, userId: string, rules: Rules, today: string): Promise<{ study: ModuleStudy[]; languageTitle?: string }> {
  const s = await scholarshipSummary(db, userId, rules, today);
  return {
    // Tracks marked planned: false (Money) are taught on request only, unless a dated goal needs them.
    study: s.tracks
      .filter((t) => trackByKey(t.key)?.planned !== false || t.nextDue)
      .map(({ key, short, next, nextDue, recentMin }) => ({ key, short: next ? `${short}, ${next.title}` : short, nextDue, recentMin })),
    languageTitle: (() => {
      const l = languageForDay(s.languages, today);
      return l?.next ? `${l.language}, ${l.next.title}` : undefined;
    })(),
  };
}

export function describeScholarship(s: ScholarshipSummary): string {
  const lines: string[] = [];
  for (const t of s.tracks) {
    lines.push(
      `${t.short} [track ${t.key}]: ${t.done}/${t.total} lessons done; next: ${t.next ? `"${t.next.title}" (lesson_key ${t.next.key})` : 'syllabus finished, go deeper on what the user wants'}; studied ${t.recentMin} min in the last 7 days; ${t.notes} research notes; ` +
        (t.goals.length ? `goals: ${t.goals.map((g) => `${g.title} due ${g.due} id=${g.id}`).join('; ')}` : 'no dated goals')
    );
  }
  if (s.undated.length) lines.push(`Study goals with no date: ${s.undated.map((g) => `${g.title} id=${g.id}`).join('; ')}`);
  if (s.languages.length === 0) lines.push('Languages: no modules yet.');
  for (const l of s.languages) {
    lines.push(
      `${l.language}: ${l.completed}/${l.total} modules done. Next: ${l.next ? `#${l.next.module_number} "${l.next.title}" (${l.next.focus_area}) id=${l.next.id}` : 'all done, write the next module'}.`
    );
  }
  lines.push(`Language study, all languages: ${s.languageRecentMin} min in the last 7 days. Today's language block goes to: ${languageForDay(s.languages, s.today)?.language ?? 'none'}.`);
  return lines.join('\n');
}
