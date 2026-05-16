import { useEffect, useState } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { useAppStore } from './store/useAppStore';
import * as storage from './lib/storage';
import { AppShell } from './components/layout/AppShell';
import { ApiKeySetup } from './features/settings/ApiKeySetup';
import { OnboardingPage } from './features/onboarding/OnboardingPage';
import { WorkoutPage } from './features/workout/WorkoutPage';
import { DashboardPage } from './features/dashboard/DashboardPage';
import { ProgressPage } from './features/progress/ProgressPage';
import { CoachPage } from './features/coach/CoachPage';
import { NutritionPage } from './features/nutrition/NutritionPage';
import { SettingsPage } from './features/settings/SettingsPage';
import { Modal } from './components/ui/Modal';
import { ErrorBoundary } from './components/ErrorBoundary';
import type { ActiveSessionSnapshot } from './types';

/* -------------------------------------------------------------------------
   Storage-unavailable fallback (private browsing / disabled storage)
   ------------------------------------------------------------------------- */

function StorageUnavailablePage() {
  return (
    <div className="min-h-screen flex items-center justify-center p-6">
      <div
        className="surface p-8 max-w-md text-center"
        style={{ boxShadow: 'var(--shadow-lift)' }}
      >
        <div className="font-mono-num text-[10px] uppercase tracking-[0.18em] text-accent2 mb-2">
          Storage tidak tersedia
        </div>
        <h1 className="text-[22px] font-medium tracking-tight text-text mb-2">
          Browser memblokir penyimpanan
        </h1>
        <p className="text-[13px] text-muted leading-relaxed">
          Hercules menyimpan datamu di browser (localStorage). Mode private atau pengaturan privasi
          mungkin memblokirnya. Coba buka di window normal atau aktifkan kembali penyimpanan situs.
        </p>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------
   /settings route — special: full-screen ApiKeySetup when no key yet,
   otherwise placeholder Settings page inside AppShell (Sprint 5).
   ------------------------------------------------------------------------- */

function SettingsRoute() {
  const hasKey = !!storage.getApiKey();
  if (!hasKey) return <ApiKeySetup />;
  return (
    <AppShell>
      <ErrorBoundary>
        <SettingsPage />
      </ErrorBoundary>
    </AppShell>
  );
}

/* -------------------------------------------------------------------------
   Root guarded routes
   ------------------------------------------------------------------------- */

function RootRedirect() {
  const profile = useAppStore((s) => s.profile);
  const hasKey = !!storage.getApiKey();
  if (!hasKey) return <Navigate to="/settings" replace />;
  if (!profile) return <Navigate to="/onboarding" replace />;
  return <Navigate to="/dashboard" replace />;
}

function RouteGuard({ children }: { children: React.ReactNode }) {
  const profile = useAppStore((s) => s.profile);
  const { pathname } = useLocation();

  const hasKey = !!storage.getApiKey();
  if (!hasKey && pathname !== '/settings') {
    return <Navigate to="/settings" replace />;
  }
  if (hasKey && !profile && pathname !== '/onboarding' && pathname !== '/settings') {
    return <Navigate to="/onboarding" replace />;
  }
  return <>{children}</>;
}

export default function App() {
  const loadFromStorage = useAppStore((s) => s.loadFromStorage);
  const profile = useAppStore((s) => s.profile);
  const activeWorkout = useAppStore((s) => s.activeWorkout);
  const setActiveWorkout = useAppStore((s) => s.setActiveWorkout);

  const [pendingResume, setPendingResume] = useState<ActiveSessionSnapshot | null>(null);
  const [resumeChecked, setResumeChecked] = useState(false);

  useEffect(() => {
    loadFromStorage();
  }, [loadFromStorage]);

  // Once profile is loaded, check for an unfinished workout session.
  useEffect(() => {
    if (resumeChecked) return;
    if (!profile) return;
    if (activeWorkout) {
      setResumeChecked(true);
      return;
    }
    const snap = storage.getActiveSession();
    if (snap) setPendingResume(snap);
    setResumeChecked(true);
  }, [profile, activeWorkout, resumeChecked]);

  if (!storage.isStorageAvailable()) {
    return <StorageUnavailablePage />;
  }

  return (
    <>
    <Routes>
      {/* Settings is a special route: full-screen when no key, shell-wrapped otherwise. */}
      <Route path="/settings" element={<SettingsRoute />} />

      {/* Onboarding is full-screen (no AppShell). */}
      <Route
        path="/onboarding"
        element={
          <RouteGuard>
            <OnboardingPage />
          </RouteGuard>
        }
      />

      {/* Everything else lives inside the AppShell. */}
      <Route element={<AppShell />}>
        <Route path="/" element={<RootRedirect />} />
        <Route
          path="/dashboard"
          element={
            <RouteGuard>
              <ErrorBoundary>
                <DashboardPage />
              </ErrorBoundary>
            </RouteGuard>
          }
        />
        <Route
          path="/workout"
          element={
            <RouteGuard>
              <ErrorBoundary>
                <WorkoutPage />
              </ErrorBoundary>
            </RouteGuard>
          }
        />
        <Route
          path="/progress"
          element={
            <RouteGuard>
              <ErrorBoundary>
                <ProgressPage />
              </ErrorBoundary>
            </RouteGuard>
          }
        />
        <Route
          path="/coach"
          element={
            <RouteGuard>
              <ErrorBoundary>
                <CoachPage />
              </ErrorBoundary>
            </RouteGuard>
          }
        />
        <Route
          path="/nutrition"
          element={
            <RouteGuard>
              <ErrorBoundary>
                <NutritionPage />
              </ErrorBoundary>
            </RouteGuard>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>

      <ResumeSessionModal
        snap={pendingResume}
        onResume={() => {
          if (!pendingResume) return;
          setActiveWorkout(pendingResume.workout, pendingResume.startTime);
          setPendingResume(null);
        }}
        onDiscard={() => {
          storage.clearActiveSession();
          setPendingResume(null);
        }}
      />
    </>
  );
}

/* -------------------------------------------------------------------------
   Resume modal — shown on app boot when an unfinished session is in storage
   ------------------------------------------------------------------------- */

function ResumeSessionModal({
  snap,
  onResume,
  onDiscard,
}: {
  snap: ActiveSessionSnapshot | null;
  onResume: () => void;
  onDiscard: () => void;
}) {
  const navigate = useNavigate();
  if (!snap) return null;
  const elapsedMin = Math.round((Date.now() - snap.startTime) / 60000);
  const setsDone = Object.values(snap.completedSets ?? {}).reduce(
    (a, b) => a + b,
    0
  );
  return (
    <Modal
      open
      title="Lanjutkan sesi yang tertinggal?"
      description={`Kamu punya sesi "${snap.workout.workoutName}" yang belum selesai · ${setsDone} set tercatat · ${elapsedMin} menit yang lalu.`}
      primary={{
        label: 'Lanjutkan',
        onClick: () => {
          onResume();
          navigate('/workout', { replace: true });
        },
      }}
      secondary={{ label: 'Abaikan', onClick: onDiscard }}
      dismissible={false}
    />
  );
}
