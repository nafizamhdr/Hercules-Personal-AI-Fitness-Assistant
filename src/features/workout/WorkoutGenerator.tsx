import { useEffect, useState, type KeyboardEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useGemini } from '../../hooks/useGemini';
import { useAppStore } from '../../store/useAppStore';
import { buildSystemPrompt } from '../../lib/prompts';
import { tryParseJSON } from '../../lib/gemini';
import type {
  Equipment,
  Goal,
  HerculesProfile,
  Session,
  WorkoutExercise,
  WorkoutPlan,
} from '../../types';

interface SuggestionChip {
  label: string;
  prompt: string;
  variant?: 'special';
}

const CHIPS: SuggestionChip[] = [
  { label: 'Push Day', prompt: 'Buatkan workout Push Day (dada, bahu, trisep).' },
  { label: 'Pull Day', prompt: 'Buatkan workout Pull Day (punggung, bisep).' },
  { label: 'Leg Day', prompt: 'Buatkan workout Leg Day (paha, glute, betis).' },
  { label: 'Full Body', prompt: 'Buatkan workout Full Body yang seimbang.' },
  {
    label: 'Kejutkan saya',
    prompt:
      'Buatkan workout yang menyenangkan dan segar — kejutkan aku dengan kombinasi gerakan yang menarik. Pertimbangkan area otot yang jarang aku latih belakangan ini.',
    variant: 'special',
  },
];

const GOAL_LABEL: Record<Goal, string> = {
  fat_loss: 'Turun Lemak',
  muscle_gain: 'Naik Massa',
  strength: 'Kekuatan',
  endurance: 'Endurance',
  general: 'Kebugaran Umum',
};

const TASK_INSTRUCTION = `\n\nTUGAS: Generate workout plan berdasarkan request user di pesan terakhir.
Pertimbangkan PROFIL dan 3 sesi terakhir untuk memastikan progressive overload dan variasi grup otot.
Patuhi SAFETY RULES (cek injuries, jangan naikkan volume > 20% dari minggu lalu, dst).

Balas HANYA dengan JSON valid (tanpa preamble, tanpa markdown fence) sesuai schema:
{
  "workoutName": string,
  "targetMuscles": string[],
  "estimatedDuration_min": number,
  "exercises": [
    {
      "name": string,
      "sets": number,
      "reps": string,
      "load_kg": number,
      "rest_sec": number,
      "cue": string
    }
  ],
  "progressionNote": string
}

Aturan tambahan:
- "reps": gunakan format "8-10", "10", atau "AMRAP".
- "rest_sec": umumnya 60–180.
- "cue": max 15 kata, instruksi teknis singkat yang actionable.
- "load_kg": untuk bodyweight, gunakan 0.
- "exercises": minimal 4, maksimal 8 gerakan.`;

function isValidWorkoutPlan(obj: unknown): obj is WorkoutPlan {
  if (!obj || typeof obj !== 'object') return false;
  const v = obj as Record<string, unknown>;
  if (typeof v.workoutName !== 'string') return false;
  if (!Array.isArray(v.targetMuscles)) return false;
  if (typeof v.estimatedDuration_min !== 'number') return false;
  if (typeof v.progressionNote !== 'string') return false;
  if (!Array.isArray(v.exercises) || v.exercises.length === 0) return false;
  return v.exercises.every((ex) => {
    if (!ex || typeof ex !== 'object') return false;
    const e = ex as Record<string, unknown>;
    return (
      typeof e.name === 'string' &&
      typeof e.sets === 'number' &&
      typeof e.reps === 'string' &&
      typeof e.load_kg === 'number' &&
      typeof e.rest_sec === 'number' &&
      typeof e.cue === 'string'
    );
  });
}

interface WorkoutGeneratorProps {
  profile: HerculesProfile;
  sessions: Session[];
}

export function WorkoutGenerator({ profile, sessions }: WorkoutGeneratorProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const setActiveWorkout = useAppStore((s) => s.setActiveWorkout);
  const addToast = useAppStore((s) => s.addToast);
  const [input, setInput] = useState('');
  const [error, setError] = useState<string | null>(null);

  // Receive suggested prompt from NextWorkoutCard. Auto-fill input then
  // clear the router state so a refresh doesn't keep pre-filling.
  useEffect(() => {
    const state = location.state as { suggestedPrompt?: string } | null;
    if (state?.suggestedPrompt) {
      setInput(state.suggestedPrompt);
      navigate(location.pathname, { replace: true, state: null });
    }
    // run once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const systemPrompt = buildSystemPrompt(profile, sessions) + TASK_INSTRUCTION;
  const { send, isLoading, retryStatus } = useGemini({
    systemPrompt,
    expectJSON: true,
    maxHistoryTurns: 6,
  });

  async function generate(prompt: string) {
    setError(null);
    const result = await send(prompt, []);
    if (!result) {
      setError('Gagal menghubungi Hercules. Coba lagi.');
      return;
    }
    const parsed =
      typeof result === 'object'
        ? result
        : (tryParseJSON(typeof result === 'string' ? result : '') as object | null);
    if (!parsed || !isValidWorkoutPlan(parsed)) {
      setError(
        'Format workout dari AI tidak valid. Coba lagi atau ganti request dengan lebih spesifik.'
      );
      return;
    }
    // No navigate() needed — user is already on /workout. The store update
    // triggers WorkoutPage to re-render and switch from generator → session
    // view automatically.
    setActiveWorkout(parsed);
    addToast({
      type: 'success',
      message: `Workout siap: ${parsed.workoutName}. Mulai latihan! 💪`,
    });
  }

  function handleChipClick(prompt: string) {
    if (isLoading) return;
    void generate(prompt);
  }

  function handleSubmit() {
    if (isLoading || !input.trim()) return;
    void generate(input.trim());
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  }

  const lastSession = sessions[0];

  return (
    <div className="max-w-[640px] mx-auto flex flex-col gap-6">
      {/* Hero */}
      <div
        className="relative overflow-hidden rounded-[14px] p-7 gradient-accent"
        style={{ boxShadow: 'var(--shadow-lift)' }}
      >
        <div
          aria-hidden
          className="absolute -right-20 -top-20 h-56 w-56 rounded-full opacity-30"
          style={{ background: 'rgba(255,255,255,0.4)', filter: 'blur(50px)' }}
        />
        <div className="relative">
          <div className="flex items-center gap-2 mb-3">
            <span className="font-mono-num text-[10px] uppercase tracking-[0.18em] text-white/70">
              Workout Generator
            </span>
            <span
              className="text-[10px] font-mono-num uppercase tracking-wider px-2 py-0.5 rounded-full"
              style={{
                background: 'rgba(255,255,255,0.15)',
                color: '#ffffff',
                border: '0.5px solid rgba(255,255,255,0.25)',
              }}
            >
              {GOAL_LABEL[profile.goal]}
            </span>
          </div>
          <h1 className="font-sans font-medium text-[26px] tracking-tight text-white leading-tight">
            Buat workout untuk hari ini.
          </h1>
          <p className="text-white/80 mt-2 text-[13.5px] max-w-md leading-relaxed">
            Pilih cepat di bawah atau deskripsikan sendiri (mis. &quot;chest &amp; triceps, 45 menit&quot;).
          </p>
        </div>
      </div>

      {/* Last session preview */}
      {lastSession && <LastSessionPreview session={lastSession} />}

      {/* Loading state with recap */}
      {isLoading && <LoadingPanel sessions={sessions} retryStatus={retryStatus} />}

      {/* Error */}
      {error && !isLoading && (
        <div
          className="rounded-[10px] p-4 text-[13px]"
          style={{
            background: 'var(--warn-bg)',
            border: '0.5px solid #f0c9ad',
            color: '#7a3414',
          }}
        >
          {error}
        </div>
      )}

      {/* Chips */}
      <div className="flex flex-wrap gap-2">
        {CHIPS.map((chip) => (
          <button
            key={chip.label}
            type="button"
            onClick={() => handleChipClick(chip.prompt)}
            disabled={isLoading}
            className={[
              'rounded-md px-3.5 py-2 text-[12.5px] font-medium transition-all duration-150 active:scale-[0.98]',
              'disabled:opacity-50 disabled:cursor-not-allowed',
              chip.variant === 'special'
                ? 'text-white'
                : 'text-text border-thin hover:border-accent hover:bg-accent-light',
            ].join(' ')}
            style={
              chip.variant === 'special'
                ? {
                    background:
                      'linear-gradient(135deg, var(--accent2) 0%, #9c3f1b 100%)',
                    boxShadow: '0 4px 14px rgba(199,91,42,0.22)',
                  }
                : { background: 'var(--surface)' }
            }
          >
            {chip.variant === 'special' ? `✨ ${chip.label}` : chip.label}
          </button>
        ))}
      </div>

      {/* Custom input */}
      <div
        className="rounded-[12px] border-thin px-3 py-2 transition-all duration-150 focus-within:border-accent"
        style={{
          background: 'var(--surface)',
          boxShadow: 'var(--shadow-soft)',
        }}
      >
        <div className="flex items-end gap-2">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Deskripsikan workout yang kamu mau…"
            rows={1}
            disabled={isLoading}
            className="flex-1 resize-none bg-transparent text-[13px] leading-snug outline-none py-2 disabled:opacity-60"
            style={{ maxHeight: 120 }}
          />
          <button
            type="button"
            onClick={handleSubmit}
            disabled={isLoading || !input.trim()}
            className="text-white text-[12.5px] font-medium rounded-md px-3.5 py-2 transition-all duration-150 disabled:opacity-40 disabled:cursor-not-allowed active:scale-[0.98]"
            style={{
              background:
                'linear-gradient(135deg, var(--accent) 0%, var(--accent-dark) 100%)',
              boxShadow: 'var(--shadow-glow-accent)',
            }}
          >
            Generate
          </button>
        </div>
      </div>

      <EquipmentHint equipment={profile.equipment} />
    </div>
  );
}

/* ============================================================ helpers */

function LastSessionPreview({ session }: { session: Session }) {
  const date = new Date(session.date).toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
  });
  const top = session.exercises.slice(0, 3);

  return (
    <div
      className="surface p-4"
      style={{ boxShadow: 'var(--shadow-soft)' }}
    >
      <div className="flex items-baseline justify-between mb-2">
        <div className="font-mono-num text-[10px] uppercase tracking-wider text-muted">
          Sesi Terakhir
        </div>
        <div className="font-mono-num text-[11px] text-muted">{date}</div>
      </div>
      <div className="text-[14px] font-medium text-text mb-2">{session.workoutName}</div>
      <div className="flex flex-col gap-1">
        {top.map((ex) => (
          <div
            key={ex.name}
            className="flex items-center justify-between text-[12px]"
          >
            <span className="text-text">{ex.name}</span>
            <span className="font-mono-num text-muted">
              {ex.sets}×{ex.reps} · {ex.load_kg} kg
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function LoadingPanel({
  sessions,
  retryStatus,
}: {
  sessions: Session[];
  retryStatus: { attempt: number; totalAttempts: number; waitMs: number } | null;
}) {
  const recent = sessions.slice(0, 3);
  const isRetrying = !!retryStatus;
  const retrySecs = retryStatus ? Math.max(1, Math.round(retryStatus.waitMs / 1000)) : 0;
  return (
    <div
      className="surface p-5 flex flex-col gap-3"
      style={{ boxShadow: 'var(--shadow-soft)' }}
    >
      <div className="flex items-center gap-2.5">
        <span className="relative flex h-2.5 w-2.5">
          <span
            className={`absolute inline-flex h-full w-full rounded-full opacity-60 animate-ping ${
              isRetrying ? 'bg-accent2' : 'bg-accent'
            }`}
          />
          <span
            className={`relative inline-flex h-2.5 w-2.5 rounded-full ${
              isRetrying ? 'bg-accent2' : 'bg-accent'
            }`}
          />
        </span>
        <span className="text-[13px] font-medium text-text">
          {isRetrying
            ? `Server sedang ramai — mencoba ulang dalam ${retrySecs}s… (${retryStatus.attempt}/${retryStatus.totalAttempts})`
            : 'Hercules sedang merancang workout untukmu…'}
        </span>
      </div>

      {recent.length > 0 && (
        <div className="border-t border-thin pt-3 mt-1">
          <div className="font-mono-num text-[10px] uppercase tracking-wider text-muted mb-2">
            Berdasarkan sesi terakhirmu
          </div>
          <ul className="flex flex-col gap-1">
            {recent.map((s, i) => (
              <li key={i} className="text-[12px] text-muted">
                <span className="text-text">{s.workoutName}</span>
                <span className="font-mono-num ml-2">
                  · {s.exercises.length} gerakan
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex flex-col gap-2 mt-1">
        <div className="h-2.5 rounded-md shimmer w-3/4" />
        <div className="h-2.5 rounded-md shimmer w-1/2" />
        <div className="h-2.5 rounded-md shimmer w-2/3" />
      </div>
    </div>
  );
}

const EQUIPMENT_LABEL: Record<Equipment, string> = {
  gym_full: 'Gym lengkap',
  dumbbells: 'Dumbbell',
  bodyweight: 'Bodyweight',
  barbell_only: 'Barbell',
};

function EquipmentHint({ equipment }: { equipment: Equipment[] }) {
  if (!equipment.length) return null;
  return (
    <div className="flex items-center gap-2 text-[11px] text-muted">
      <span className="font-mono-num uppercase tracking-wider">Equipment kamu:</span>
      {equipment.map((e) => (
        <span
          key={e}
          className="px-2 py-0.5 rounded-full border-thin"
          style={{ background: 'var(--surface)' }}
        >
          {EQUIPMENT_LABEL[e]}
        </span>
      ))}
    </div>
  );
}

// Silence unused import warning — WorkoutExercise is consumed indirectly via WorkoutPlan validation.
export type { WorkoutExercise };
