/**
 * React hook wrapping lib/gemini.ts.
 *
 * Components MUST go through this hook (or another higher-level hook built
 * on top of it). Never import callGemini directly into components.
 *
 * Side effects on auth errors:
 *  - api_key_invalid: clear the stored key, set a sessionStorage flag so
 *    the ApiKeySetup screen can show its rejection banner, then redirect.
 *  - api_key_missing: redirect to /settings (where ApiKeySetup is shown).
 */

import { useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { callGemini, type RetryStatus } from '../lib/gemini';
import { getErrorMessage, isGeminiError } from '../lib/errors';
import { buildSystemPrompt } from '../lib/prompts';
import { clearApiKey } from '../lib/storage';
import { useAppStore } from '../store/useAppStore';
import type { ChatTurn } from '../types';

export const KEY_REJECTED_FLAG = 'hercules_key_rejected';

export interface UseGeminiOptions {
  systemPrompt?: string;
  expectJSON?: boolean;
  /** Override default history cap (6). Onboarding/coach can bump this. */
  maxHistoryTurns?: number;
}

export interface UseGeminiReturn {
  send: (message: string, history?: ChatTurn[]) => Promise<string | object | null>;
  isLoading: boolean;
  /** Non-null while an auto-retry is in flight (after a 429). */
  retryStatus: RetryStatus | null;
  error: string | null;
  clearError: () => void;
}

export function useGemini(options: UseGeminiOptions = {}): UseGeminiReturn {
  const { systemPrompt, expectJSON = false, maxHistoryTurns } = options;
  const navigate = useNavigate();
  const [isLoading, setIsLoading] = useState(false);
  const [retryStatus, setRetryStatus] = useState<RetryStatus | null>(null);
  const [error, setError] = useState<string | null>(null);

  const profile = useAppStore((s) => s.profile);
  const sessions = useAppStore((s) => s.sessions);

  const send = useCallback(
    async (message: string, history: ChatTurn[] = []) => {
      setIsLoading(true);
      setError(null);
      setRetryStatus(null);
      try {
        const resolvedSystemPrompt =
          systemPrompt ?? buildSystemPrompt(profile, sessions);
        const result = await callGemini({
          systemPrompt: resolvedSystemPrompt,
          history,
          userMessage: message,
          expectJSON,
          maxHistoryTurns,
          onRetry: (s) => setRetryStatus(s),
        });
        return result;
      } catch (err) {
        if (isGeminiError(err)) {
          setError(getErrorMessage(err.type));
          if (err.type === 'api_key_invalid') {
            clearApiKey();
            try {
              sessionStorage.setItem(KEY_REJECTED_FLAG, '1');
            } catch {
              /* sessionStorage may be unavailable in private mode */
            }
            navigate('/settings', { replace: true });
          } else if (err.type === 'api_key_missing') {
            navigate('/settings', { replace: true });
          }
        } else {
          setError(getErrorMessage('unknown'));
        }
        return null;
      } finally {
        setIsLoading(false);
        setRetryStatus(null);
      }
    },
    [systemPrompt, expectJSON, maxHistoryTurns, profile, sessions, navigate]
  );

  const clearError = useCallback(() => setError(null), []);

  return { send, isLoading, retryStatus, error, clearError };
}
