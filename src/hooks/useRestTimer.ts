import { useCallback, useEffect, useRef, useState } from 'react';

export interface UseRestTimerReturn {
  seconds: number;
  totalSeconds: number;
  isRunning: boolean;
  /** 0–1, decreasing from 1 to 0. Use for progress bar width. */
  progress: number;
  start: (duration: number) => void;
  skip: () => void;
  reset: () => void;
}

/**
 * Countdown rest timer. Ticks every 1 second when running.
 * Pauses automatically when the tab is hidden (visibilitychange) — the
 * remaining time stays at its last value until the tab is visible again,
 * so a backgrounded tab doesn't burn through the rest period silently.
 *
 * onComplete fires once when the timer naturally reaches 0 (NOT when
 * skip() / reset() is called).
 */
export function useRestTimer(onComplete?: () => void): UseRestTimerReturn {
  const [totalSeconds, setTotalSeconds] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const [isRunning, setIsRunning] = useState(false);

  const intervalRef = useRef<number | null>(null);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const clearTick = useCallback(() => {
    if (intervalRef.current !== null) {
      window.clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  }, []);

  const tick = useCallback(() => {
    setSeconds((prev) => {
      const next = prev - 1;
      if (next <= 0) {
        clearTick();
        setIsRunning(false);
        // Defer onComplete to avoid setState-during-render warnings.
        queueMicrotask(() => onCompleteRef.current?.());
        return 0;
      }
      return next;
    });
  }, [clearTick]);

  const start = useCallback(
    (duration: number) => {
      clearTick();
      const safeDuration = Math.max(0, Math.round(duration));
      setTotalSeconds(safeDuration);
      setSeconds(safeDuration);
      if (safeDuration === 0) {
        setIsRunning(false);
        return;
      }
      setIsRunning(true);
      intervalRef.current = window.setInterval(tick, 1000);
    },
    [clearTick, tick]
  );

  const skip = useCallback(() => {
    clearTick();
    setIsRunning(false);
    setSeconds(0);
  }, [clearTick]);

  const reset = useCallback(() => {
    clearTick();
    setIsRunning(false);
    setSeconds(0);
    setTotalSeconds(0);
  }, [clearTick]);

  /* Pause when tab hidden, resume when visible. */
  useEffect(() => {
    function onVisibilityChange() {
      if (document.hidden) {
        if (intervalRef.current !== null) {
          window.clearInterval(intervalRef.current);
          intervalRef.current = null;
        }
      } else if (isRunning && seconds > 0 && intervalRef.current === null) {
        intervalRef.current = window.setInterval(tick, 1000);
      }
    }
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, [isRunning, seconds, tick]);

  /* Cleanup on unmount */
  useEffect(() => {
    return clearTick;
  }, [clearTick]);

  const progress = totalSeconds > 0 ? seconds / totalSeconds : 0;

  return { seconds, totalSeconds, isRunning, progress, start, skip, reset };
}
