/**
 * Global Zustand store for Hercules.
 *
 * The store is the in-memory mirror of `hercules_user` localStorage. Writes
 * flow through `lib/storage.ts` so the persisted copy and the runtime copy
 * never drift. Components read via selectors and mutate via actions; they
 * never touch localStorage directly.
 */

import { create } from 'zustand';
import type {
  ChatTurn,
  HerculesProfile,
  Session,
  Toast,
  WorkoutPlan,
} from '../types';
import * as storage from '../lib/storage';

const MAX_CHAT_TURNS = 20;
const MAX_SESSIONS = 30;
const TOAST_DISMISS_MS = 5000;
const MAX_VISIBLE_TOASTS = 3;
const STORAGE_QUOTA_WARN_BYTES = 4 * 1024 * 1024; // 4MB of typical 5MB limit

function approximateStorageSize(): number {
  try {
    let total = 0;
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key) continue;
      const val = localStorage.getItem(key) ?? '';
      total += key.length + val.length;
    }
    return total * 2; // UTF-16 ≈ 2 bytes/char
  } catch {
    return 0;
  }
}

interface AppState {
  // Data (mirrors localStorage)
  profile: HerculesProfile | null;
  sessions: Session[];
  chatHistory: ChatTurn[];

  // UI state
  isLoading: boolean;
  activeWorkout: WorkoutPlan | null;
  activeWorkoutStartTime: number | null;
  toasts: Toast[];

  // Actions
  loadFromStorage: () => void;
  saveSession: (session: Session) => void;
  updateProfile: (profile: HerculesProfile) => void;
  addChatTurn: (turn: ChatTurn) => void;
  setActiveWorkout: (workout: WorkoutPlan | null, startTime?: number) => void;
  setIsLoading: (loading: boolean) => void;
  addToast: (toast: Omit<Toast, 'id'>) => void;
  dismissToast: (id: string) => void;
}

function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }
  return `t_${Date.now()}_${Math.random().toString(36).slice(2)}`;
}

export const useAppStore = create<AppState>((set, get) => ({
  profile: null,
  sessions: [],
  chatHistory: [],

  isLoading: false,
  activeWorkout: null,
  activeWorkoutStartTime: null,
  toasts: [],

  loadFromStorage: () => {
    const user = storage.getUser();
    if (!user) return;
    set({
      profile: user.profile,
      sessions: user.sessions ?? [],
      chatHistory: user.chatHistory ?? [],
    });
  },

  saveSession: (session) => {
    const ok = storage.saveSession(session);
    if (!ok) {
      get().addToast({
        type: 'error',
        message: 'Gagal menyimpan sesi latihan. Coba lagi.',
      });
      return;
    }
    set((state) => ({
      sessions: [session, ...state.sessions].slice(0, MAX_SESSIONS),
    }));
    if (approximateStorageSize() > STORAGE_QUOTA_WARN_BYTES) {
      get().addToast({
        type: 'warning',
        message:
          'Penyimpanan browser hampir penuh. Pertimbangkan untuk export backup di Pengaturan.',
      });
    }
  },

  updateProfile: (profile) => {
    const current = storage.getUser();
    const next = {
      profile,
      sessions: current?.sessions ?? get().sessions,
      chatHistory: current?.chatHistory ?? get().chatHistory,
      lastUpdated: new Date().toISOString(),
    };
    const ok = storage.saveUser(next);
    if (!ok) {
      get().addToast({
        type: 'error',
        message: 'Gagal menyimpan profil. Coba lagi.',
      });
      return;
    }
    set({ profile });
  },

  addChatTurn: (turn) => {
    set((state) => {
      const nextHistory = [...state.chatHistory, turn].slice(-MAX_CHAT_TURNS);
      const current = storage.getUser();
      if (current) {
        storage.saveUser({
          ...current,
          chatHistory: nextHistory,
          lastUpdated: new Date().toISOString(),
        });
      }
      return { chatHistory: nextHistory };
    });
  },

  setActiveWorkout: (workout, startTime) =>
    set({
      activeWorkout: workout,
      activeWorkoutStartTime: workout
        ? (startTime ?? Date.now())
        : null,
    }),

  setIsLoading: (loading) => set({ isLoading: loading }),

  addToast: (toast) => {
    const id = newId();
    set((state) => {
      // Keep at most MAX_VISIBLE_TOASTS — drop the oldest when full.
      const next = [...state.toasts, { ...toast, id }];
      const trimmed =
        next.length > MAX_VISIBLE_TOASTS ? next.slice(-MAX_VISIBLE_TOASTS) : next;
      return { toasts: trimmed };
    });
    setTimeout(() => {
      set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) }));
    }, TOAST_DISMISS_MS);
  },

  dismissToast: (id) => {
    set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) }));
  },
}));
