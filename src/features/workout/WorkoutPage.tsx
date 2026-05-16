import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppStore } from '../../store/useAppStore';
import * as storage from '../../lib/storage';
import type { Session, SetLog } from '../../types';
import { Modal } from '../../components/ui/Modal';
import { WorkoutGenerator } from './WorkoutGenerator';
import { ExerciseCard } from './ExerciseCard';
import { RestTimer } from './RestTimer';
import { SessionSidebar } from './SessionSidebar';

type ConfirmKind = 'finish' | 'regenerate' | null;

export function WorkoutPage() {
  const navigate = useNavigate();
  const profile = useAppStore((s) => s.profile);
  const sessions = useAppStore((s) => s.sessions);
  const activeWorkout = useAppStore((s) => s.activeWorkout);
  const activeWorkoutStartTime = useAppStore((s) => s.activeWorkoutStartTime);
  const setActiveWorkout = useAppStore((s) => s.setActiveWorkout);
  const saveSession = useAppStore((s) => s.saveSession);
  const addToast = useAppStore((s) => s.addToast);

  /* ----------------------------------------------- session-progress state */

  const [completedSets, setCompletedSets] = useState<Record<number, number>>({});
  const [setLogs, setSetLogs] = useState<Record<number, SetLog[]>>({});
  const [activeExerciseIndex, setActiveExerciseIndex] = useState(0);
  const [restMode, setRestMode] = useState<{
    afterExerciseIndex: number;
    duration: number;
  } | null>(null);
  const [confirm, setConfirm] = useState<ConfirmKind>(null);

  /* Restore session progress on mount if a snapshot exists. */
  const startTime = activeWorkoutStartTime ?? Date.now();

  useEffect(() => {
    if (!activeWorkout) return;
    const snap = storage.getActiveSession();
    if (snap && snap.workout.workoutName === activeWorkout.workoutName) {
      setCompletedSets(snap.completedSets || {});
      setSetLogs(snap.setLogs || {});
      setActiveExerciseIndex(snap.activeExerciseIndex ?? 0);
    }
    // run once per workout
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeWorkout?.workoutName]);

  /* Persist session-progress whenever it changes. */
  useEffect(() => {
    if (!activeWorkout) return;
    storage.saveActiveSession({
      workout: activeWorkout,
      startTime,
      completedSets,
      setLogs,
      activeExerciseIndex,
    });
  }, [activeWorkout, startTime, completedSets, setLogs, activeExerciseIndex]);

  /* ----------------------------------------------- previous session lookup */

  const previousSession: Session | undefined = useMemo(() => {
    if (!activeWorkout) return undefined;
    return (
      sessions.find(
        (s) =>
          s.workoutName.toLowerCase().trim() ===
          activeWorkout.workoutName.toLowerCase().trim()
      ) ?? sessions[0]
    );
  }, [sessions, activeWorkout]);

  /* ----------------------------------------------- summary for confirm modal
     IMPORTANT: this hook (like all hooks) must run on every render. Keep it
     above the conditional returns below — moving it after them violates the
     Rules of Hooks and white-screens the app when activeWorkout changes from
     null → set (different hook count between renders). */

  const summary = useMemo(() => {
    if (!activeWorkout) return null;
    const exercisesDone = Object.values(completedSets).filter((c) => c > 0).length;
    const setsDone = Object.values(completedSets).reduce((a, b) => a + b, 0);
    const elapsedMin = Math.max(1, Math.round((Date.now() - startTime) / 60000));
    return { exercisesDone, setsDone, elapsedMin };
  }, [completedSets, activeWorkout, startTime]);

  /* Guard: redirect away if no profile. Done via effect (NOT render) so we
     never call navigate() during a render pass — that produces a React
     Router warning and risks update-during-render loops. */
  useEffect(() => {
    if (!profile) navigate('/onboarding', { replace: true });
  }, [profile, navigate]);

  /* ----------------------------------------------- guards (conditional returns) */

  if (!profile) {
    return null;
  }

  if (!activeWorkout) {
    return <WorkoutGenerator profile={profile} sessions={sessions} />;
  }

  /* ----------------------------------------------- set log handler */

  function handleSetComplete(
    exerciseIndex: number,
    _setIndex: number,
    reps: number,
    load_kg: number
  ) {
    if (!activeWorkout) return;
    const exercise = activeWorkout.exercises[exerciseIndex];
    if (!exercise) return;

    const newLogs: Record<number, SetLog[]> = {
      ...setLogs,
      [exerciseIndex]: [...(setLogs[exerciseIndex] ?? []), { reps, load_kg }],
    };
    const newCompleted = {
      ...completedSets,
      [exerciseIndex]: (completedSets[exerciseIndex] ?? 0) + 1,
    };
    setSetLogs(newLogs);
    setCompletedSets(newCompleted);

    const doneInThis = newCompleted[exerciseIndex];
    const isLastSetInExercise = doneInThis >= exercise.sets;
    const isLastExercise = exerciseIndex >= activeWorkout.exercises.length - 1;

    if (isLastSetInExercise) {
      if (isLastExercise) {
        // All exercises done — no more rest, prompt to finish
        setRestMode(null);
        addToast({
          type: 'success',
          message: 'Semua gerakan selesai! Klik "Selesai Sesi" untuk simpan.',
        });
        return;
      }
      // Inter-exercise rest = 90s default
      setRestMode({ afterExerciseIndex: exerciseIndex, duration: 90 });
    } else {
      // Inter-set rest = exercise.rest_sec
      setRestMode({
        afterExerciseIndex: exerciseIndex,
        duration: exercise.rest_sec,
      });
    }
  }

  function handleRestDone(restAfterIndex: number) {
    setRestMode(null);
    // Was this rest "between sets" (same exercise) or "between exercises"?
    if (!activeWorkout) return;
    const exercise = activeWorkout.exercises[restAfterIndex];
    const doneInThis = completedSets[restAfterIndex] ?? 0;
    if (exercise && doneInThis >= exercise.sets) {
      // Advance to next exercise
      const next = Math.min(restAfterIndex + 1, activeWorkout.exercises.length - 1);
      setActiveExerciseIndex(next);
    }
  }

  function handleSkipRest(restAfterIndex: number) {
    handleRestDone(restAfterIndex);
  }

  /* ----------------------------------------------- finish + regenerate */

  function doFinish() {
    if (!activeWorkout) return;
    const elapsedMin = Math.max(
      1,
      Math.round((Date.now() - startTime) / 60000)
    );

    const sessionExercises = activeWorkout.exercises.map((ex, i) => {
      const logs = setLogs[i] ?? [];
      const avgReps =
        logs.length > 0
          ? Math.round(logs.reduce((a, b) => a + b.reps, 0) / logs.length)
          : 0;
      const avgLoad =
        logs.length > 0
          ? logs.reduce((a, b) => a + b.load_kg, 0) / logs.length
          : ex.load_kg;
      return {
        name: ex.name,
        sets: completedSets[i] ?? 0,
        reps: avgReps,
        load_kg: Number(avgLoad.toFixed(1)),
      };
    }).filter((e) => e.sets > 0);

    const session: Session = {
      date: new Date().toISOString(),
      workoutName: activeWorkout.workoutName,
      exercises: sessionExercises,
      notes: null,
      duration_min: elapsedMin,
    };

    saveSession(session);
    setActiveWorkout(null);
    storage.clearActiveSession();
    addToast({ type: 'success', message: 'Sesi berhasil disimpan! 💪' });
    navigate('/dashboard', { replace: true });
  }

  function doRegenerate() {
    setActiveWorkout(null);
    storage.clearActiveSession();
    setCompletedSets({});
    setSetLogs({});
    setActiveExerciseIndex(0);
    setRestMode(null);
  }

  /* ----------------------------------------------- render */

  const doneSets = Object.values(completedSets).reduce((a, b) => a + b, 0);

  return (
    <div className="flex gap-6 items-start">
      {/* Left column */}
      <div className="flex-1 min-w-0 flex flex-col gap-4">
        {/* Header */}
        <div
          className="relative overflow-hidden rounded-[14px] p-5 gradient-accent"
          style={{ boxShadow: 'var(--shadow-lift)' }}
        >
          <div
            aria-hidden
            className="absolute -right-16 -top-16 h-44 w-44 rounded-full opacity-25 pointer-events-none"
            style={{ background: 'rgba(255,255,255,0.4)', filter: 'blur(40px)' }}
          />
          <div className="relative flex items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="font-mono-num text-[10px] uppercase tracking-[0.18em] text-white/70 mb-2">
                Sesi Aktif
              </div>
              <h1 className="font-sans font-medium text-[24px] tracking-tight text-white leading-tight">
                {activeWorkout.workoutName}
              </h1>
              <div className="flex flex-wrap items-center gap-1.5 mt-2.5">
                {activeWorkout.targetMuscles.slice(0, 4).map((m) => (
                  <span
                    key={m}
                    className="text-[10.5px] font-mono-num uppercase tracking-wider px-2 py-0.5 rounded-full"
                    style={{
                      background: 'rgba(255,255,255,0.15)',
                      color: '#fff',
                      border: '0.5px solid rgba(255,255,255,0.25)',
                    }}
                  >
                    {m}
                  </span>
                ))}
                <span
                  className="text-[10.5px] font-mono-num uppercase tracking-wider px-2 py-0.5 rounded-full"
                  style={{
                    background: 'rgba(255,255,255,0.12)',
                    color: '#fff',
                    border: '0.5px solid rgba(255,255,255,0.2)',
                  }}
                >
                  ~{activeWorkout.estimatedDuration_min} min
                </span>
                <span
                  className="text-[10.5px] font-mono-num uppercase tracking-wider px-2 py-0.5 rounded-full"
                  style={{
                    background: 'rgba(255,255,255,0.12)',
                    color: '#fff',
                    border: '0.5px solid rgba(255,255,255,0.2)',
                  }}
                >
                  {activeWorkout.exercises.length} gerakan
                </span>
              </div>
            </div>

            <div className="flex flex-col gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setConfirm('regenerate')}
                className="text-[12px] text-white/85 hover:text-white px-3 py-1.5 rounded-md transition-all"
                style={{
                  background: 'rgba(255,255,255,0.08)',
                  border: '0.5px solid rgba(255,255,255,0.18)',
                }}
              >
                ↻ Regenerate
              </button>
              <button
                type="button"
                onClick={() => setConfirm('finish')}
                disabled={doneSets === 0}
                className="text-[12px] font-medium px-3 py-1.5 rounded-md transition-all active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed"
                style={{
                  background: '#fff',
                  color: 'var(--accent-dark)',
                  boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
                }}
              >
                Selesai Sesi
              </button>
            </div>
          </div>
        </div>

        {/* Exercise list with interleaved rest timer */}
        <div className="flex flex-col gap-3">
          {activeWorkout.exercises.map((exercise, i) => {
            const card = (
              <ExerciseCard
                key={`ex-${i}`}
                exercise={exercise}
                exerciseIndex={i + 1}
                isActive={i === activeExerciseIndex}
                completedSets={completedSets[i] ?? 0}
                logs={setLogs[i] ?? []}
                onSetComplete={(setIdx, reps, load) =>
                  handleSetComplete(i, setIdx, reps, load)
                }
              />
            );
            const showRestHere =
              restMode !== null && restMode.afterExerciseIndex === i;
            if (showRestHere) {
              return (
                <div key={`grp-${i}`} className="flex flex-col gap-3">
                  {card}
                  <RestTimer
                    duration={restMode.duration}
                    onSkip={() => handleSkipRest(i)}
                    onComplete={() => handleRestDone(i)}
                  />
                </div>
              );
            }
            return card;
          })}
        </div>
      </div>

      {/* Right column */}
      <SessionSidebar
        workout={activeWorkout}
        setLogs={setLogs}
        completedSets={completedSets}
        startTime={startTime}
        previousSession={previousSession}
      />

      {/* Modals */}
      <Modal
        open={confirm === 'finish'}
        title="Selesai latihan hari ini?"
        description={
          summary
            ? `${summary.exercisesDone} gerakan dengan ${summary.setsDone} set total · ~${summary.elapsedMin} menit.`
            : ''
        }
        primary={{ label: 'Ya, simpan sesi', onClick: doFinish }}
        secondary={{ label: 'Batal', onClick: () => setConfirm(null) }}
        onClose={() => setConfirm(null)}
      />
      <Modal
        open={confirm === 'regenerate'}
        title="Buat workout baru?"
        description="Semua progres set di sesi ini akan hilang dan kamu akan kembali ke layar generator."
        primary={{
          label: 'Ya, regenerate',
          onClick: () => {
            setConfirm(null);
            doRegenerate();
          },
          variant: 'danger',
        }}
        secondary={{ label: 'Batal', onClick: () => setConfirm(null) }}
        onClose={() => setConfirm(null)}
      />
    </div>
  );
}
