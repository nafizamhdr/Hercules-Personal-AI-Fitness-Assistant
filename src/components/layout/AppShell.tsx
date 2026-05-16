import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useEffect, useRef, type ReactNode } from 'react';
import { ToastStack } from '../ui/Toast';
import { SwapApiKeyButton } from '../ui/SwapApiKeyButton';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { useAppStore } from '../../store/useAppStore';

interface NavItem {
  to: string;
  label: string;
  icon: string;
}

interface AppShellProps {
  children?: ReactNode;
}

const NAV: NavItem[] = [
  { to: '/dashboard', label: 'Dashboard', icon: '◎' },
  { to: '/workout', label: 'Workout', icon: '◇' },
  { to: '/progress', label: 'Progress', icon: '◭' },
  { to: '/coach', label: 'Coach', icon: '◐' },
  { to: '/nutrition', label: 'Nutrition', icon: '◍' },
  { to: '/settings', label: 'Pengaturan', icon: '◉' },
];

export function AppShell({ children }: AppShellProps = {}) {
  const { pathname } = useLocation();
  const hideShell = pathname.startsWith('/onboarding');
  const isOnline = useOnlineStatus();
  const addToast = useAppStore((s) => s.addToast);
  const wasOfflineRef = useRef(false);

  useEffect(() => {
    if (!isOnline) {
      wasOfflineRef.current = true;
    } else if (wasOfflineRef.current) {
      wasOfflineRef.current = false;
      addToast({ type: 'success', message: 'Koneksi pulih.' });
    }
  }, [isOnline, addToast]);

  if (hideShell) {
    return (
      <>
        {!isOnline && <OfflineBanner />}
        {children ?? <Outlet />}
        <ToastStack />
      </>
    );
  }

  return (
    <div className="min-h-screen flex flex-col">
      {!isOnline && <OfflineBanner />}
      <div className="flex flex-1 min-h-0">
      <aside
        className="w-[240px] shrink-0 border-r border-thin flex flex-col"
        style={{
          background:
            'linear-gradient(180deg, #ffffff 0%, var(--surface2) 100%)',
          boxShadow: '1px 0 0 rgba(228,225,218,0.4), 4px 0 24px rgba(26,25,22,0.03)',
        }}
      >
        <div className="px-5 pt-7 pb-6">
          <div className="flex items-center gap-2">
            <div
              className="h-9 w-9 rounded-[10px] gradient-accent flex items-center justify-center text-white font-mono-num text-lg"
              style={{ boxShadow: 'var(--shadow-glow-accent)' }}
            >
              H
            </div>
            <div>
              <div className="font-sans font-medium text-[15px] tracking-tight text-text leading-none">
                Hercules
              </div>
              <div className="font-mono-num text-[10px] text-muted uppercase tracking-wider mt-1">
                Fitness · AI
              </div>
            </div>
          </div>
        </div>

        <nav className="px-3 flex-1 flex flex-col gap-0.5">
          {NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                [
                  'group relative flex items-center gap-3 px-3 py-2 rounded-md transition-all duration-150',
                  isActive
                    ? 'text-text font-medium'
                    : 'text-muted hover:text-text hover:bg-surface2',
                ].join(' ')
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <span
                      className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r-full"
                      style={{
                        background:
                          'linear-gradient(180deg, var(--accent), var(--accent-dark))',
                      }}
                    />
                  )}
                  <span
                    className={`font-mono-num text-[13px] ${
                      isActive ? 'text-accent' : 'text-muted'
                    }`}
                  >
                    {item.icon}
                  </span>
                  <span className="text-[13px]">{item.label}</span>
                </>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="px-4 pb-5 pt-4 flex flex-col gap-3">
          <div
            className="rounded-[10px] p-3 border-thin"
            style={{ background: 'var(--surface)' }}
          >
            <div className="font-mono-num text-[10px] text-muted uppercase tracking-wider mb-1">
              Tip
            </div>
            <p className="text-[12px] leading-snug text-text">
              Konsistensi mengalahkan intensitas. Satu sesi hari ini &gt; rencana sempurna minggu depan.
            </p>
          </div>

          <SwapApiKeyButton variant="light" />
        </div>
      </aside>

      <main className="flex-1 overflow-y-auto">
        <div className="p-7 max-w-[1200px] mx-auto">
          {children ?? <Outlet />}
        </div>
      </main>
      </div>

      <ToastStack />
    </div>
  );
}

function OfflineBanner() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="px-5 py-2 text-[12px] flex items-center gap-2"
      style={{
        background: 'var(--warn-bg)',
        borderBottom: '0.5px solid #f0c9ad',
        color: '#7a3414',
      }}
    >
      <span
        aria-hidden
        className="block h-2 w-2 rounded-full"
        style={{ background: 'var(--accent2)' }}
      />
      <span className="font-medium">Offline.</span>
      <span>Fitur AI tidak tersedia saat ini.</span>
    </div>
  );
}
