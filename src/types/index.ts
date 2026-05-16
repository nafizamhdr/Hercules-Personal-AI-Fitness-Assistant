/**
 * Shared types for Hercules. All other modules import from here.
 * Named exports only — no defaults.
 */

export type Gender = 'male' | 'female';
export type Goal = 'fat_loss' | 'muscle_gain' | 'strength' | 'endurance' | 'general';
export type Level = 'beginner' | 'intermediate' | 'advanced';
export type Equipment = 'gym_full' | 'dumbbells' | 'bodyweight' | 'barbell_only';

export interface HerculesProfile {
  name: string;
  age: number;
  gender: Gender;
  goal: Goal;
  level: Level;
  daysPerWeek: number;
  equipment: Equipment[];
  injuries: string | null;
  weight_kg: number;
  height_cm: number;
  tdee: number;
}

export interface SessionExercise {
  name: string;
  sets: number;
  reps: number;
  load_kg: number;
}

export interface Session {
  date: string;
  workoutName: string;
  exercises: SessionExercise[];
  notes: string | null;
  duration_min: number;
}

export interface ChatTurn {
  role: 'user' | 'model';
  parts: Array<{ text: string }>;
}

export interface HerculesUser {
  profile: HerculesProfile;
  sessions: Session[];
  chatHistory: ChatTurn[];
  lastUpdated: string;
}

/* -------------------------------------------------------------------------
   Workout plan — used for the in-progress active workout in Zustand state.
   ------------------------------------------------------------------------- */
export interface WorkoutExercise {
  name: string;
  sets: number;
  reps: string;
  load_kg: number;
  rest_sec: number;
  cue: string;
}

export interface WorkoutPlan {
  workoutName: string;
  targetMuscles: string[];
  estimatedDuration_min: number;
  exercises: WorkoutExercise[];
  progressionNote: string;
}

/* -------------------------------------------------------------------------
   Active workout session — persisted in localStorage so the user can
   resume mid-workout after a refresh / browser crash.
   ------------------------------------------------------------------------- */
export interface SetLog {
  reps: number;
  load_kg: number;
}

export interface ActiveSessionSnapshot {
  workout: WorkoutPlan;
  startTime: number;
  /** Completed-set count per exercise index. */
  completedSets: Record<number, number>;
  /** Logged actuals per exercise index, in set order. */
  setLogs: Record<number, SetLog[]>;
  activeExerciseIndex: number;
}

/* -------------------------------------------------------------------------
   UI types
   ------------------------------------------------------------------------- */
export type ToastType = 'error' | 'warning' | 'success' | 'info';

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface Toast {
  id: string;
  type: ToastType;
  message: string;
  action?: ToastAction;
}

/* -------------------------------------------------------------------------
   Gemini error union type
   ------------------------------------------------------------------------- */
export type GeminiErrorType =
  | 'api_key_missing'
  | 'api_key_invalid'
  | 'api_rate_limited'
  | 'api_server_error'
  | 'network_offline'
  | 'parse_error';
