import { useEffect, useState } from 'react';
import type { SetLog, WorkoutExercise } from '../../types';

interface ExerciseCardProps {
  exercise: WorkoutExercise;
  exerciseIndex: number;
  isActive: boolean;
  completedSets: number;
  logs: SetLog[];
  onSetComplete: (setIndex: number, reps: number, load_kg: number) => void;
}

/** Pull a sensible default rep count out of strings like "8-10", "10", "AMRAP". */
function parseRepsTarget(reps: string): number {
  const match = reps.match(/^(\d+)/);
  return match ? parseInt(match[1], 10) : 0;
}

export function ExerciseCard({
  exercise,
  exerciseIndex,
  isActive,
  completedSets,
  logs,
  onSetComplete,
}: ExerciseCardProps) {
  const allDone = completedSets >= exercise.sets;
  const activeSetIndex = allDone ? -1 : completedSets;

  return (
    <div
      className="rounded-[12px] transition-all duration-200 overflow-hidden"
      style={
        isActive && !allDone
          ? {
              background:
                'linear-gradient(180deg, var(--accent-light) 0%, var(--surface) 80%)',
              border: '2px solid var(--accent)',
              boxShadow: 'var(--shadow-glow-accent)',
            }
          : {
              background: allDone ? 'var(--surface)' : 'var(--surface)',
              border: '0.5px solid var(--border)',
              boxShadow: 'var(--shadow-soft)',
              opacity: allDone ? 0.7 : 1,
            }
      }
    >
      {/* Top section */}
      <div className="p-5 flex items-start gap-4">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1.5">
            <span className="font-mono-num text-[10px] uppercase tracking-[0.18em] text-muted">
              Gerakan {String(exerciseIndex).padStart(2, '0')}
            </span>
            {allDone && (
              <span
                className="text-[10px] font-mono-num uppercase tracking-wider px-1.5 py-0.5 rounded-full text-accent"
                style={{ background: 'var(--accent-light)' }}
              >
                Selesai ✓
              </span>
            )}
          </div>
          <h3 className="font-sans font-medium text-[18px] tracking-tight text-text leading-tight">
            {exercise.name}
          </h3>
          <p className="text-[12px] text-muted italic mt-1.5 leading-snug">
            {exercise.cue}
          </p>
        </div>

        <div className="text-right shrink-0">
          <div className="font-mono-num text-[22px] font-medium text-text leading-none">
            {exercise.load_kg > 0 ? `${exercise.load_kg}` : 'BW'}
            {exercise.load_kg > 0 && (
              <span className="text-[12px] text-muted font-mono-num ml-1">kg</span>
            )}
          </div>
          <div className="font-mono-num text-[12px] text-muted mt-1">
            {exercise.reps} reps
          </div>
        </div>
      </div>

      {/* Set chips row */}
      <div className="px-5 pb-5">
        <div className="flex flex-wrap items-center gap-1.5">
          {Array.from({ length: exercise.sets }).map((_, i) => {
            const status: 'done' | 'active' | 'pending' =
              i < completedSets
                ? 'done'
                : isActive && i === activeSetIndex
                  ? 'active'
                  : 'pending';
            return (
              <SetChip
                key={i}
                index={i}
                status={status}
                log={logs[i]}
              />
            );
          })}
        </div>

        {/* Inline input for the active set */}
        {isActive && !allDone && (
          <InlineSetInput
            key={activeSetIndex}
            targetReps={parseRepsTarget(exercise.reps)}
            targetLoad={exercise.load_kg}
            onConfirm={(reps, load) => onSetComplete(activeSetIndex, reps, load)}
          />
        )}
      </div>
    </div>
  );
}

/* ============================================================ set chip */

function SetChip({
  index,
  status,
  log,
}: {
  index: number;
  status: 'done' | 'active' | 'pending';
  log?: SetLog;
}) {
  if (status === 'done') {
    return (
      <div
        className="flex items-center gap-1 px-2.5 py-1 rounded-md text-white text-[11px] font-mono-num"
        style={{
          background:
            'linear-gradient(135deg, var(--accent) 0%, var(--accent-dark) 100%)',
          boxShadow: '0 2px 8px rgba(45,106,79,0.25)',
        }}
        title={log ? `${log.reps} reps × ${log.load_kg} kg` : undefined}
      >
        <svg
          viewBox="0 0 12 12"
          className="h-2.5 w-2.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
        >
          <path d="M2 6.5 L5 9 L10 3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <span>Set {index + 1}</span>
        {log && (
          <span className="opacity-80 ml-0.5">
            {log.reps}×{log.load_kg}
          </span>
        )}
      </div>
    );
  }

  if (status === 'active') {
    return (
      <div
        className="relative flex items-center gap-1 px-2.5 py-1 rounded-md text-accent text-[11px] font-mono-num font-medium bg-white"
        style={{
          border: '1.5px solid var(--accent)',
          boxShadow: '0 0 0 3px rgba(45,106,79,0.15)',
        }}
        aria-current="step"
      >
        <span
          aria-hidden
          className="absolute inset-[-3px] rounded-md animate-pulse pointer-events-none"
          style={{ boxShadow: '0 0 0 3px rgba(45,106,79,0.18)' }}
        />
        <span>Set {index + 1}</span>
      </div>
    );
  }

  return (
    <div
      className="px-2.5 py-1 rounded-md text-[11px] font-mono-num text-muted/60 border-thin"
      style={{ background: 'transparent' }}
    >
      Set {index + 1}
    </div>
  );
}

/* ============================================================ inline input */

function InlineSetInput({
  targetReps,
  targetLoad,
  onConfirm,
}: {
  targetReps: number;
  targetLoad: number;
  onConfirm: (reps: number, load: number) => void;
}) {
  const [reps, setReps] = useState<string>(targetReps > 0 ? String(targetReps) : '');
  const [load, setLoad] = useState<string>(String(targetLoad));

  useEffect(() => {
    setReps(targetReps > 0 ? String(targetReps) : '');
    setLoad(String(targetLoad));
  }, [targetReps, targetLoad]);

  function confirm() {
    const r = parseInt(reps, 10);
    const l = parseFloat(load);
    if (Number.isNaN(r) || r <= 0) return;
    if (Number.isNaN(l) || l < 0) return;
    onConfirm(r, l);
  }

  return (
    <div
      className="mt-4 p-3 rounded-md flex items-center gap-2 slide-up"
      style={{
        background: 'var(--surface)',
        border: '0.5px solid var(--border)',
        boxShadow: 'var(--shadow-soft)',
      }}
    >
      <NumberField label="Reps" value={reps} onChange={setReps} />
      <NumberField
        label="Beban"
        suffix="kg"
        value={load}
        onChange={setLoad}
        step="0.5"
      />
      <button
        type="button"
        onClick={confirm}
        className="ml-1 text-white text-[12px] font-medium rounded-md px-3.5 py-2 transition-all duration-150 active:scale-[0.98]"
        style={{
          background:
            'linear-gradient(135deg, var(--accent) 0%, var(--accent-dark) 100%)',
          boxShadow: 'var(--shadow-glow-accent)',
        }}
      >
        Catat Set ✓
      </button>
    </div>
  );
}

function NumberField({
  label,
  value,
  onChange,
  suffix,
  step,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  suffix?: string;
  step?: string;
}) {
  return (
    <label className="flex-1 flex flex-col gap-0.5">
      <span className="font-mono-num text-[9.5px] uppercase tracking-wider text-muted">
        {label}
      </span>
      <div
        className="flex items-baseline gap-1 rounded-md px-2 py-1.5 border-thin focus-within:border-accent transition-colors"
        style={{ background: 'var(--bg)' }}
      >
        <input
          type="number"
          inputMode="decimal"
          step={step ?? '1'}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="flex-1 bg-transparent outline-none font-mono-num text-[14px] text-text w-0"
        />
        {suffix && (
          <span className="font-mono-num text-[10.5px] text-muted">{suffix}</span>
        )}
      </div>
    </label>
  );
}
