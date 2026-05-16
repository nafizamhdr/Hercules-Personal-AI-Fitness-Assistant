import { useAppStore } from '../../store/useAppStore';
import type { ToastType } from '../../types';

const TYPE_STYLES: Record<ToastType, { ring: string; dot: string; label: string }> = {
  error: {
    ring: 'ring-1 ring-red-200',
    dot: 'bg-red-500',
    label: 'text-red-700',
  },
  warning: {
    ring: 'ring-1 ring-amber-200',
    dot: 'bg-accent2',
    label: 'text-accent2',
  },
  success: {
    ring: 'ring-1 ring-emerald-200',
    dot: 'bg-accent',
    label: 'text-accent',
  },
  info: {
    ring: 'ring-1 ring-stone-200',
    dot: 'bg-muted',
    label: 'text-muted',
  },
};

export function ToastStack() {
  const toasts = useAppStore((s) => s.toasts);
  const dismiss = useAppStore((s) => s.dismissToast);

  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed bottom-6 right-6 z-50 flex flex-col gap-2 pointer-events-none"
      role="region"
      aria-label="Notifikasi"
    >
      {toasts.map((t) => {
        const s = TYPE_STYLES[t.type];
        return (
          <div
            key={t.id}
            className={`glass pointer-events-auto flex items-start gap-3 rounded-[10px] px-4 py-3 min-w-[260px] max-w-[360px] shadow-[var(--shadow-lift)] ${s.ring}`}
            role="status"
          >
            <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${s.dot}`} />
            <div className="flex-1">
              <p className="text-sm leading-snug text-text">{t.message}</p>
              {t.action && (
                <button
                  type="button"
                  onClick={t.action.onClick}
                  className={`mt-1 text-xs font-medium ${s.label} hover:underline`}
                >
                  {t.action.label}
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismiss(t.id)}
              aria-label="Tutup notifikasi"
              className="text-muted hover:text-text transition-colors text-base leading-none -mt-0.5"
            >
              ×
            </button>
          </div>
        );
      })}
    </div>
  );
}
