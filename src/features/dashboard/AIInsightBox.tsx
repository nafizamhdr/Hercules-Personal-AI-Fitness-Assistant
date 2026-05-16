import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useGemini } from '../../hooks/useGemini';
import { useAppStore } from '../../store/useAppStore';
import {
  getCachedInsight,
  saveCachedInsight,
  type CachedInsight,
} from '../../lib/storage';
import { PROGRESS_PROMPT, buildSystemPrompt } from '../../lib/prompts';
import type { HerculesProfile, Session } from '../../types';

interface AIInsightBoxProps {
  sessions: Session[];
  profile: HerculesProfile;
  /** Force a fresh fetch ignoring the cache. */
  forceRefresh?: boolean;
  onRefreshDone?: () => void;
}

const CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function isStale(generatedAt: string): boolean {
  const age = Date.now() - Date.parse(generatedAt);
  return age > CACHE_TTL_MS || Number.isNaN(age);
}

export function AIInsightBox({
  sessions,
  profile,
  forceRefresh,
  onRefreshDone,
}: AIInsightBoxProps) {
  const addToast = useAppStore((s) => s.addToast);
  const [cached, setCached] = useState<CachedInsight | null>(() => getCachedInsight());
  const [error, setError] = useState<string | null>(null);
  const firstRunRef = useRef(true);

  const systemPrompt =
    buildSystemPrompt(profile, sessions.slice(0, 20)) + '\n\n' + PROGRESS_PROMPT;

  const { send, isLoading, retryStatus } = useGemini({
    systemPrompt,
    maxHistoryTurns: 0,
  });

  // Fetch on mount if no cache or stale, OR when forceRefresh changes.
  useEffect(() => {
    const shouldFetch =
      forceRefresh ||
      (firstRunRef.current && (!cached || isStale(cached.generatedAt)));

    firstRunRef.current = false;

    if (!shouldFetch) return;
    if (sessions.length === 0) return; // nothing to analyze

    let cancelled = false;
    void (async () => {
      setError(null);
      const result = await send(
        'Berikan analisis progres latihanku berdasarkan profil dan sesi terakhir. Bahasa Indonesia natural, ringkas, dengan poin-poin spesifik.',
        []
      );
      if (cancelled) return;
      if (typeof result === 'string' && result.length > 0) {
        saveCachedInsight(result);
        setCached({ text: result, generatedAt: new Date().toISOString() });
        if (forceRefresh) {
          addToast({ type: 'success', message: 'Analisis berhasil diperbarui.' });
        }
      } else {
        setError('Gagal memperbarui analisis. Coba beberapa saat lagi.');
      }
      onRefreshDone?.();
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [forceRefresh]);

  if (sessions.length === 0) {
    return <EmptyInsight />;
  }

  if (isLoading && !cached) {
    return <LoadingInsight retrySecs={retryStatus ? Math.round(retryStatus.waitMs / 1000) : 0} />;
  }

  return (
    <div
      className="relative overflow-hidden rounded-[12px] p-5"
      style={{
        background: 'linear-gradient(135deg, #1A1916 0%, #232220 100%)',
        boxShadow: '0 10px 30px rgba(26,25,22,0.18)',
      }}
    >
      <div
        aria-hidden
        className="absolute -right-12 -top-12 h-32 w-32 rounded-full opacity-20 pointer-events-none"
        style={{ background: 'rgba(45,106,79,0.6)', filter: 'blur(36px)' }}
      />

      <div className="relative">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <span
              className="block h-2 w-2 rounded-full"
              style={{
                background: 'var(--accent)',
                boxShadow: '0 0 12px rgba(45,106,79,0.7)',
              }}
            />
            <span className="font-mono-num text-[10px] uppercase tracking-[0.18em] text-white/60">
              Analisis Hercules
            </span>
            {isLoading && (
              <span className="text-[10px] text-white/40 font-mono-num">
                {retryStatus ? `· retry ${Math.round(retryStatus.waitMs / 1000)}s` : '· memperbarui…'}
              </span>
            )}
          </div>
          {cached && (
            <span className="text-[10px] font-mono-num text-white/40">
              {relativeTime(cached.generatedAt)}
            </span>
          )}
        </div>

        {error ? (
          <p className="text-[12.5px]" style={{ color: '#f0c9ad' }}>
            {error}
          </p>
        ) : cached ? (
          <div className="text-[13px] leading-relaxed text-white/90 max-w-prose">
            {renderMarkdownBold(cached.text)}
          </div>
        ) : (
          <p className="text-[12.5px] text-white/50 italic">
            Belum ada analisis tersimpan.
          </p>
        )}
      </div>
    </div>
  );
}

/* ============================================================ helpers */

function renderMarkdownBold(text: string): ReactNode {
  // Split on **bold** sections — keep delimiters using capture group.
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={i} className="text-white font-medium">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <span key={i}>{part}</span>;
  });
}

function relativeTime(iso: string): string {
  const diffMs = Date.now() - Date.parse(iso);
  const days = Math.floor(diffMs / (24 * 60 * 60 * 1000));
  if (days === 0) return 'Hari ini';
  if (days === 1) return '1 hari lalu';
  if (days < 7) return `${days} hari lalu`;
  if (days < 30) return `${Math.floor(days / 7)} minggu lalu`;
  return new Date(iso).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
}

function LoadingInsight({ retrySecs }: { retrySecs: number }) {
  return (
    <div
      className="relative overflow-hidden rounded-[12px] p-5"
      style={{
        background: 'linear-gradient(135deg, #1A1916 0%, #232220 100%)',
        boxShadow: '0 10px 30px rgba(26,25,22,0.18)',
      }}
    >
      <div className="relative">
        <div className="flex items-center gap-2 mb-3">
          <span className="block h-2 w-2 rounded-full bg-accent animate-pulse" />
          <span className="font-mono-num text-[10px] uppercase tracking-[0.18em] text-white/60">
            {retrySecs > 0
              ? `Server ramai — retry dalam ${retrySecs}s…`
              : 'Hercules menganalisis…'}
          </span>
        </div>
        <div className="flex flex-col gap-2">
          <div className="h-2.5 rounded-md shimmer w-5/6" style={{ background: 'rgba(255,255,255,0.07)' }} />
          <div className="h-2.5 rounded-md shimmer w-4/6" style={{ background: 'rgba(255,255,255,0.07)' }} />
          <div className="h-2.5 rounded-md shimmer w-3/4" style={{ background: 'rgba(255,255,255,0.07)' }} />
        </div>
      </div>
    </div>
  );
}

function EmptyInsight() {
  return (
    <div
      className="relative overflow-hidden rounded-[12px] p-5"
      style={{
        background: 'linear-gradient(135deg, #1A1916 0%, #232220 100%)',
        boxShadow: '0 10px 30px rgba(26,25,22,0.18)',
      }}
    >
      <div className="relative">
        <div className="flex items-center gap-2 mb-2">
          <span className="block h-2 w-2 rounded-full bg-white/30" />
          <span className="font-mono-num text-[10px] uppercase tracking-[0.18em] text-white/40">
            Analisis Hercules
          </span>
        </div>
        <p className="text-[12.5px] text-white/60 leading-relaxed">
          Analisis AI akan muncul setelah kamu mencatat sesi pertama.
        </p>
      </div>
    </div>
  );
}
