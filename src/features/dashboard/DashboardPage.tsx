import { Link, useNavigate } from 'react-router-dom';
import { useAppStore } from '../../store/useAppStore';
import {
  formatKg,
  strongestLift1RM,
  streakWeeks,
  timeOfDayGreeting,
  weeklySessionStat,
  weeklyVolumeStat,
} from '../../lib/metrics';
import { MetricCard } from './MetricCard';
import { StrengthChart } from './StrengthChart';
import { RecentSessions } from './RecentSessions';
import { AIInsightBox } from './AIInsightBox';
import { NextWorkoutCard } from './NextWorkoutCard';

export function DashboardPage() {
  const navigate = useNavigate();
  const profile = useAppStore((s) => s.profile);
  const sessions = useAppStore((s) => s.sessions);

  if (!profile) return null; // route guard handles redirect

  const greeting = timeOfDayGreeting();
  const todayLabel = new Date().toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

  // Week number since first session
  const oldest = sessions[sessions.length - 1];
  const weekNumber = oldest
    ? Math.max(
        1,
        Math.floor(
          (Date.now() - Date.parse(oldest.date)) / (7 * 24 * 60 * 60 * 1000)
        ) + 1
      )
    : 1;

  // Metrics
  const weekly = weeklySessionStat(sessions, profile.daysPerWeek);
  const vol = weeklyVolumeStat(sessions);
  const oneRm = strongestLift1RM(sessions);
  const streak = streakWeeks(sessions);

  const volDelta = vol.deltaPct === null
    ? undefined
    : {
        value: `${vol.deltaPct > 0 ? '+' : ''}${vol.deltaPct.toFixed(0)}% dari minggu lalu`,
        direction:
          vol.deltaPct > 1 ? ('up' as const) :
          vol.deltaPct < -1 ? ('down' as const) :
          ('neutral' as const),
      };

  const oneRmDelta =
    oneRm && oneRm.deltaKg !== null
      ? {
          value: `${oneRm.deltaKg > 0 ? '+' : ''}${oneRm.deltaKg} kg vs 4 minggu lalu`,
          direction:
            oneRm.deltaKg > 0 ? ('up' as const) :
            oneRm.deltaKg < 0 ? ('down' as const) :
            ('neutral' as const),
        }
      : undefined;

  const streakDelta =
    streak.best > streak.current
      ? {
          value: `Best: ${streak.best} minggu`,
          direction: 'neutral' as const,
        }
      : streak.current > 0
        ? { value: 'Personal best!', direction: 'up' as const }
        : undefined;

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <header className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="font-sans font-medium text-[26px] tracking-tight text-text leading-tight">
            {greeting}, {profile.name}.
          </h1>
          <div className="flex items-center gap-2 mt-1.5 text-[12px]">
            <span className="text-muted">{todayLabel}</span>
            <span className="text-muted" aria-hidden>·</span>
            <span className="font-mono-num text-muted">Minggu {weekNumber}</span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Link
            to="/progress"
            className="text-[12.5px] font-medium px-3.5 py-2 rounded-md text-text border-thin transition-all hover:bg-surface2"
            style={{ background: 'var(--surface)' }}
          >
            Lihat Progres AI
          </Link>
          <button
            type="button"
            onClick={() => navigate('/workout')}
            className="text-white text-[12.5px] font-medium rounded-md px-3.5 py-2 transition-all duration-150 active:scale-[0.98]"
            style={{
              background:
                'linear-gradient(135deg, var(--accent) 0%, var(--accent-dark) 100%)',
              boxShadow: 'var(--shadow-glow-accent)',
            }}
          >
            + Log Sesi
          </button>
        </div>
      </header>

      {/* Metric cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <MetricCard
          label="Sesi Minggu Ini"
          icon="◎"
          value={`${weekly.count}`}
          unit={`/ ${weekly.target}`}
          delta={{
            value: weekly.onTrack ? 'On track' : 'Di bawah target',
            direction: weekly.onTrack ? 'up' : 'down',
          }}
        />
        <MetricCard
          label="Volume Minggu Ini"
          icon="◇"
          value={vol.thisWeek > 0 ? formatKg(vol.thisWeek) : '–'}
          unit="kg"
          delta={volDelta}
        />
        <MetricCard
          label={oneRm ? `1RM · ${oneRm.exercise.split(' ').slice(0, 2).join(' ')}` : '1RM Terkuat'}
          icon="◭"
          value={oneRm ? oneRm.current : '–'}
          unit="kg"
          delta={oneRmDelta}
        />
        <MetricCard
          label="Streak"
          icon="◉"
          value={streak.current}
          unit="minggu"
          delta={streakDelta}
          hero={streak.current >= 2}
        />
      </div>

      {/* Content grid */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-5">
        {/* Main column */}
        <div className="flex flex-col gap-5 min-w-0">
          {/* Strength chart card */}
          <div
            className="surface p-5"
            style={{ boxShadow: 'var(--shadow-soft)' }}
          >
            <div className="flex items-baseline justify-between mb-4">
              <div className="font-mono-num text-[10px] uppercase tracking-wider text-muted">
                Tren Kekuatan · 8 Minggu
              </div>
              <Link
                to="/progress"
                className="text-[11px] text-accent hover:text-accent-dark font-medium"
              >
                Detail →
              </Link>
            </div>
            <StrengthChart sessions={sessions} weeks={8} />
          </div>

          {/* AI Insight */}
          <AIInsightBox sessions={sessions} profile={profile} />
        </div>

        {/* Right sidebar */}
        <aside className="flex flex-col gap-4 min-w-0">
          <NextWorkoutCard sessions={sessions} profile={profile} />
          <RecentSessions sessions={sessions} limit={5} />
        </aside>
      </div>
    </div>
  );
}
