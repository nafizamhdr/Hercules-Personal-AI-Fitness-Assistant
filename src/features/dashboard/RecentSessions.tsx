import { Link } from 'react-router-dom';
import type { Session } from '../../types';
import { formatKg, sessionHasPR, sessionVolume } from '../../lib/metrics';

interface RecentSessionsProps {
  sessions: Session[];
  limit?: number;
}

const DAY_MS = 24 * 60 * 60 * 1000;

interface TimelineRow {
  type: 'session';
  session: Session;
  isPR: boolean;
  index: number;
}
interface RestRow {
  type: 'rest';
  key: string;
}
type Row = TimelineRow | RestRow;

function buildRows(sessions: Session[], limit: number): Row[] {
  if (sessions.length === 0) return [];

  // sessions are stored newest-first (FIFO trim). Use as-is, take top `limit`.
  const visible = sessions.slice(0, limit);
  const rows: Row[] = [];

  for (let i = 0; i < visible.length; i++) {
    const s = visible[i];
    const older = sessions.slice(sessions.indexOf(s) + 1);
    rows.push({
      type: 'session',
      session: s,
      isPR: sessionHasPR(s, older),
      index: i,
    });

    // Detect rest days between this session and the next one shown
    const next = visible[i + 1];
    if (next) {
      const gapDays = Math.floor(
        (Date.parse(s.date) - Date.parse(next.date)) / DAY_MS
      );
      const restDays = Math.min(2, Math.max(0, gapDays - 1));
      for (let r = 0; r < restDays; r++) {
        rows.push({ type: 'rest', key: `${i}-rest-${r}` });
      }
    }
  }
  return rows;
}

function formatDateShort(iso: string): string {
  return new Date(iso).toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
  });
}

export function RecentSessions({ sessions, limit = 5 }: RecentSessionsProps) {
  if (sessions.length === 0) {
    return <EmptyState />;
  }
  const rows = buildRows(sessions, limit);

  return (
    <div className="surface p-5" style={{ boxShadow: 'var(--shadow-soft)' }}>
      <div className="flex items-baseline justify-between mb-4">
        <div className="font-mono-num text-[10px] uppercase tracking-wider text-muted">
          Sesi Terakhir
        </div>
        <div className="font-mono-num text-[10px] text-muted">
          {sessions.length} total
        </div>
      </div>

      <ol className="flex flex-col gap-2.5">
        {rows.map((row, i) => (row.type === 'session' ? (
          <SessionRow key={i} row={row} />
        ) : (
          <RestDayRow key={row.key} />
        )))}
      </ol>
    </div>
  );
}

function SessionRow({ row }: { row: TimelineRow }) {
  const { session, isPR } = row;
  const volume = sessionVolume(session);
  return (
    <li className="flex items-start gap-3">
      <span
        className="mt-1.5 h-2.5 w-2.5 rounded-full shrink-0"
        style={{
          background:
            'linear-gradient(135deg, var(--accent) 0%, var(--accent-dark) 100%)',
          boxShadow: '0 0 0 3px rgba(45,106,79,0.12)',
        }}
      />
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-[13px] font-medium text-text">{session.workoutName}</span>
          {isPR && (
            <span
              className="text-[9px] font-mono-num uppercase tracking-wider px-1.5 py-0.5 rounded-full text-white"
              style={{
                background: 'linear-gradient(135deg, var(--accent2) 0%, #9c3f1b 100%)',
                boxShadow: '0 2px 6px rgba(199,91,42,0.25)',
              }}
            >
              PR
            </span>
          )}
        </div>
        <div className="text-[11px] text-muted mt-0.5">{formatDateShort(session.date)}</div>
      </div>
      <div className="text-right shrink-0">
        <div className="font-mono-num text-[12px] text-text">
          {session.duration_min} <span className="text-muted text-[10px]">mnt</span>
        </div>
        <div className="font-mono-num text-[11px] text-muted mt-0.5">
          {formatKg(volume)} kg
        </div>
      </div>
    </li>
  );
}

function RestDayRow() {
  return (
    <li className="flex items-center gap-3 pl-[1px]">
      <span
        className="h-2 w-2 rounded-full shrink-0"
        style={{ background: 'var(--border)' }}
      />
      <span className="text-[11px] text-muted italic">Hari istirahat</span>
    </li>
  );
}

function EmptyState() {
  return (
    <div
      className="surface p-6 flex flex-col items-start gap-3"
      style={{ boxShadow: 'var(--shadow-soft)' }}
    >
      <div className="font-mono-num text-[10px] uppercase tracking-wider text-muted">
        Sesi Terakhir
      </div>
      <p className="text-[13px] text-text leading-relaxed">
        Belum ada sesi. Mulai workout pertamamu sekarang!
      </p>
      <Link
        to="/workout"
        className="text-[12px] font-medium text-white px-3.5 py-2 rounded-md transition-all duration-150 active:scale-[0.98]"
        style={{
          background:
            'linear-gradient(135deg, var(--accent) 0%, var(--accent-dark) 100%)',
          boxShadow: 'var(--shadow-glow-accent)',
        }}
      >
        Mulai Workout →
      </Link>
    </div>
  );
}
