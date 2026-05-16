import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { useAppStore } from '../../store/useAppStore';
import { useGemini } from '../../hooks/useGemini';
import { buildSystemPrompt } from '../../lib/prompts';
import { calculateTDEE, getMacroTargets } from '../../lib/tdee';
import type { ChatTurn } from '../../types';

const SUGGESTIONS = [
  'Saya makan nasi 1 porsi, ayam goreng, dan sayur',
  'Berapa kalori 2 telur dadar dengan keju?',
  'Menu apa yang bagus untuk post-workout?',
];

interface ChatMessage {
  id: string;
  role: 'user' | 'model' | 'error';
  text: string;
}

function newId() {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `m_${Date.now()}_${Math.random().toString(36).slice(2)}`;
}

export function NutritionPage() {
  const profile = useAppStore((s) => s.profile);
  const sessions = useAppStore((s) => s.sessions);
  const updateProfile = useAppStore((s) => s.updateProfile);
  const addToast = useAppStore((s) => s.addToast);

  // IMPORTANT: useMemo must run on every render. Keep above the early
  // return below to obey Rules of Hooks.
  const macros = useMemo(() => {
    if (!profile) return null;
    return getMacroTargets(profile.tdee, profile.goal, profile.weight_kg);
  }, [profile]);

  if (!profile || !macros) return null;

  function handleRecalculate() {
    if (!profile) return;
    const fresh = calculateTDEE({
      weight_kg: profile.weight_kg,
      height_cm: profile.height_cm,
      age: profile.age,
      gender: profile.gender,
      daysPerWeek: profile.daysPerWeek,
    });
    updateProfile({ ...profile, tdee: fresh });
    addToast({ type: 'success', message: `TDEE diperbarui: ${fresh} kkal/hari` });
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div>
        <div className="font-mono-num text-[10px] uppercase tracking-[0.18em] text-muted mb-1">
          Nutrisi
        </div>
        <h1 className="font-sans font-medium text-[22px] tracking-tight text-text leading-tight">
          Target Energi &amp; Makro
        </h1>
      </div>

      {/* TDEE hero */}
      <section
        className="relative overflow-hidden rounded-[14px] p-6 gradient-accent"
        style={{ boxShadow: 'var(--shadow-lift)' }}
      >
        <div
          aria-hidden
          className="absolute -right-16 -top-16 h-48 w-48 rounded-full opacity-25 pointer-events-none"
          style={{ background: 'rgba(255,255,255,0.4)', filter: 'blur(50px)' }}
        />
        <div className="relative flex items-start justify-between gap-4 flex-wrap">
          <div>
            <div className="font-mono-num text-[10px] uppercase tracking-[0.18em] text-white/70 mb-2">
              TDEE · Total Daily Energy
            </div>
            <div className="flex items-baseline gap-2">
              <span className="font-mono-num text-[44px] font-medium text-white leading-none tabular-nums">
                {profile.tdee.toLocaleString('id-ID')}
              </span>
              <span className="font-mono-num text-[12px] text-white/70">kkal/hari</span>
            </div>
            <p className="text-[11.5px] text-white/75 mt-3 max-w-sm leading-relaxed">
              Berdasarkan {profile.weight_kg} kg · {profile.height_cm} cm · {profile.age} thn ·{' '}
              {profile.daysPerWeek} hari latihan/minggu
            </p>
          </div>
          <button
            type="button"
            onClick={handleRecalculate}
            className="text-[12px] font-medium px-3.5 py-2 rounded-md transition-all duration-150 active:scale-[0.98]"
            style={{
              background: 'rgba(255,255,255,0.15)',
              color: '#fff',
              border: '0.5px solid rgba(255,255,255,0.25)',
            }}
          >
            ↻ Recalculate
          </button>
        </div>
      </section>

      {/* Macro grid */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <MacroCard label="Kalori" value={macros.calories} unit="kkal" />
        <MacroCard label="Protein" value={macros.protein_g} unit="g" emphasized />
        <MacroCard label="Karbohidrat" value={macros.carbs_g} unit="g" />
        <MacroCard label="Lemak" value={macros.fat_g} unit="g" />
      </section>

      <FoodEstimatorChat
        profile={profile}
        sessions={sessions}
        macros={macros}
      />
    </div>
  );
}

function MacroCard({
  label,
  value,
  unit,
  emphasized,
}: {
  label: string;
  value: number;
  unit: string;
  emphasized?: boolean;
}) {
  return (
    <div
      className="rounded-[12px] p-5 transition-all duration-200 hover:-translate-y-[1px]"
      style={{
        background: 'var(--surface)',
        border: emphasized ? '2px solid var(--accent)' : '0.5px solid var(--border)',
        boxShadow: emphasized ? 'var(--shadow-glow-accent)' : 'var(--shadow-soft)',
      }}
    >
      <div className="font-mono-num text-[10px] uppercase tracking-wider text-muted">
        {label}
      </div>
      <div className="mt-2 flex items-baseline gap-1.5">
        <span className="font-mono-num font-medium text-[28px] leading-none text-text tabular-nums">
          {value.toLocaleString('id-ID')}
        </span>
        <span className="font-mono-num text-[11px] text-muted">{unit}</span>
      </div>
    </div>
  );
}

/* ============================================================ Food chat */

function FoodEstimatorChat({
  profile,
  sessions,
  macros,
}: {
  profile: NonNullable<ReturnType<typeof useAppStore.getState>['profile']>;
  sessions: ReturnType<typeof useAppStore.getState>['sessions'];
  macros: ReturnType<typeof getMacroTargets>;
}) {
  const systemPrompt = useMemo(() => {
    const base = buildSystemPrompt(profile, sessions);
    return `${base}

MODE NUTRITION ESTIMATOR:
Ketika user mendeskripsikan makanan yang dimakan:
- Estimasi kalori dan protein dengan akurat (gunakan rentang jika perlu).
- Berikan breakdown per item makanan dalam format mudah dibaca.
- Bandingkan total dengan target harian user: kalori ${macros.calories} kkal, protein ${macros.protein_g}g, karbo ${macros.carbs_g}g, lemak ${macros.fat_g}g.
- Jika ada kekurangan, sarankan makanan tambahan yang praktis (bukan supplement).
- Format: gunakan paragraf pendek dan bullet, BUKAN JSON.
- Bahasa Indonesia natural.`;
  }, [profile, sessions, macros]);

  const { send, isLoading, retryStatus } = useGemini({
    systemPrompt,
    maxHistoryTurns: 6,
  });

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [history, setHistory] = useState<ChatTurn[]>([]);
  const [input, setInput] = useState('');
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const handleSend = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed || isLoading) return;

      const userTurn: ChatTurn = { role: 'user', parts: [{ text: trimmed }] };
      const priorHistory = history;
      setHistory((h) => [...h, userTurn]);
      setMessages((m) => [...m, { id: newId(), role: 'user', text: trimmed }]);
      setInput('');

      const result = await send(trimmed, priorHistory);
      if (typeof result === 'string' && result.length > 0) {
        setHistory((h) => [...h, { role: 'model', parts: [{ text: result }] }]);
        setMessages((m) => [...m, { id: newId(), role: 'model', text: result }]);
      } else {
        setMessages((m) => [
          ...m,
          {
            id: newId(),
            role: 'error',
            text: 'Maaf, gagal mengestimasi. Coba lagi atau perbaiki deskripsi makananmu.',
          },
        ]);
      }
    },
    [history, isLoading, send]
  );

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSend(input);
    }
  }

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, isLoading]);

  const isEmpty = messages.length === 0;

  return (
    <section
      className="surface flex flex-col overflow-hidden"
      style={{ boxShadow: 'var(--shadow-soft)' }}
    >
      <div className="px-5 pt-5 pb-3">
        <div className="font-mono-num text-[10px] uppercase tracking-wider text-muted">
          Estimator Makanan
        </div>
        <p className="text-[12.5px] text-muted mt-1">
          Ceritakan apa yang kamu makan, Hercules estimasi kalori &amp; protein.
        </p>
      </div>

      <div
        ref={scrollRef}
        className="px-5 pb-3 min-h-[200px] max-h-[420px] overflow-y-auto flex flex-col gap-3"
      >
        {isEmpty ? (
          <div className="flex flex-col gap-2 py-2">
            {SUGGESTIONS.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => void handleSend(s)}
                disabled={isLoading}
                className="text-left text-[12.5px] text-text p-3 rounded-md border-thin hover:border-accent hover:bg-accent-light transition-all duration-150 active:scale-[0.99] disabled:opacity-50"
                style={{ background: 'var(--bg)' }}
              >
                {s}
              </button>
            ))}
          </div>
        ) : (
          messages.map((m) => {
            if (m.role === 'user') {
              return (
                <div key={m.id} className="self-end max-w-[80%]">
                  <div
                    className="px-4 py-2.5 text-[13px] leading-relaxed text-white whitespace-pre-wrap"
                    style={{
                      background:
                        'linear-gradient(135deg, var(--accent) 0%, var(--accent-dark) 100%)',
                      borderRadius: '14px 14px 4px 14px',
                      boxShadow: 'var(--shadow-glow-accent)',
                    }}
                  >
                    {m.text}
                  </div>
                </div>
              );
            }
            if (m.role === 'error') {
              return (
                <div key={m.id} className="self-start max-w-[80%]">
                  <div
                    className="px-4 py-2.5 text-[12.5px] leading-relaxed"
                    style={{
                      background: 'var(--warn-bg)',
                      color: '#7a3414',
                      border: '0.5px solid #f0c9ad',
                      borderRadius: '4px 14px 14px 14px',
                    }}
                  >
                    {m.text}
                  </div>
                </div>
              );
            }
            return (
              <div key={m.id} className="self-start max-w-[85%]">
                <div
                  className="px-4 py-2.5 text-[13px] leading-relaxed text-text whitespace-pre-wrap"
                  style={{
                    background: 'var(--surface2)',
                    borderRadius: '4px 14px 14px 14px',
                    boxShadow: 'var(--shadow-soft)',
                  }}
                >
                  {m.text}
                </div>
              </div>
            );
          })
        )}
        {isLoading && (
          <div
            className="self-start px-4 py-3 flex items-center gap-1.5"
            style={{
              background: retryStatus ? 'var(--warn-bg)' : 'var(--surface2)',
              border: retryStatus ? '0.5px solid #f0c9ad' : 'none',
              borderRadius: '4px 14px 14px 14px',
            }}
          >
            {retryStatus ? (
              <span className="text-[12px]" style={{ color: '#7a3414' }}>
                Mencoba ulang dalam {Math.round(retryStatus.waitMs / 1000)}s…
              </span>
            ) : (
              <>
                <span className="block h-1.5 w-1.5 rounded-full bg-muted/70 animate-pulse" />
                <span className="block h-1.5 w-1.5 rounded-full bg-muted/70 animate-pulse" style={{ animationDelay: '160ms' }} />
                <span className="block h-1.5 w-1.5 rounded-full bg-muted/70 animate-pulse" style={{ animationDelay: '320ms' }} />
              </>
            )}
          </div>
        )}
      </div>

      <div
        className="px-4 py-3 border-t border-thin"
        style={{ background: 'rgba(255,255,255,0.6)', backdropFilter: 'blur(8px)' }}
      >
        <div
          className="flex items-end gap-2 rounded-[12px] border-thin px-3 py-2 transition-all duration-150 focus-within:border-accent"
          style={{ background: 'var(--surface)', boxShadow: 'var(--shadow-soft)' }}
        >
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Deskripsikan makananmu…"
            rows={1}
            disabled={isLoading}
            className="flex-1 resize-none bg-transparent text-[13px] leading-snug outline-none py-1.5 disabled:opacity-60"
            style={{ maxHeight: 100 }}
            aria-label="Deskripsikan makanan"
          />
          <button
            type="button"
            onClick={() => void handleSend(input)}
            disabled={isLoading || !input.trim()}
            aria-label="Kirim deskripsi makanan"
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
