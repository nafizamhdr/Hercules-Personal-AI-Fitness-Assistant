import { useEffect, type ReactNode } from 'react';

interface ModalAction {
  label: string;
  onClick: () => void;
  variant?: 'primary' | 'secondary' | 'danger';
  disabled?: boolean;
}

interface ModalProps {
  open: boolean;
  onClose?: () => void;
  title?: string;
  description?: string;
  children?: ReactNode;
  primary?: ModalAction;
  secondary?: ModalAction;
  /** Set to false to disable closing on backdrop click / Escape. */
  dismissible?: boolean;
}

/**
 * Glassmorphism modal with backdrop blur, soft slide-up entrance.
 * Renders nothing when `open` is false (no portal — just inline overlay).
 * Use for confirmations, prompts, and short forms.
 */
export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  primary,
  secondary,
  dismissible = true,
}: ModalProps) {
  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape' && dismissible) {
        onClose?.();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, dismissible, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-6 fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby={title ? 'modal-title' : undefined}
    >
      {/* Backdrop */}
      <button
        type="button"
        aria-label="Tutup"
        onClick={() => dismissible && onClose?.()}
        className="absolute inset-0 cursor-default"
        style={{
          background: 'rgba(26,25,22,0.35)',
          backdropFilter: 'blur(8px) saturate(140%)',
          WebkitBackdropFilter: 'blur(8px) saturate(140%)',
        }}
        tabIndex={-1}
      />

      {/* Card */}
      <div
        className="relative w-full max-w-[420px] rounded-[14px] p-6 slide-up"
        style={{
          background: 'rgba(255,255,255,0.96)',
          border: '0.5px solid rgba(228,225,218,0.8)',
          boxShadow:
            '0 1px 0 rgba(255,255,255,0.6) inset, 0 20px 60px rgba(26,25,22,0.18), 0 4px 16px rgba(26,25,22,0.08)',
        }}
      >
        {title && (
          <h2
            id="modal-title"
            className="text-[18px] font-medium tracking-tight text-text leading-tight mb-2"
          >
            {title}
          </h2>
        )}
        {description && (
          <p className="text-[13px] text-muted leading-relaxed mb-4">{description}</p>
        )}
        {children && <div className="mb-5">{children}</div>}

        {(primary || secondary) && (
          <div className="flex items-center justify-end gap-2 mt-1">
            {secondary && (
              <button
                type="button"
                onClick={secondary.onClick}
                className="text-[13px] font-medium px-4 py-2 rounded-md text-muted hover:text-text hover:bg-surface2 transition-colors"
              >
                {secondary.label}
              </button>
            )}
            {primary && (
              <button
                type="button"
                onClick={primary.onClick}
                disabled={primary.disabled}
                className="text-[13px] font-medium px-4 py-2 rounded-md text-white transition-all duration-150 active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100"
                style={{
                  background:
                    primary.variant === 'danger'
                      ? 'linear-gradient(135deg, #c75b2a 0%, #9c3f1b 100%)'
                      : 'linear-gradient(135deg, var(--accent) 0%, var(--accent-dark) 100%)',
                  boxShadow:
                    primary.variant === 'danger'
                      ? '0 6px 20px rgba(199,91,42,0.25)'
                      : 'var(--shadow-glow-accent)',
                }}
              >
                {primary.label}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
