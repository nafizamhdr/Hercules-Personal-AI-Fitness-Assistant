import { useState, type ReactNode } from 'react';
import { useAppStore } from '../../store/useAppStore';
import { clearCachedInsight, getCachedInsight } from '../../lib/storage';
import { personalRecords } from '../../lib/metrics';
import { AIInsightBox } from '../dashboard/AIInsightBox';
import { StrengthChart } from '../dashboard/StrengthChart';

export function ProgressPage() {
  const profile = useAppStore((s) => s.profile);
  const sessions = useAppStore((s) => s.sessions);
  const [refreshToken, setRefreshToken] = useState(0);

  if (!profile) return null;

  const cached = getCachedInsight();
  const records = personalRecords(sessions);
  const recommendations = cached ? parseNumberedList(cached.text) : [];

  function handleRefresh() {
    clearCachedInsight();
    setRefreshToken((t) => t + 1);
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <header className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <div className="font-mono-num text-[10px] uppercase tracking-[0.18em] text-muted mb-1">
            Progres
          </div>
          <h1 className="font-sans font-medium text-[26px] tracking-tight text-text leading-tight">
            Analisis Progres
          </h1>
          {cached && (
            <div className="text-[11px] text-muted mt-1 font-mono-num">
              Diperbarui {relativeTime(cached.generatedAt)}
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={handleRefresh}
          className="text-[12.5px] font-medium px-3.5 py-2 rounded-md text-white transition-all duration-150 active:scale-[0.98]"
          style={{
            background:
              'linear-gradient(135deg, var(--accent) 0%, var(--accent-dark) 100%)',
            boxShadow: 'var(--shadow-glow-accent)',
          }}
        >
          ↻ Perbarui Analisis
        </button>
      </header>

      {/* AI insight box (large) */}
      <AIInsightBox
        sessions={sessions}
        profile={profile}
        forceRefresh={refreshToken > 0}
        onRefreshDone={() => {}}
        key={refreshToken}
      />

      {/* Recommendations */}
      {recommendations.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {recommendations.slice(0, 4).map((rec, i) => (
            <div
              key={i}
              className="rounded-[12px] p-4 transition-all duration-200 hover:-translate-y-[1px]"
              style={{
                background: 'var(--surface)',
                borderLeft: '3px solid var(--accent)',
                border: '0.5px solid var(--border)',
                boxShadow: 'var(--shadow-soft)',
              }}
            >
              <div className="flex items-start gap-3">
                <span
                  className="font-mono-num text-[10px] uppercase tracking-wider text-accent shrink-0 mt-1"
                  style={{ minWidth: '1rem' }}
                >
                  {String(i + 1).padStart(2, '0')}
                </span>
                <p className="text-[12.5px] text-text leading-relaxed flex-1">
                  {renderMarkdownBold(rec)}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Strength chart */}
      <div className="surface p-5" style={{ boxShadow: 'var(--shadow-soft)' }}>
        <div className="font-mono-num text-[10px] uppercase tracking-wider text-muted mb-4">
          Tren Kekuatan · 8 Minggu
        </div>
        <StrengthChart sessions={sessions} weeks={8} />
      </div>

      {/* Personal Records */}
      <div className="surface p-5" style={{ boxShadow: 'var(--shadow-soft)' }}>
        <div className="font-mono-num text-[10px] uppercase tracking-wider text-muted mb-4">
          Personal Records
        </div>
        {records.length === 0 ? (
          <p className="text-[12.5px] text-muted italic">
            Belum ada records — log sesi pertamamu untuk mulai.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-[12.5px]">
              <thead>
                <tr className="border-b border-thin">
                  <th className="text-left pb-2 font-mono-num text-[10px] uppercase tracking-wider text-muted font-normal">
                    Exercise
                  </th>
                  <th className="text-right pb-2 font-mono-num text-[10px] uppercase tracking-wider text-muted font-normal">
                    Best Load
                  </th>
                  <th className="text-right pb-2 font-mono-num text-[10px] uppercase tracking-wider text-muted font-normal">
                    Reps
                  </th>
                  <th className="text-right pb-2 font-mono-num text-[10px] uppercase tracking-wider text-muted font-normal">
                    Tanggal
                  </th>
                </tr>
              </thead>
              <tbody>
                {records.map((pr) => (
                  <tr
                    key={pr.exercise}
                    className="border-b border-thin last:border-0 hover:bg-surface2 transition-colors"
                  >
                    <td className="py-2.5 text-text">{pr.exercise}</td>
                    <td className="py-2.5 text-right font-mono-num text-text">
                      {pr.load_kg}{' '}
                      <span className="text-[10px] text-muted">kg</span>
                    </td>
                    <td className="py-2.5 text-right font-mono-num text-muted">
                      {pr.reps}
                    </td>
                    <td className="py-2.5 text-right font-mono-num text-muted text-[11px]">
                      {new Date(pr.date).toLocaleDateString('id-ID', {
                        day: 'numeric',
                        month: 'short',
                      })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

/* ============================================================ helpers */

/** Extract items from a numbered list (1. … 2. … 3. …) anywhere in text. */
function parseNumberedList(text: string): string[] {
  // Match lines starting with "N." or "N)"
  const lines = text.split(/\r?\n/);
  const items: string[] = [];
  let buffer = '';
  let collecting = false;

  for (const raw of lines) {
    const line = raw.trim();
    const startsItem = /^\d+[\.\)]\s+/.test(line);
    if (startsItem) {
      if (buffer) items.push(buffer.trim());
      buffer = line.replace(/^\d+[\.\)]\s+/, '');
      collecting = true;
    } else if (collecting && line.length > 0) {
      buffer += ' ' + line;
    } else if (collecting && line.length === 0) {
      // blank line ends a multi-line item
      if (buffer) items.push(buffer.trim());
      buffer = '';
      collecting = false;
    }
  }
  if (buffer) items.push(buffer.trim());
  return items.filter((i) => i.length > 0);
}

function renderMarkdownBold(text: string): ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={i} className="text-text font-medium">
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
  if (days === 0) return 'hari ini';
  if (days === 1) return '1 hari lalu';
  if (days < 7) return `${days} hari lalu`;
  if (days < 30) return `${Math.floor(days / 7)} minggu lalu`;
  return new Date(iso).toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
  });
}
