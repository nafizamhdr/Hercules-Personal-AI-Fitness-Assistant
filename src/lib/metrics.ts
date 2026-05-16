/**
 * Pure metric & analytics helpers over the `sessions` array.
 * No React. No localStorage. Used by Dashboard, ProgressPage, NextWorkoutCard.
 *
 * Conventions:
 * - "load × reps × sets" is our standard volume formula.
 * - Weeks are computed as 7-day windows from "now" (rolling), NOT calendar weeks,
 *   except `groupByISOWeek` which is used by StrengthChart axis.
 * - Functions accept an empty array and return safe defaults (0, null, []).
 */

import type { Goal, Session } from '../types';

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK_MS = 7 * DAY_MS;

/* ---------------------------------------------------------------- time utils */

export function startOfDay(date: Date): Date {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

/** ISO week label "M1..MN" reading from `weeks` weeks ago to this week. */
export function weekLabel(offsetFromNow: number): string {
  return `M${offsetFromNow + 1}`;
}

/* ---------------------------------------------------------------- volume */

export function sessionVolume(session: Session): number {
  let v = 0;
  for (const ex of session.exercises) {
    v += ex.load_kg * ex.reps * ex.sets;
  }
  return v;
}

export function totalVolume(sessions: Session[]): number {
  return sessions.reduce((sum, s) => sum + sessionVolume(s), 0);
}

/* ---------------------------------------------------------------- counts */

export function sessionsInRange(
  sessions: Session[],
  from: Date,
  to: Date
): Session[] {
  const f = from.getTime();
  const t = to.getTime();
  return sessions.filter((s) => {
    const ts = Date.parse(s.date);
    return ts >= f && ts < t;
  });
}

export function sessionsLastNDays(sessions: Session[], days: number): Session[] {
  const now = Date.now();
  return sessions.filter((s) => now - Date.parse(s.date) <= days * DAY_MS);
}

/* ---------------------------------------------------------------- weekly metrics */

export interface WeeklySessionStat {
  count: number;
  target: number;
  onTrack: boolean;
}

export function weeklySessionStat(
  sessions: Session[],
  daysPerWeekTarget: number
): WeeklySessionStat {
  const count = sessionsLastNDays(sessions, 7).length;
  return {
    count,
    target: daysPerWeekTarget,
    onTrack: count >= Math.floor(daysPerWeekTarget * 0.75),
  };
}

export interface WeeklyVolumeStat {
  thisWeek: number;
  prevWeek: number;
  /** Percent change vs previous week (-100 .. +∞). Returns null if no prev data. */
  deltaPct: number | null;
}

export function weeklyVolumeStat(sessions: Session[]): WeeklyVolumeStat {
  const now = Date.now();
  const thisWeek = sessions
    .filter((s) => now - Date.parse(s.date) <= WEEK_MS)
    .reduce((sum, s) => sum + sessionVolume(s), 0);
  const prevWeek = sessions
    .filter((s) => {
      const age = now - Date.parse(s.date);
      return age > WEEK_MS && age <= 2 * WEEK_MS;
    })
    .reduce((sum, s) => sum + sessionVolume(s), 0);
  const deltaPct = prevWeek > 0 ? ((thisWeek - prevWeek) / prevWeek) * 100 : null;
  return { thisWeek, prevWeek, deltaPct };
}

/* ---------------------------------------------------------------- 1RM */

/** Epley formula: 1RM ≈ load × (1 + reps/30) */
export function epley1RM(load_kg: number, reps: number): number {
  if (load_kg <= 0 || reps <= 0) return 0;
  return load_kg * (1 + reps / 30);
}

export interface OneRMResult {
  exercise: string;
  current: number;
  previous: number | null; // 4 weeks ago
  deltaKg: number | null;
}

/**
 * Return estimated 1RM for the user's most-logged exercise.
 * Uses the highest single set across all sessions for the "current" value.
 * "Previous" = highest 1RM estimate from 4+ weeks ago for the same exercise.
 */
export function strongestLift1RM(sessions: Session[]): OneRMResult | null {
  if (sessions.length === 0) return null;

  const counts = new Map<string, number>();
  for (const s of sessions) {
    for (const ex of s.exercises) {
      counts.set(ex.name, (counts.get(ex.name) ?? 0) + 1);
    }
  }
  let topName: string | null = null;
  let topCount = 0;
  for (const [name, c] of counts) {
    if (c > topCount) {
      topCount = c;
      topName = name;
    }
  }
  if (!topName) return null;

  const fourWeeksAgo = Date.now() - 4 * WEEK_MS;
  let current = 0;
  let previous = 0;
  let hasPrevious = false;

  for (const s of sessions) {
    const ts = Date.parse(s.date);
    for (const ex of s.exercises) {
      if (ex.name !== topName) continue;
      const oneRm = epley1RM(ex.load_kg, ex.reps);
      if (oneRm > current) current = oneRm;
      if (ts <= fourWeeksAgo && oneRm > previous) {
        previous = oneRm;
        hasPrevious = true;
      }
    }
  }

  return {
    exercise: topName,
    current: Math.round(current),
    previous: hasPrevious ? Math.round(previous) : null,
    deltaKg: hasPrevious ? Math.round(current - previous) : null,
  };
}

/* ---------------------------------------------------------------- streak */

export interface StreakResult {
  current: number;
  best: number;
}

/** Consecutive weeks with at least 1 session, counting backwards from now. */
export function streakWeeks(sessions: Session[]): StreakResult {
  if (sessions.length === 0) return { current: 0, best: 0 };

  const sorted = [...sessions].sort(
    (a, b) => Date.parse(b.date) - Date.parse(a.date)
  );

  const now = Date.now();
  const weekStamp = (ts: number) => Math.floor((now - ts) / WEEK_MS);

  // Set of week-offsets (0 = this week, 1 = last week, …) that contain ≥1 session.
  const weeksWithSession = new Set<number>();
  for (const s of sorted) {
    weeksWithSession.add(weekStamp(Date.parse(s.date)));
  }

  // Current streak: consecutive starting from 0
  let current = 0;
  let w = 0;
  while (weeksWithSession.has(w)) {
    current++;
    w++;
  }

  // Best streak: longest consecutive run in the set
  const sortedWeeks = [...weeksWithSession].sort((a, b) => a - b);
  let best = 0;
  let runStart = sortedWeeks[0] ?? 0;
  let runLen = 0;
  for (const wi of sortedWeeks) {
    if (wi === runStart + runLen) {
      runLen++;
    } else {
      best = Math.max(best, runLen);
      runStart = wi;
      runLen = 1;
    }
  }
  best = Math.max(best, runLen, current);

  return { current, best };
}

/* ---------------------------------------------------------------- chart data */

export interface ExerciseFreq {
  name: string;
  count: number;
}

export function topExercises(sessions: Session[], limit = 3): ExerciseFreq[] {
  const counts = new Map<string, number>();
  for (const s of sessions) {
    for (const ex of s.exercises) {
      counts.set(ex.name, (counts.get(ex.name) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, limit);
}

export interface WeekBucket {
  label: string;
  /** Anchor Date at start of the week window. */
  startDate: Date;
  sessions: Session[];
}

/**
 * Group sessions into the last `weeks` 7-day windows (rolling, newest first).
 * Index 0 = current week (last 7 days), index N = N weeks ago.
 * Output is oldest-first so charts render naturally left → right.
 */
export function groupByRollingWeek(
  sessions: Session[],
  weeks: number
): WeekBucket[] {
  const buckets: WeekBucket[] = [];
  const now = Date.now();
  for (let i = weeks - 1; i >= 0; i--) {
    const from = now - (i + 1) * WEEK_MS;
    const to = now - i * WEEK_MS;
    const inWindow = sessions.filter((s) => {
      const ts = Date.parse(s.date);
      return ts >= from && ts < to;
    });
    buckets.push({
      label: i === 0 ? 'Skg' : `M-${i}`,
      startDate: new Date(from),
      sessions: inWindow,
    });
  }
  return buckets;
}

/** Max load for a given exercise across a session set. 0 if none. */
export function maxLoadForExercise(sessions: Session[], name: string): number {
  let max = 0;
  for (const s of sessions) {
    for (const ex of s.exercises) {
      if (ex.name === name && ex.load_kg > max) max = ex.load_kg;
    }
  }
  return max;
}

/* ---------------------------------------------------------------- personal records */

export interface PR {
  exercise: string;
  load_kg: number;
  reps: number;
  date: string;
}

export function personalRecords(sessions: Session[]): PR[] {
  const best = new Map<string, PR>();
  for (const s of sessions) {
    for (const ex of s.exercises) {
      const current = best.get(ex.name);
      if (!current || ex.load_kg > current.load_kg) {
        best.set(ex.name, {
          exercise: ex.name,
          load_kg: ex.load_kg,
          reps: ex.reps,
          date: s.date,
        });
      }
    }
  }
  return [...best.values()].sort((a, b) => b.load_kg - a.load_kg);
}

/** Does this session contain a PR (a load > previous max for that exercise)? */
export function sessionHasPR(session: Session, olderSessions: Session[]): boolean {
  for (const ex of session.exercises) {
    const prevMax = maxLoadForExercise(olderSessions, ex.name);
    if (ex.load_kg > prevMax && prevMax > 0) return true;
    // If it's the first time logging this exercise with any load > 0, also a PR
    if (prevMax === 0 && ex.load_kg > 0) return true;
  }
  return false;
}

/* ---------------------------------------------------------------- next workout */

interface RotationStep {
  name: string;
  muscles: string[];
  estMin: number;
  prompt: string;
}

const ROTATIONS: Record<Goal, RotationStep[]> = {
  muscle_gain: [
    {
      name: 'Push Day',
      muscles: ['Dada', 'Bahu', 'Trisep'],
      estMin: 55,
      prompt: 'Buatkan workout Push Day (dada, bahu, trisep) untuk hari ini.',
    },
    {
      name: 'Pull Day',
      muscles: ['Punggung', 'Bisep'],
      estMin: 55,
      prompt: 'Buatkan workout Pull Day (punggung, bisep) untuk hari ini.',
    },
    {
      name: 'Leg Day',
      muscles: ['Paha', 'Glute', 'Betis'],
      estMin: 60,
      prompt: 'Buatkan workout Leg Day (paha, glute, betis) untuk hari ini.',
    },
  ],
  strength: [
    {
      name: 'Upper Strength',
      muscles: ['Dada', 'Punggung', 'Bahu'],
      estMin: 60,
      prompt: 'Buatkan workout strength fokus upper body (low rep, high load).',
    },
    {
      name: 'Lower Strength',
      muscles: ['Quad', 'Hamstring', 'Glute'],
      estMin: 60,
      prompt: 'Buatkan workout strength fokus lower body (low rep, high load).',
    },
    {
      name: 'Push Day',
      muscles: ['Dada', 'Bahu', 'Trisep'],
      estMin: 55,
      prompt: 'Buatkan workout Push Day fokus kekuatan.',
    },
  ],
  endurance: [
    {
      name: 'Cardio A',
      muscles: ['Full Body'],
      estMin: 45,
      prompt: 'Buatkan workout endurance/cardio menengah intensitas, ~45 menit.',
    },
    {
      name: 'Cardio B',
      muscles: ['HIIT', 'Core'],
      estMin: 35,
      prompt: 'Buatkan workout HIIT singkat dengan core finisher, ~35 menit.',
    },
    {
      name: 'Full Body Endurance',
      muscles: ['Full Body'],
      estMin: 45,
      prompt: 'Buatkan workout full body dengan ritme cepat untuk endurance.',
    },
  ],
  general: [
    {
      name: 'Full Body A',
      muscles: ['Compound', 'Full Body'],
      estMin: 50,
      prompt: 'Buatkan workout full body compound movements, seimbang.',
    },
    {
      name: 'Full Body B',
      muscles: ['Compound', 'Core'],
      estMin: 50,
      prompt: 'Buatkan workout full body fokus core dan stability.',
    },
    {
      name: 'Cardio Mix',
      muscles: ['Cardio', 'Mobility'],
      estMin: 40,
      prompt: 'Buatkan workout campuran kardio dan mobility, ringan-menengah.',
    },
  ],
  fat_loss: [
    {
      name: 'Full Body Burn A',
      muscles: ['Compound', 'Full Body'],
      estMin: 50,
      prompt:
        'Buatkan workout full body fat-loss dengan tempo cepat, kombinasi compound + finisher kardio.',
    },
    {
      name: 'Full Body Burn B',
      muscles: ['Core', 'Conditioning'],
      estMin: 45,
      prompt:
        'Buatkan workout fat-loss fokus core dan conditioning, banyak gerakan compound.',
    },
    {
      name: 'Cardio HIIT',
      muscles: ['HIIT', 'Conditioning'],
      estMin: 35,
      prompt: 'Buatkan HIIT singkat efektif untuk fat-loss, ~30-40 menit.',
    },
  ],
};

export interface NextWorkoutSuggestion {
  name: string;
  muscles: string[];
  estMin: number;
  prompt: string;
}

export function nextWorkoutSuggestion(
  sessions: Session[],
  goal: Goal
): NextWorkoutSuggestion {
  const rotation = ROTATIONS[goal];
  if (sessions.length === 0) {
    return rotation[0];
  }
  const lastName = sessions[0].workoutName.toLowerCase();
  // Find current index in rotation (by name match)
  let currentIdx = -1;
  for (let i = 0; i < rotation.length; i++) {
    if (lastName.includes(rotation[i].name.toLowerCase().split(' ')[0])) {
      currentIdx = i;
      break;
    }
  }
  const nextIdx = currentIdx === -1 ? 0 : (currentIdx + 1) % rotation.length;
  return rotation[nextIdx];
}

/* ---------------------------------------------------------------- formatting */

export function formatKg(value: number): string {
  if (value >= 1000) {
    return `${(value / 1000).toFixed(value >= 10000 ? 0 : 1)}k`;
  }
  return value.toLocaleString('id-ID');
}

export function formatDateIndo(iso: string): string {
  return new Date(iso).toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
  });
}

export function timeOfDayGreeting(date = new Date()): string {
  const h = date.getHours();
  if (h < 11) return 'Selamat pagi';
  if (h < 15) return 'Selamat siang';
  return 'Selamat sore';
}
