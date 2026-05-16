import { useMemo, useState } from 'react';
import type { Session } from '../../types';
import { groupByRollingWeek, maxLoadForExercise, topExercises } from '../../lib/metrics';

interface StrengthChartProps {
  sessions: Session[];
  weeks?: number;
  onBarClick?: (exerciseName: string, weekLabel: string, maxLoad: number) => void;
}

const BAR_COLORS = ['var(--accent)', '#A8D5C2', '#E8F5EE'];
const BAR_BORDER = ['transparent', 'transparent', '#C4DDD4'];
const CHART_HEIGHT = 160;
const BAR_MAX_HEIGHT = 110;
const BAR_WIDTH = 10;
const BAR_GAP = 3;
const GROUP_GAP_MIN = 18;

export function StrengthChart({ sessions, weeks = 8, onBarClick }: StrengthChartProps) {
  const [hovered, setHovered] = useState<{ w: number; e: number } | null>(null);

  const data = useMemo(() => {
    const top = topExercises(sessions, 3);
    if (top.length === 0) return null;
    const buckets = groupByRollingWeek(sessions, weeks);
    const rows = buckets.map((bucket) => ({
      label: bucket.label,
      bars: top.map((ex) => ({
        name: ex.name,
        maxLoad: maxLoadForExercise(bucket.sessions, ex.name),
      })),
    }));
    const allLoads = rows.flatMap((r) => r.bars.map((b) => b.maxLoad));
    const scaleMax = Math.max(1, ...allLoads);
    return { top, rows, scaleMax };
  }, [sessions, weeks]);

  if (sessions.length < 2 || !data) {
    return <EmptyChart />;
  }

  const groupWidth = data.top.length * BAR_WIDTH + (data.top.length - 1) * BAR_GAP;
  const totalGroups = data.rows.length;

  return (
    <div className="flex flex-col gap-3">
      <div
        className="relative w-full"
        style={{ height: `${CHART_HEIGHT}px` }}
      >
        <svg
          width="100%"
          height={CHART_HEIGHT}
          viewBox={`0 0 ${totalGroups * (groupWidth + GROUP_GAP_MIN)} ${CHART_HEIGHT}`}
          preserveAspectRatio="none"
          role="img"
          aria-label="Tren kekuatan per minggu"
        >
          {/* baseline */}
          <line
            x1="0"
            y1={CHART_HEIGHT - 22}
            x2={totalGroups * (groupWidth + GROUP_GAP_MIN)}
            y2={CHART_HEIGHT - 22}
            stroke="var(--border)"
            strokeWidth="0.5"
          />

          {data.rows.map((row, wi) => {
            const groupX = wi * (groupWidth + GROUP_GAP_MIN);
            return (
              <g key={wi}>
                {row.bars.map((bar, bi) => {
                  const x = groupX + bi * (BAR_WIDTH + BAR_GAP);
                  const ratio = data.scaleMax > 0 ? bar.maxLoad / data.scaleMax : 0;
                  const h = bar.maxLoad > 0 ? Math.max(2, ratio * BAR_MAX_HEIGHT) : 0;
                  const y = CHART_HEIGHT - 22 - h;
                  const isHovered = hovered?.w === wi && hovered?.e === bi;
                  return (
                    <g key={bi}>
                      <rect
                        x={x}
                        y={y}
                        width={BAR_WIDTH}
                        height={h}
                        rx="2"
                        fill={BAR_COLORS[bi]}
                        stroke={BAR_BORDER[bi]}
                        strokeWidth={BAR_BORDER[bi] === 'transparent' ? 0 : 0.5}
                        opacity={isHovered ? 0.75 : 1}
                        style={{
                          cursor: bar.maxLoad > 0 ? 'pointer' : 'default',
                          transition: 'opacity 150ms ease',
                        }}
                        onMouseEnter={() => bar.maxLoad > 0 && setHovered({ w: wi, e: bi })}
                        onMouseLeave={() => setHovered(null)}
                        onClick={() => {
                          if (bar.maxLoad > 0) {
                            onBarClick?.(bar.name, row.label, bar.maxLoad);
                          }
                        }}
                      />
                      {isHovered && (
                        <text
                          x={x + BAR_WIDTH / 2}
                          y={y - 4}
                          textAnchor="middle"
                          fontSize="9"
                          fontFamily="DM Mono, monospace"
                          fill="var(--text)"
                        >
                          {bar.maxLoad}kg
                        </text>
                      )}
                    </g>
                  );
                })}
                <text
                  x={groupX + groupWidth / 2}
                  y={CHART_HEIGHT - 6}
                  textAnchor="middle"
                  fontSize="9"
                  fontFamily="DM Mono, monospace"
                  fill="var(--muted)"
                  style={{ letterSpacing: '0.05em' }}
                >
                  {row.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
        {data.top.map((ex, i) => (
          <div key={ex.name} className="flex items-center gap-2">
            <span
              aria-hidden
              className="block h-2.5 w-2.5 rounded-sm"
              style={{
                background: BAR_COLORS[i],
                border:
                  BAR_BORDER[i] === 'transparent' ? 'none' : `0.5px solid ${BAR_BORDER[i]}`,
              }}
            />
            <span className="text-[12px] text-text">{ex.name}</span>
            <span className="text-[10px] text-muted font-mono-num">×{ex.count}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function EmptyChart() {
  return (
    <div
      className="rounded-[12px] p-8 flex items-center justify-center text-center"
      style={{
        background: 'var(--surface2)',
        border: '0.5px dashed var(--border)',
        minHeight: 160,
      }}
    >
      <p className="text-[12.5px] text-muted leading-relaxed max-w-[280px]">
        Data tren akan muncul setelah kamu mencatat minimal 2 sesi.
      </p>
    </div>
  );
}
