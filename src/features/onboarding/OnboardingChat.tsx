import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { useGemini } from '../../hooks/useGemini';
import { ONBOARDING_PROMPT } from '../../lib/prompts';
import { tryParseJSON } from '../../lib/gemini';
import type {
  ChatTurn,
  Equipment,
  Gender,
  Goal,
  HerculesProfile,
  Level,
} from '../../types';

interface OnboardingChatProps {
  onStepComplete: (step: number, value: string) => void;
  onProfileComplete: (profile: Omit<HerculesProfile, 'tdee'>) => void;
}

interface UIMessage {
  id: string;
  role: 'user' | 'model' | 'system-error';
  text: string;
  timestamp: number;
}

const JSON_INSTRUCTION = `\n\nKetika SEMUA data sudah terkumpul dan dikonfirmasi user, balas HANYA dengan JSON valid (tanpa preamble, tanpa markdown fence) sesuai schema:
{
  "name": string,
  "age": number,
  "gender": "male" | "female",
  "goal": "fat_loss" | "muscle_gain" | "strength" | "endurance" | "general",
  "level": "beginner" | "intermediate" | "advanced",
  "daysPerWeek": number,
  "equipment": Array<"gym_full" | "dumbbells" | "bodyweight" | "barbell_only">,
  "injuries": string | null,
  "weight_kg": number,
  "height_cm": number
}`;

const OPENING_USER_MESSAGE =
  'Mulai sesi onboarding. Sapa aku dengan satu kalimat hangat, lalu LANGSUNG eksekusi LANGKAH 1 (tanyakan nama panggilan, usia, dan jenis kelamin dalam satu pesan).';

function newId() {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `m_${Date.now()}_${Math.random().toString(36).slice(2)}`;
}

function isValidProfileShape(obj: unknown): obj is Omit<HerculesProfile, 'tdee'> {
  if (!obj || typeof obj !== 'object') return false;
  const v = obj as Record<string, unknown>;
  const validGenders: Gender[] = ['male', 'female'];
  const validGoals: Goal[] = ['fat_loss', 'muscle_gain', 'strength', 'endurance', 'general'];
  const validLevels: Level[] = ['beginner', 'intermediate', 'advanced'];
  const validEquipment: Equipment[] = ['gym_full', 'dumbbells', 'bodyweight', 'barbell_only'];

  if (typeof v.name !== 'string') return false;
  if (typeof v.age !== 'number') return false;
  if (typeof v.gender !== 'string' || !validGenders.includes(v.gender as Gender)) return false;
  if (typeof v.goal !== 'string' || !validGoals.includes(v.goal as Goal)) return false;
  if (typeof v.level !== 'string' || !validLevels.includes(v.level as Level)) return false;
  if (typeof v.daysPerWeek !== 'number') return false;
  if (!Array.isArray(v.equipment)) return false;
  if (!v.equipment.every((e) => typeof e === 'string' && validEquipment.includes(e as Equipment)))
    return false;
  if (v.injuries !== null && typeof v.injuries !== 'string') return false;
  if (typeof v.weight_kg !== 'number') return false;
  if (typeof v.height_cm !== 'number') return false;
  return true;
}

export function OnboardingChat({ onStepComplete, onProfileComplete }: OnboardingChatProps) {
  const systemPrompt = useMemo(() => ONBOARDING_PROMPT + JSON_INSTRUCTION, []);
  // Onboarding spans ~14–20 turns. The default 6-turn cap would drop
  // early answers (name, age, goal) by the time we get to weight/height,
  // making the model ask the same question twice. Bump it high enough
  // to keep the whole onboarding in context.
  const { send, isLoading, retryStatus } = useGemini({
    systemPrompt,
    maxHistoryTurns: 40,
  });

  const [messages, setMessages] = useState<UIMessage[]>([]);
  const [history, setHistory] = useState<ChatTurn[]>([]);
  const [input, setInput] = useState('');
  const [bootError, setBootError] = useState<string | null>(null);
  const [stepIndex, setStepIndex] = useState(0);
  const lastUserMessageRef = useRef<string>('');
  const bootedRef = useRef(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  /* ------------------------------------------- core flow */

  const handleAIResponse = useCallback(
    (text: string) => {
      const parsed = tryParseJSON(text);
      if (parsed && isValidProfileShape(parsed)) {
        onProfileComplete(parsed);
        return;
      }
      const msg: UIMessage = {
        id: newId(),
        role: 'model',
        text,
        timestamp: Date.now(),
      };
      setMessages((prev) => [...prev, msg]);
      setHistory((prev) => [...prev, { role: 'model', parts: [{ text }] }]);
    },
    [onProfileComplete]
  );

  const sendToGemini = useCallback(
    async (userMessage: string, attachedHistory: ChatTurn[]) => {
      lastUserMessageRef.current = userMessage;
      const result = await send(userMessage, attachedHistory);
      if (typeof result === 'string') {
        handleAIResponse(result);
      } else if (result && typeof result === 'object') {
        handleAIResponse(JSON.stringify(result));
      } else {
        const errMsg: UIMessage = {
          id: newId(),
          role: 'system-error',
          text:
            'Maaf, terjadi kesalahan saat menghubungi Hercules. Coba ulangi pesan terakhirmu.',
          timestamp: Date.now(),
        };
        setMessages((prev) => [...prev, errMsg]);
      }
    },
    [send, handleAIResponse]
  );

  /* ------------------------------------------- boot: opening message */

  useEffect(() => {
    if (bootedRef.current) return;
    bootedRef.current = true;
    void (async () => {
      try {
        await sendToGemini(OPENING_USER_MESSAGE, []);
      } catch (err) {
        setBootError(err instanceof Error ? err.message : 'Gagal memulai sesi.');
      }
    })();
  }, [sendToGemini]);

  /* ------------------------------------------- user input */

  const handleSend = useCallback(async () => {
    const trimmed = input.trim();
    if (!trimmed || isLoading) return;

    // Snapshot the history BEFORE adding the new user turn.
    // buildPayload() in gemini.ts appends `userMessage` to history itself —
    // if we passed the post-mutation history we'd duplicate the user turn
    // in Gemini's context, and the model would lose track of the conversation
    // (manifests as the model asking the same question twice).
    const priorHistory = history;

    const userTurn: ChatTurn = { role: 'user', parts: [{ text: trimmed }] };
    setHistory((h) => [...h, userTurn]);
    setMessages((prev) => [
      ...prev,
      { id: newId(), role: 'user', text: trimmed, timestamp: Date.now() },
    ]);
    setInput('');

    onStepComplete(stepIndex, trimmed);
    setStepIndex((s) => Math.min(s + 1, 7));

    await sendToGemini(trimmed, priorHistory);
  }, [input, isLoading, history, stepIndex, onStepComplete, sendToGemini]);

  const handleRetry = useCallback(async () => {
    if (!lastUserMessageRef.current || isLoading) return;
    setMessages((prev) => prev.filter((m) => m.role !== 'system-error'));
    await sendToGemini(lastUserMessageRef.current, history);
  }, [history, isLoading, sendToGemini]);

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSend();
    }
  }

  /* ------------------------------------------- auto-scroll + auto-focus */

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, isLoading]);

  useEffect(() => {
    if (!isLoading) inputRef.current?.focus();
  }, [isLoading]);

  /* ------------------------------------------- render */

  return (
    <section className="flex flex-col h-full bg-surface relative">
      {/* Header */}
      <header
        className="px-7 py-4 flex items-center gap-3 border-b border-thin"
        style={{ background: 'rgba(255,255,255,0.6)', backdropFilter: 'blur(8px)' }}
      >
        <div
          className="h-9 w-9 rounded-full gradient-accent flex items-center justify-center text-white font-mono-num text-[14px] relative"
          style={{ boxShadow: 'var(--shadow-glow-accent)' }}
        >
          H
          {isLoading && (
            <span
              aria-hidden
              className="absolute inset-0 rounded-full animate-pulse"
              style={{ boxShadow: '0 0 0 4px rgba(45,106,79,0.22)' }}
            />
          )}
        </div>
        <div className="flex-1">
          <div className="text-[14px] font-medium text-text leading-none">Hercules</div>
          <div className="text-[11px] text-muted mt-1 font-mono-num">
            {retryStatus
              ? `mencoba ulang… (${retryStatus.attempt}/${retryStatus.totalAttempts})`
              : isLoading
                ? 'sedang mengetik…'
                : 'siap menanyakan'}
          </div>
        </div>
      </header>

      {/* Messages */}
      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto px-7 py-6 flex flex-col gap-4 min-h-[360px]"
      >
        {bootError && (
          <ErrorBubble text={`Tidak dapat memulai sesi: ${bootError}`} onRetry={handleRetry} />
        )}

        {messages.map((m) => {
          if (m.role === 'user') return <UserBubble key={m.id} text={m.text} ts={m.timestamp} />;
          if (m.role === 'system-error')
            return <ErrorBubble key={m.id} text={m.text} onRetry={handleRetry} />;
          return <AiBubble key={m.id} text={m.text} ts={m.timestamp} />;
        })}

        {isLoading && <TypingBubble retryStatus={retryStatus} />}
      </div>

      {/* Input */}
      <div
        className="px-7 py-4 border-t border-thin"
        style={{ background: 'rgba(255,255,255,0.7)', backdropFilter: 'blur(8px)' }}
      >
        <div
          className="flex items-end gap-2 rounded-[12px] border-thin px-3 py-2 transition-all duration-150 focus-within:border-accent"
          style={{
            background: 'var(--surface)',
            boxShadow: 'var(--shadow-soft)',
          }}
        >
          <textarea
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Ketik jawabanmu… (Enter untuk kirim, Shift+Enter baris baru)"
            rows={1}
            disabled={isLoading}
            className="flex-1 resize-none bg-transparent text-[13px] leading-snug outline-none py-1.5 disabled:opacity-60"
            style={{ maxHeight: 120 }}
          />
          <button
            type="button"
            onClick={() => void handleSend()}
            disabled={isLoading || !input.trim()}
            aria-label="Kirim pesan"
            className="h-8 w-8 shrink-0 rounded-md flex items-center justify-center text-white transition-all duration-150 disabled:opacity-40 disabled:cursor-not-allowed active:scale-95"
            style={{
              background:
                'linear-gradient(135deg, var(--accent) 0%, var(--accent-dark) 100%)',
              boxShadow: 'var(--shadow-glow-accent)',
            }}
          >
            <svg viewBox="0 0 16 16" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8">
              <path d="M2.5 8 H13" strokeLinecap="round" />
              <path d="M9 4 L13 8 L9 12" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </div>
      </div>
    </section>
  );
}

/* ============================================================ bubbles */

function formatTime(ts: number) {
  const d = new Date(ts);
  return d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
}

function AiBubble({ text, ts }: { text: string; ts: number }) {
  return (
    <div className="flex flex-col items-start max-w-[78%]">
      <div
        className="px-4 py-2.5 text-[13.5px] leading-relaxed text-text whitespace-pre-wrap"
        style={{
          background: 'var(--surface2)',
          borderRadius: '4px 14px 14px 14px',
          boxShadow: 'var(--shadow-soft)',
        }}
      >
        {text}
      </div>
      <div className="text-[11px] text-muted mt-1 ml-1 font-mono-num">{formatTime(ts)}</div>
    </div>
  );
}

function UserBubble({ text, ts }: { text: string; ts: number }) {
  return (
    <div className="flex flex-col items-end max-w-[78%] self-end">
      <div
        className="px-4 py-2.5 text-[13.5px] leading-relaxed text-white whitespace-pre-wrap"
        style={{
          background:
            'linear-gradient(135deg, var(--accent) 0%, var(--accent-dark) 100%)',
          borderRadius: '14px 14px 4px 14px',
          boxShadow: 'var(--shadow-glow-accent)',
        }}
      >
        {text}
      </div>
      <div className="text-[11px] text-muted mt-1 mr-1 font-mono-num">{formatTime(ts)}</div>
    </div>
  );
}

function ErrorBubble({ text, onRetry }: { text: string; onRetry: () => void }) {
  return (
    <div className="flex flex-col items-start max-w-[78%]">
      <div
        className="px-4 py-2.5 text-[13px] leading-relaxed"
        style={{
          background: 'var(--warn-bg)',
          color: '#7a3414',
          border: '0.5px solid #f0c9ad',
          borderRadius: '4px 14px 14px 14px',
        }}
      >
        {text}
      </div>
      <button
        type="button"
        onClick={onRetry}
        className="text-[11px] text-accent2 hover:underline mt-1.5 ml-1 font-medium"
      >
        ↻ Coba Lagi
      </button>
    </div>
  );
}

function TypingBubble({ retryStatus }: { retryStatus: { attempt: number; totalAttempts: number; waitMs: number } | null }) {
  if (retryStatus) {
    const secs = Math.max(1, Math.round(retryStatus.waitMs / 1000));
    return (
      <div
        className="self-start px-4 py-2.5 flex items-center gap-2.5"
        style={{
          background: 'var(--warn-bg)',
          border: '0.5px solid #f0c9ad',
          borderRadius: '4px 14px 14px 14px',
        }}
      >
        <span
          className="block h-2 w-2 rounded-full bg-accent2 animate-pulse"
          aria-hidden
        />
        <span className="text-[12px]" style={{ color: '#7a3414' }}>
          Sedikit ramai di server Gemini — mencoba ulang dalam {secs}s…
        </span>
      </div>
    );
  }
  return (
    <div
      className="self-start px-4 py-3 flex items-center gap-1.5"
      style={{
        background: 'var(--surface2)',
        borderRadius: '4px 14px 14px 14px',
        boxShadow: 'var(--shadow-soft)',
      }}
      aria-label="Hercules sedang mengetik"
    >
      <Dot delay="0ms" />
      <Dot delay="160ms" />
      <Dot delay="320ms" />
    </div>
  );
}

function Dot({ delay }: { delay: string }) {
  return (
    <span
      className="block h-1.5 w-1.5 rounded-full bg-muted/70 animate-pulse"
      style={{ animationDelay: delay, animationDuration: '1s' }}
    />
  );
}
