import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { clearApiKey } from '../../lib/storage';
import { useAppStore } from '../../store/useAppStore';

interface SwapApiKeyButtonProps {
  /** Visual theme — match the surrounding sidebar surface. */
  variant?: 'light' | 'dark';
}

/**
 * Two-step confirmation button. First click arms (label + warn tint),
 * second click within 3s commits: clear key + redirect /settings.
 *
 * Profile/sessions are NOT cleared — only the API key. User returns to
 * their data after entering a new key.
 */
export function SwapApiKeyButton({ variant = 'light' }: SwapApiKeyButtonProps) {
  const navigate = useNavigate();
  const addToast = useAppStore((s) => s.addToast);
  const [armed, setArmed] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  function handleClick() {
    if (!armed) {
      setArmed(true);
      timerRef.current = window.setTimeout(() => setArmed(false), 3000);
      return;
    }
    if (timerRef.current) window.clearTimeout(timerRef.current);
    clearApiKey();
    addToast({ type: 'info', message: 'API key dihapus. Masukkan key baru untuk lanjut.' });
    navigate('/settings', { replace: true });
  }

  const isDark = variant === 'dark';

  const baseClasses =
    'group flex items-center gap-2 px-3 py-2 rounded-md text-[12px] transition-all duration-200 border-thin';

  const idleClasses = isDark
    ? 'text-white/50 hover:text-white hover:bg-white/[0.04]'
    : 'text-muted hover:text-text hover:bg-surface2';

  const armedClasses = 'text-accent2 font-medium';

  return (
    <button
      type="button"
      onClick={handleClick}
      className={[baseClasses, armed ? armedClasses : idleClasses].join(' ')}
      style={
        armed
          ? {
              background: isDark ? 'rgba(199,91,42,0.15)' : 'var(--warn-bg)',
              borderColor: isDark ? 'rgba(240,201,173,0.4)' : '#f0c9ad',
              boxShadow: '0 0 0 3px rgba(199,91,42,0.10)',
            }
          : {
              background: 'transparent',
              borderColor: isDark ? 'rgba(255,255,255,0.08)' : undefined,
            }
      }
      aria-label={armed ? 'Konfirmasi: ganti API key' : 'Ganti API key'}
    >
      <svg
        viewBox="0 0 16 16"
        className="h-3.5 w-3.5 shrink-0"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
      >
        <path d="M6 2 H3 a1 1 0 0 0 -1 1 v10 a1 1 0 0 0 1 1 h3" strokeLinecap="round" />
        <path d="M10 5 L13 8 L10 11" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M13 8 H6" strokeLinecap="round" />
      </svg>
      <span className="flex-1 text-left">
        {armed ? 'Klik lagi untuk konfirmasi' : 'Ganti API Key'}
      </span>
      {armed && (
        <span
          aria-hidden
          className="block h-1.5 w-1.5 rounded-full bg-accent2 animate-pulse"
        />
      )}
    </button>
  );
}
