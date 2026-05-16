/**
 * localStorage gateway for Hercules.
 * Every read/write to browser storage must go through this module — never
 * touch `window.localStorage` directly from components or hooks.
 *
 * All functions are defensive: parse failures, quota errors, and private-
 * mode storage rejection are caught and surfaced as return values, never
 * thrown.
 */

import type { ActiveSessionSnapshot, HerculesUser, Session } from '../types';

export const STORAGE_KEY = 'hercules_user';
export const API_KEY_STORAGE = 'hercules_api_key';
export const ACTIVE_SESSION_KEY = 'hercules_active_session';
export const INSIGHT_CACHE_KEY = 'hercules_last_insight';

const MAX_SESSIONS = 30;
const TRIMMED_SESSIONS_ON_QUOTA = 15;

export function getUser(): HerculesUser | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as HerculesUser;
  } catch (err) {
    console.error('[storage] failed to parse hercules_user', err);
    return null;
  }
}

export function saveUser(data: HerculesUser): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    return true;
  } catch (err) {
    if (isQuotaError(err)) {
      try {
        const trimmed: HerculesUser = {
          ...data,
          sessions: data.sessions.slice(0, TRIMMED_SESSIONS_ON_QUOTA),
        };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
        return true;
      } catch (retryErr) {
        console.error('[storage] save failed even after trimming sessions', retryErr);
        return false;
      }
    }
    console.error('[storage] saveUser failed', err);
    return false;
  }
}

export function getApiKey(): string | null {
  try {
    return localStorage.getItem(API_KEY_STORAGE);
  } catch (err) {
    console.error('[storage] getApiKey failed', err);
    return null;
  }
}

export function saveApiKey(key: string): void {
  try {
    localStorage.setItem(API_KEY_STORAGE, key);
  } catch (err) {
    console.error('[storage] saveApiKey failed', err);
  }
}

export function clearApiKey(): void {
  try {
    localStorage.removeItem(API_KEY_STORAGE);
  } catch (err) {
    console.error('[storage] clearApiKey failed', err);
  }
}

export function saveSession(session: Session): boolean {
  const user = getUser();
  if (!user) return false;

  const nextSessions = [session, ...user.sessions].slice(0, MAX_SESSIONS);
  const updated: HerculesUser = {
    ...user,
    sessions: nextSessions,
    lastUpdated: new Date().toISOString(),
  };
  return saveUser(updated);
}

export function isStorageAvailable(): boolean {
  try {
    const probeKey = '__hercules_probe__';
    localStorage.setItem(probeKey, '1');
    localStorage.removeItem(probeKey);
    return true;
  } catch {
    return false;
  }
}

export function exportUserData(): string | null {
  const user = getUser();
  if (!user) return null;
  try {
    return JSON.stringify(user);
  } catch (err) {
    console.error('[storage] exportUserData failed', err);
    return null;
  }
}

/* ------------------------------------------------- active session snapshot */

export function getActiveSession(): ActiveSessionSnapshot | null {
  try {
    const raw = localStorage.getItem(ACTIVE_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ActiveSessionSnapshot;
    if (!parsed.workout || typeof parsed.startTime !== 'number') return null;
    return parsed;
  } catch (err) {
    console.error('[storage] getActiveSession failed', err);
    return null;
  }
}

export function saveActiveSession(snapshot: ActiveSessionSnapshot): void {
  try {
    localStorage.setItem(ACTIVE_SESSION_KEY, JSON.stringify(snapshot));
  } catch (err) {
    console.error('[storage] saveActiveSession failed', err);
  }
}

export function clearActiveSession(): void {
  try {
    localStorage.removeItem(ACTIVE_SESSION_KEY);
  } catch (err) {
    console.error('[storage] clearActiveSession failed', err);
  }
}

/* ------------------------------------------------- AI insight cache */

export interface CachedInsight {
  text: string;
  generatedAt: string;
}

export function getCachedInsight(): CachedInsight | null {
  try {
    const raw = localStorage.getItem(INSIGHT_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedInsight;
    if (typeof parsed.text !== 'string' || typeof parsed.generatedAt !== 'string') {
      return null;
    }
    return parsed;
  } catch (err) {
    console.error('[storage] getCachedInsight failed', err);
    return null;
  }
}

export function saveCachedInsight(text: string): void {
  try {
    const payload: CachedInsight = { text, generatedAt: new Date().toISOString() };
    localStorage.setItem(INSIGHT_CACHE_KEY, JSON.stringify(payload));
  } catch (err) {
    console.error('[storage] saveCachedInsight failed', err);
  }
}

export function clearCachedInsight(): void {
  try {
    localStorage.removeItem(INSIGHT_CACHE_KEY);
  } catch (err) {
    console.error('[storage] clearCachedInsight failed', err);
  }
}

export function importUserData(jsonString: string): { success: boolean; error?: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonString);
  } catch {
    return { success: false, error: 'File tidak valid' };
  }

  if (!isValidUserShape(parsed)) {
    return { success: false, error: 'Schema tidak cocok' };
  }

  const ok = saveUser(parsed);
  if (!ok) return { success: false, error: 'Gagal menyimpan data ke storage' };
  return { success: true };
}

/* ------------------------------------------------------------------ helpers */

function isQuotaError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  return (
    err.name === 'QuotaExceededError' ||
    err.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    /quota/i.test(err.message)
  );
}

function isValidUserShape(value: unknown): value is HerculesUser {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  if (!v.profile || typeof v.profile !== 'object') return false;
  const p = v.profile as Record<string, unknown>;
  const requiredProfileKeys: Array<keyof typeof p> = [
    'name',
    'age',
    'gender',
    'goal',
    'level',
    'daysPerWeek',
    'equipment',
    'weight_kg',
    'height_cm',
    'tdee',
  ];
  for (const key of requiredProfileKeys) {
    if (!(key in p)) return false;
  }
  if (!Array.isArray(v.sessions)) return false;
  if (!Array.isArray(v.chatHistory)) return false;
  if (typeof v.lastUpdated !== 'string') return false;
  return true;
}
