import { useEffect } from 'react';
import { useRestTimer } from '../../hooks/useRestTimer';

interface RestTimerProps {
  duration: number;
  onSkip: () => void;
  onComplete: () => void;
}

function formatMMSS(total: number): string {
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

/**
 * Dark hero card that appears between exercises during rest periods.
 * Auto-starts on mount with the given duration. When the timer completes
 * naturally (countdown hits 0) or the user clicks "Skip", the parent
 * decides what to do via onComplete / onSkip — this component does NOT
 * auto-unmount, the parent re-renders without it.
 */
export function RestTimer({ duration, onSkip, onComplete }: RestTimerProps) {
  const { seconds, totalSeconds, progress, start } = useRestTimer(onComplete);

  // Kick off when mounted / duration changes
  useEffect(() => {
    start(duration);
  }, [duration, start]);

  const displaySeconds = seconds === 0 && totalSeconds > 0 ? 0 : seconds;
  const fillPct = Math.max(0, Math.min(1, progress)) * 100;

  return (
    <div
      className="relative overflow-hidden rounded-[14px] p-5 slide-up"
      style={{
        background:
          'linear-gradient(135deg, #1A1916 0%, #2a2925 60%, #1f2622 100%)',
        boxShadow: '0 12px 36px rgba(26,25,22,0.25), 0 2px 8px rgba(26,25,22,0.15)',
      }}
    >
      <div
        aria-hidden
        className="absolute -right-12 -top-12 h-40 w-40 rounded-full opacity-30 pointer-events-none"
        style={{ background: 'rgba(45,106,79,0.35)', filter: 'blur(40px)' }}
      />

      <div className="relative flex items-center gap-5">
        <div className="flex-1">
          <div className="font-mono-num text-[10px] uppercase tracking-[0.18em] text-white/50 mb-1">
            Istirahat
          </div>
          <div className="flex items-baseline gap-2">
            <div className="font-mono-num text-[40px] font-medium text-white leading-none tabular-nums">
              {formatMMSS(displaySeconds)}
            </div>
            <div className="font-mono-num text-[11px] text-white/40">
              / {formatMMSS(totalSeconds)}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onSkip}
          className="text-[12px] text-white/60 hover:text-white underline-offset-4 hover:underline transition-colors font-medium"
        >
          Skip →
        </button>
      </div>

      {/* Progress bar */}
      <div
        className="relative mt-4 h-[3px] rounded-full overflow-hidden"
        style={{ background: 'rgba(255,255,255,0.08)' }}
      >
        <div
          className="absolute inset-y-0 left-0 rounded-full"
          style={{
            width: `${fillPct}%`,
            background: 'linear-gradient(90deg, var(--accent-light), var(--accent))',
            boxShadow: '0 0 12px rgba(45,106,79,0.5)',
            transition: 'width 1s linear',
          }}
        />
      </div>
    </div>
  );
}
