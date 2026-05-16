import type { ReactNode } from 'react';

export type DeltaDirection = 'up' | 'down' | 'neutral';

interface MetricCardProps {
  label: string;
  value: ReactNode;
  unit?: string;
  delta?: { value: string; direction: DeltaDirection };
  /** Optional icon character / emoji shown next to label. */
  icon?: string;
  /** Optional hero treatment: gradient accent background + white text. */
  hero?: boolean;
}

const DELTA_COLORS: Record<DeltaDirection, string> = {
  up: 'var(--accent)',
  down: 'var(--accent2)',
  neutral: 'var(--muted)',
};

const DELTA_ARROW: Record<DeltaDirection, string> = {
  up: '↑',
  down: '↓',
  neutral: '—',
};

export function MetricCard({ label, value, unit, delta, icon, hero }: MetricCardProps) {
  const labelColor = hero ? 'rgba(255,255,255,0.7)' : 'var(--muted)';
  const valueColor = hero ? '#fff' : 'var(--text)';
  const unitColor = hero ? 'rgba(255,255,255,0.6)' : 'var(--muted)';

  return (
    <div
      className={[
        'relative overflow-hidden rounded-[12px] p-5 transition-all duration-200',
        hero ? '' : 'surface',
      ].join(' ')}
      style={{
        background: hero
          ? 'linear-gradient(135deg, var(--accent) 0%, var(--accent-dark) 100%)'
          : undefined,
        boxShadow: hero ? 'var(--shadow-glow-accent)' : 'var(--shadow-soft)',
      }}
    >
      {hero && (
        <div
          aria-hidden
          className="absolute -right-10 -top-10 h-32 w-32 rounded-full opacity-25 pointer-events-none"
          style={{ background: 'rgba(255,255,255,0.35)', filter: 'blur(28px)' }}
        />
      )}
      <div className="relative">
        <div
          className="font-mono-num text-[10px] uppercase tracking-[0.18em] flex items-center gap-1.5"
          style={{ color: labelColor }}
        >
          {icon && <span aria-hidden>{icon}</span>}
          <span>{label}</span>
        </div>
        <div className="mt-2 flex items-baseline gap-1.5">
          <span
            className="font-mono-num font-medium text-[28px] leading-none tabular-nums"
            style={{ color: valueColor }}
          >
            {value}
          </span>
          {unit && (
            <span
              className="font-mono-num text-[11px]"
              style={{ color: unitColor }}
            >
              {unit}
            </span>
          )}
        </div>
        {delta && (
          <div
            className="mt-2.5 flex items-center gap-1 font-mono-num text-[11px]"
            style={{ color: hero ? 'rgba(255,255,255,0.85)' : DELTA_COLORS[delta.direction] }}
          >
            <span>{DELTA_ARROW[delta.direction]}</span>
            <span>{delta.value}</span>
          </div>
        )}
      </div>
    </div>
  );
}
