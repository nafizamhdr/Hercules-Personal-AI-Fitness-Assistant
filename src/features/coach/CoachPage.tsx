import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { useGemini } from '../../hooks/useGemini';
import { useAppStore } from '../../store/useAppStore';
import { buildSystemPrompt } from '../../lib/prompts';
import type { ChatTurn } from '../../types';

const SUGGESTIONS = [
  'Bagaimana teknik deadlift yang benar?',
  'Apa perbedaan high bar vs low bar squat?',
  'Bench press saya terasa di bahu, kenapa?',
  'Gerakan apa yang aman untuk cedera lutut?',
];

function formatTime(ts: number) {
  return new Date(ts).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
}

export function CoachPage() {
  const profile = useAppStore((s) => s.profile);
  const sessions = useAppStore((s) => s.sessions);
  const chatHistory = useAppStore((s) => s.chatHistory);
  const addChatTurn = useAppStore((s) => s.addChatTurn);

  const systemPrompt = useMemo(() => {
    if (!profile) return '';
    const base = buildSystemPrompt(profile, sessions);
    const injuriesNote = profile.injuries
      ? `Cedera/kondisi user: ${profile.injuries}.`
      : 'Tidak ada riwayat cedera tercatat.';
    return `${base}

MODE COACH:
Kamu adalah coach teknik gerakan untuk user level ${profile.level}.
- Sesuaikan kompleksitas penjelasan dengan level user (${profile.level}).
- Selalu berikan 2–3 cue teknis paling penting per penjelasan.
- ${injuriesNote} Berikan modifikasi atau peringatan yang relevan jika ada cedera. JANGAN rekomendasikan gerakan yang kontraindikasi.
- Bahasa Indonesia natural, ringkas. Hindari teori panjang — actionable saja.`;
  }, [profile, sessions]);

  const { send, isLoading, retryStatus } = useGemini({
    systemPrompt,
    maxHistoryTurns: 6,
  });

  const [input, setInput] = useState('');
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  const handleSend = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed || isLoading) return;

      const userTurn: ChatTurn = { role: 'user', parts: [{ text: trimmed }] };
      const priorHistory = chatHistory;
      addChatTurn(userTurn);
      setInput('');

      const result = await send(trimmed, priorHistory);
      if (typeof result === 'string' && result.length > 0) {
        addChatTurn({ role: 'model', parts: [{ text: result }] });
      } else if (result && typeof result === 'object') {
        addChatTurn({ role: 'model', parts: [{ text: JSON.stringify(result) }] });
      }
    },
    [chatHistory, addChatTurn, isLoading, send]
  );

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSend(input);
    }
  }

  // Auto-scroll
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [chatHistory, isLoading]);

  // Auto-focus after response
  useEffect(() => {
    if (!isLoading) inputRef.current?.focus();
  }, [isLoading]);

  if (!profile) return null;

  const isEmpty = chatHistory.length === 0;

  return (
    <div className="flex flex-col gap-4 h-[calc(100vh-56px)] -mt-2">
      {/* Header */}
      <div>
        <div className="font-mono-num text-[10px] uppercase tracking-[0.18em] text-muted mb-1">
          Coach
        </div>
        <h1 className="font-sans font-medium text-[22px] tracking-tight text-text leading-tight">
          Form &amp; Teknik Coach
        </h1>
        <p className="text-[12.5px] text-muted mt-1 max-w-md">
          Tanya apapun soal gerakan, cue teknis, atau modifikasi sesuai kondisimu.
        </p>
      </div>

      {/* Chat container */}
      <section
        className="surface flex-1 min-h-0 flex flex-col overflow-hidden"
        style={{ boxShadow: 'var(--shadow-soft)' }}
      >
        {/* Messages area */}
        <div
          ref={scrollRef}
          className="flex-1 min-h-0 overflow-y-auto px-5 py-5 flex flex-col gap-3"
        >
          {isEmpty ? (
            <EmptyChatSuggestions
              onPick={(prompt) => void handleSend(prompt)}
              disabled={isLoading}
            />
          ) : (
            chatHistory.map((turn, i) => {
              const text = turn.parts?.[0]?.text ?? '';
              if (turn.role === 'user') {
                return <UserBubble key={i} text={text} />;
              }
              return <CoachBubble key={i} text={text} />;
            })
          )}
          {isLoading && <TypingBubble retryStatus={retryStatus} />}
        </div>

        {/* Input */}
        <div
          className="px-4 py-3 border-t border-thin"
          style={{ background: 'rgba(255,255,255,0.6)', backdropFilter: 'blur(8px)' }}
        >
          <div
            className="flex items-end gap-2 rounded-[12px] border-thin px-3 py-2 transition-all duration-150 focus-within:border-accent"
            style={{ background: 'var(--surface)', boxShadow: 'var(--shadow-soft)' }}
          >
            <textarea
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={onKeyDown}
              placeholder="Tanya soal teknik, modifikasi gerakan, atau variasi…"
              rows={1}
              disabled={isLoading}
              className="flex-1 resize-none bg-transparent text-[13px] leading-snug outline-none py-1.5 disabled:opacity-60"
              style={{ maxHeight: 120 }}
              aria-label="Pesan ke coach"
            />
            <button
              type="button"
              onClick={() => void handleSend(input)}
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
    </div>
  );
}

/* ============================================================ helpers */

function EmptyChatSuggestions({
  onPick,
  disabled,
}: {
  onPick: (prompt: string) => void;
  disabled: boolean;
}) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-8 gap-4 flex-1">
      <div
        className="h-14 w-14 rounded-[14px] gradient-accent flex items-center justify-center text-white font-mono-num text-[22px]"
        style={{ boxShadow: 'var(--shadow-glow-accent)' }}
      >
        H
      </div>
      <div>
        <h2 className="font-sans font-medium text-[16px] text-text tracking-tight">
          Mulai dengan pertanyaan
        </h2>
        <p className="text-[12.5px] text-muted mt-1 max-w-sm">
          Coba salah satu di bawah atau tulis pertanyaanmu sendiri.
        </p>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 w-full max-w-xl">
        {SUGGESTIONS.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => onPick(s)}
            disabled={disabled}
            className="text-left text-[12.5px] text-text p-3 rounded-md border-thin hover:border-accent hover:bg-accent-light transition-all duration-150 active:scale-[0.99] disabled:opacity-50"
            style={{ background: 'var(--surface)' }}
          >
            {s}
          </button>
        ))}
      </div>
    </div>
  );
}

function UserBubble({ text }: { text: string }) {
  return (
    <div className="flex flex-col items-end self-end max-w-[78%]">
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
      <div className="text-[10px] text-muted mt-1 font-mono-num">{formatTime(Date.now())}</div>
    </div>
  );
}

function CoachBubble({ text }: { text: string }) {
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
    </div>
  );
}

function TypingBubble({ retryStatus }: { retryStatus: { waitMs: number; attempt: number; totalAttempts: number } | null }) {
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
        <span className="block h-2 w-2 rounded-full bg-accent2 animate-pulse" />
        <span className="text-[12px]" style={{ color: '#7a3414' }}>
          Mencoba ulang dalam {secs}s… ({retryStatus.attempt}/{retryStatus.totalAttempts})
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
      aria-label="Coach sedang mengetik"
    >
      <span className="block h-1.5 w-1.5 rounded-full bg-muted/70 animate-pulse" style={{ animationDelay: '0ms' }} />
      <span className="block h-1.5 w-1.5 rounded-full bg-muted/70 animate-pulse" style={{ animationDelay: '160ms' }} />
      <span className="block h-1.5 w-1.5 rounded-full bg-muted/70 animate-pulse" style={{ animationDelay: '320ms' }} />
    </div>
  );
}
