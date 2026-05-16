/**
 * Single gateway for every Gemini Flash API call in Hercules.
 *
 * Architecture rule: NO component, hook, or feature module is allowed to
 * call fetch('https://generativelanguage...') directly. All traffic flows
 * through `callGemini` so safety rules, retries, error mapping, and
 * payload shape stay consistent.
 */

import type { ChatTurn, GeminiErrorType } from '../types';
import { getApiKey } from './storage';
import { SAFETY_RULES } from './prompts';

/**
 * Model fallback chain. Free-tier quota in Gemini is enforced PER MODEL per
 * project per day. Pinning to a single model means: when that model's daily
 * quota is exhausted, the entire app stops working until midnight Pacific —
 * even though sibling models in the same family still have headroom.
 *
 * Strategy: try `GEMINI_MODELS[0]` first; if it returns a *persistent* 429
 * (i.e. still 429 after our standard retry window), cycle to the next model
 * in the list and try again. The user sees one transparent retry instead of
 * a hard failure.
 *
 * Order rationale:
 *   1. `gemini-2.5-flash-lite` — best RPM, lowest cost, fine quality
 *   2. `gemini-2.5-flash`       — better quality, lower RPM but separate quota bucket
 *   3. `gemini-flash-lite-latest` — alias fallback (may resolve to a newer model)
 */
export const GEMINI_MODELS = [
  'gemini-2.5-flash-lite',
  'gemini-2.5-flash',
  'gemini-flash-lite-latest',
] as const;
export const GEMINI_MODEL = GEMINI_MODELS[0];

function endpointFor(model: string): string {
  return `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
}

export const GEMINI_ENDPOINT = endpointFor(GEMINI_MODEL);

const MAX_JSON_RETRIES = 2;
const MAX_429_RETRIES = 2;
/** Hard cap on per-retry wait — Gemini sometimes returns 40s+ retryDelay
 * which would be a terrible UX. We cap at 3.5s and if that doesn't clear
 * the rate limit we surface the error so the user can decide. */
const RATE_LIMIT_WAIT_CAP_MS = 3500;
const RATE_LIMIT_DEFAULT_WAIT_MS = 1500;

interface GeminiThrowable {
  type: GeminiErrorType;
  message?: string;
}

function geminiError(type: GeminiErrorType, message?: string): GeminiThrowable {
  return { type, message };
}

export interface RetryStatus {
  attempt: number;
  totalAttempts: number;
  waitMs: number;
}

/** Extract retry-after delay from a 429 response body in seconds. */
async function parseRetryAfterMs(res: Response): Promise<number | null> {
  try {
    const body = await res.clone().json();
    const details = body?.error?.details;
    if (!Array.isArray(details)) return null;
    for (const d of details) {
      if (typeof d?.['@type'] === 'string' && d['@type'].includes('RetryInfo')) {
        const delay: unknown = d.retryDelay;
        if (typeof delay === 'string') {
          const m = delay.match(/^(\d+(?:\.\d+)?)s$/);
          if (m) return Math.round(parseFloat(m[1]) * 1000);
        }
      }
    }
  } catch {
    /* ignore */
  }
  return null;
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

/* ------------------------------------------------------------------ helpers */

export function tryParseJSON(text: string): object | null {
  if (!text) return null;
  try {
    const direct = JSON.parse(text);
    return direct && typeof direct === 'object' ? (direct as object) : null;
  } catch {
    // fall through
  }
  const match = text.match(/\{[\s\S]*\}/);
  if (match) {
    try {
      const extracted = JSON.parse(match[0]);
      return extracted && typeof extracted === 'object' ? (extracted as object) : null;
    } catch {
      return null;
    }
  }
  return null;
}

export function extractTextFromResponse(response: unknown): string {
  if (!response || typeof response !== 'object') return '';
  const candidates = (response as { candidates?: unknown }).candidates;
  if (!Array.isArray(candidates) || candidates.length === 0) return '';
  const first = candidates[0] as { content?: { parts?: Array<{ text?: string }> } };
  const parts = first?.content?.parts;
  if (!Array.isArray(parts) || parts.length === 0) return '';
  const text = parts[0]?.text;
  return typeof text === 'string' ? text : '';
}

export interface GeminiPayload {
  systemInstruction: { parts: Array<{ text: string }> };
  contents: ChatTurn[];
}

/**
 * Default conversation budget when the caller doesn't specify.
 * 6 turns ≈ 3 question/answer exchanges — fine for short coach Q&A,
 * too tight for multi-step onboarding (which should pass a higher
 * `maxHistoryTurns` so early context isn't dropped).
 */
export const DEFAULT_MAX_HISTORY_TURNS = 6;

export function buildPayload(
  systemPrompt: string,
  history: ChatTurn[],
  userMessage: string,
  maxHistoryTurns: number = DEFAULT_MAX_HISTORY_TURNS
): GeminiPayload {
  const fullSystemPrompt = `${systemPrompt}\n\n${SAFETY_RULES}`;
  const trimmedHistory = history.slice(-maxHistoryTurns);
  // Contract: `history` is PAST turns only — never includes the current
  // userMessage. Callers that mutate history before sending must snapshot
  // BEFORE adding the new user turn, or the message will be duplicated.
  const contents: ChatTurn[] = [
    ...trimmedHistory,
    { role: 'user', parts: [{ text: userMessage }] },
  ];
  return {
    systemInstruction: { parts: [{ text: fullSystemPrompt }] },
    contents,
  };
}

/* ------------------------------------------------------------------ main API */

export interface CallGeminiOptions {
  systemPrompt: string;
  history?: ChatTurn[];
  userMessage: string;
  expectJSON?: boolean;
  /** Override the default conversation-history cap. Default 6. */
  maxHistoryTurns?: number;
  /** Bypass the localStorage lookup and use this key directly. Intended for
   * pre-flight validation in ApiKeySetup so we don't have to persist a
   * potentially-invalid key just to test it. */
  apiKey?: string;
  /** Fired when an auto-retry is about to happen (after 429). UI can use
   * this to show "Mencoba ulang dalam Xs…" instead of a generic spinner. */
  onRetry?: (status: RetryStatus) => void;
  /** Override the model. Defaults to the fallback chain head. */
  model?: string;
  /** Internal — do not pass from feature code. */
  _retryCount?: number;
  _rateLimitRetries?: number;
  _modelIndex?: number;
}

export async function callGemini(
  options: CallGeminiOptions
): Promise<string | object> {
  const {
    systemPrompt,
    history = [],
    userMessage,
    expectJSON = false,
    maxHistoryTurns = DEFAULT_MAX_HISTORY_TURNS,
    onRetry,
    model,
    _retryCount = 0,
    _rateLimitRetries = 0,
    _modelIndex = 0,
  } = options;

  const apiKey = options.apiKey ?? getApiKey();
  if (!apiKey) {
    throw geminiError('api_key_missing');
  }

  const payload = buildPayload(systemPrompt, history, userMessage, maxHistoryTurns);
  const targetModel = model ?? GEMINI_MODELS[_modelIndex] ?? GEMINI_MODELS[0];
  const endpoint = endpointFor(targetModel);

  let res: Response;
  try {
    res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify(payload),
    });
  } catch (err) {
    throw geminiError('network_offline', err instanceof Error ? err.message : undefined);
  }

  if (!res.ok) {
    if (res.status === 401 || res.status === 403) {
      throw geminiError('api_key_invalid');
    }
    if (res.status === 429) {
      const parsed = await parseRetryAfterMs(res);
      // If Gemini suggests a long wait (>10s), this is likely a DAILY quota
      // exhaustion, not a per-minute RPM limit. Retrying the same model will
      // wait that long and still fail. Fast-track to the fallback model
      // (which has a separate quota bucket).
      const isDailyQuota = parsed !== null && parsed > 10_000;
      const canFallback = !model && _modelIndex < GEMINI_MODELS.length - 1;

      if (isDailyQuota && canFallback) {
        return callGemini({
          ...options,
          _rateLimitRetries: 0,
          _modelIndex: _modelIndex + 1,
        });
      }

      // Step 1: auto-retry with parsed retryDelay (capped) on the SAME model.
      if (_rateLimitRetries < MAX_429_RETRIES) {
        const waitMs = Math.min(parsed ?? RATE_LIMIT_DEFAULT_WAIT_MS, RATE_LIMIT_WAIT_CAP_MS);
        onRetry?.({
          attempt: _rateLimitRetries + 1,
          totalAttempts: MAX_429_RETRIES,
          waitMs,
        });
        await sleep(waitMs);
        return callGemini({
          ...options,
          _rateLimitRetries: _rateLimitRetries + 1,
        });
      }

      // Step 2: still 429 after retries → cycle to next model in fallback chain.
      if (canFallback) {
        return callGemini({
          ...options,
          _rateLimitRetries: 0,
          _modelIndex: _modelIndex + 1,
        });
      }
      throw geminiError('api_rate_limited');
    }
    if (res.status >= 500) {
      throw geminiError('api_server_error');
    }
    throw geminiError('api_server_error', `Unexpected HTTP ${res.status}`);
  }

  let json: unknown;
  try {
    json = await res.json();
  } catch {
    throw geminiError('parse_error', 'response was not valid JSON');
  }

  const text = extractTextFromResponse(json);

  if (!expectJSON) {
    return text;
  }

  const parsed = tryParseJSON(text);
  if (parsed) return parsed;

  if (_retryCount < MAX_JSON_RETRIES) {
    const reminder =
      '\n\nIMPORTANT: Your previous response was not valid JSON. Reply ONLY with valid JSON. No text before or after.';
    return callGemini({
      ...options,
      userMessage: userMessage + reminder,
      _retryCount: _retryCount + 1,
      // Reset rate-limit counter — a JSON-parse failure is a separate error
      // domain and shouldn't carry over 429 history (which could otherwise
      // cause the fallback chain to skip ahead prematurely).
      _rateLimitRetries: 0,
    });
  }

  throw geminiError('parse_error', 'Gemini did not return valid JSON after retries');
}
