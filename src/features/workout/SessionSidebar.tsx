import { useEffect, useState } from 'react';
import type { Session, SetLog, WorkoutPlan } from '../../types';

interface SessionSidebarProps {
  workout: WorkoutPlan;
  setLogs: Record<number, SetLog[]>;
  completedSets: Record<number, number>;
  startTime: number;
  previousSession: Session | undefined;
}

function formatMMSS(totalSec: number): string {
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function calcVolume(setLogs: Record<number, SetLog[]>): number {
  let total = 0;
  for (const logs of Object.values(setLogs)) {
    for (const log of logs) {
      total += log.reps * log.load_kg;
    }
  }
  return total;
}

function calcDelta(currentLoad: number, prevLoad: number): { sign: 'up' | 'down' | 'flat'; diff: number } {
  if (prevLoad === 0) return { sign: 'flat', diff: 0 };
  const diff = currentLoad - prevLoad;
  if (Math.abs(diff) < 0.5) return { sign: 'flat', diff: 0 };
  return { sign: diff > 0 ? 'up' : 'down', diff: Math.abs(diff) };
}

export function SessionSidebar({
  workout,
  setLogs,
  completedSets,
  startTime,
  previousSession,
}: SessionSidebarProps) {
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const elapsedSec = Math.max(0, Math.floor((now - startTime) / 1000));
  const totalSets = workout.exercises.reduce((sum, ex) => sum + ex.sets, 0);
  const doneSets = Object.values(completedSets).reduce((a, b) => a + b, 0);
  const volume = calcVolume(setLogs);

  const progressPct = totalSets > 0 ? Math.min(100, Math.round((doneSets / totalSets) * 100)) : 0;
  const estimatedMs = workout.estimatedDuration_min * 60 * 1000;
  const remainingMs = Math.max(0, estimatedMs - (now - startTime));
  const estFinish = new Date(now + remainingMs).toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <aside className="w-[340px] shrink-0 flex flex-col gap-4">
      {/* Progress Hari Ini */}
      <div
        className="rounded-[12px] p-5 surface"
        style={{ boxShadow: 'var(--shadow-soft)' }}
      >
        <div className="font-mono-num text-[10px] uppercase tracking-wider text-muted mb-3">
          Progres Hari Ini
        </div>

        <div className="flex items-baseline gap-2">
          <div className="font-mono-num text-[34px] font-medium text-text leading-none tabular-nums">
            {volume.toLocaleString('id-ID')}
          </div>
          <div className="font-mono-num text-[11px] text-muted">kg · volume</div>
        </div>

        {/* Progress bar */}
        <div
          className="relative h-[6px] rounded-full overflow-hidden mt-4"
          style={{ background: 'var(--surface2)' }}
        >
          <div
            className="absolute inset-y-0 left-0 rounded-full transition-all duration-500"
            style={{
              width: `${progressPct}%`,
              background:
                'linear-gradient(90deg, var(--accent-light), var(--accent))',
              boxShadow: '0 0 8px rgba(45,106,79,0.4)',
            }}
          />
        </div>

        <div className="grid grid-cols-3 gap-2 mt-4 pt-4 border-t border-thin">
          <Stat label="Set" value={`${doneSets}/${totalSets}`} />
          <Stat label="Berjalan" value={formatMMSS(elapsedSec)} />
          <Stat label="Selesai" value={`~${estFinish}`} />
        </div>
      </div>

      {/* Sesi Sebelumnya — comparison */}
      {previousSession && (
        <div
          className="rounded-[12px] p-5 surface"
          style={{ boxShadow: 'var(--shadow-soft)' }}
        >
          <div className="font-mono-num text-[10px] uppercase tracking-wider text-muted mb-1">
            Sesi Sebelumnya
          </div>
          <div className="text-[13px] font-medium text-text mb-3">
            {previousSession.workoutName}
          </div>

          <ul className="flex flex-col gap-2">
            {workout.exercises.slice(0, 5).map((ex, idx) => {
              const prev = previousSession.exercises.find(
                (e) =>
                  e.name.toLowerCase().trim() === ex.name.toLowerCase().trim()
              );
              if (!prev) return null;
              const delta = calcDelta(ex.load_kg, prev.load_kg);
              return (
                <li key={idx} className="flex items-center justify-between text-[12px]">
                  <span className="text-text truncate mr-2">{ex.name}</span>
                  <span className="font-mono-num text-muted flex items-center gap-1.5 shrink-0">
                    <span>{prev.load_kg}kg</span>
                    <DeltaArrow {...delta} />
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {/* Catatan Gemini */}
      <div
        className="rounded-[12px] p-5"
        style={{
          background: 'var(--warn-bg)',
          border: '0.5px solid #f0c9ad',
          boxShadow: 'var(--shadow-soft)',
        }}
      >
        <div className="font-mono-num text-[10px] uppercase tracking-wider mb-2" style={{ color: '#9c3f1b' }}>
          Catatan Hercules
        </div>
        <p className="text-[12.5px] leading-relaxed" style={{ color: '#5e2d12' }}>
          {workout.progressionNote}
        </p>
      </div>
    </aside>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="font-mono-num text-[9.5px] uppercase tracking-wider text-muted">
        {label}
      </div>
      <div className="font-mono-num text-[13px] text-text mt-0.5 tabular-nums">{value}</div>
    </div>
  );
}

function DeltaArrow({ sign, diff }: { sign: 'up' | 'down' | 'flat'; diff: number }) {
  if (sign === 'flat') {
    return <span className="text-muted">—</span>;
  }
  const isUp = sign === 'up';
  return (
    <span className={isUp ? 'text-accent' : 'text-accent2'}>
      {isUp ? '↑' : '↓'} {diff}
    </span>
  );
}
