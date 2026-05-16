import { SwapApiKeyButton } from '../../components/ui/SwapApiKeyButton';

interface StepsSidebarProps {
  currentStep: number;
  completedAnswers: Record<number, string>;
}

interface StepDef {
  index: number;
  label: string;
}

const STEPS: StepDef[] = [
  { index: 0, label: 'Nama, usia & gender' },
  { index: 1, label: 'Tujuan utama' },
  { index: 2, label: 'Level pengalaman' },
  { index: 3, label: 'Jadwal latihan' },
  { index: 4, label: 'Peralatan tersedia' },
  { index: 5, label: 'Riwayat cedera' },
  { index: 6, label: 'Berat & tinggi badan' },
];

const TOTAL = STEPS.length;

export function StepsSidebar({ currentStep, completedAnswers }: StepsSidebarProps) {
  const clamped = Math.max(0, Math.min(TOTAL, currentStep));
  const progressPct = Math.round((clamped / TOTAL) * 100);

  return (
    <aside
      className="relative flex flex-col h-full text-white"
      style={{ background: '#1A1916' }}
    >
      {/* Progress bar */}
      <div className="absolute top-0 left-0 right-0 h-[3px] bg-white/[0.06]">
        <div
          className="h-full transition-all duration-500 ease-out"
          style={{
            width: `${progressPct}%`,
            background: 'linear-gradient(90deg, var(--accent-light), var(--accent))',
            boxShadow: '0 0 12px rgba(45,106,79,0.5)',
          }}
        />
      </div>

      {/* Logo */}
      <div className="px-6 pt-9 pb-8">
        <div className="font-sans font-light text-[22px] tracking-tight leading-none">
          <span className="text-accent">H</span>
          <span className="text-white">ercules</span>
        </div>
        <div className="font-mono-num text-[10px] uppercase tracking-[0.18em] text-white/40 mt-2">
          Onboarding · {clamped}/{TOTAL}
        </div>
      </div>

      {/* Steps */}
      <ol className="px-4 flex flex-col gap-1 flex-1">
        {STEPS.map((step) => {
          const status: 'done' | 'active' | 'pending' =
            step.index < currentStep
              ? 'done'
              : step.index === currentStep
                ? 'active'
                : 'pending';
          return <StepRow key={step.index} step={step} status={status} answer={completedAnswers[step.index]} />;
        })}
      </ol>

      <div className="px-4 pb-6 pt-4 flex flex-col gap-3">
        <p className="text-[11px] text-white/40 leading-relaxed px-2">
          Jawab sejujurnya — Hercules akan menyusun program berbasis profil ini.
        </p>
        <SwapApiKeyButton variant="dark" />
      </div>
    </aside>
  );
}

interface StepRowProps {
  step: StepDef;
  status: 'done' | 'active' | 'pending';
  answer?: string;
}

function StepRow({ step, status, answer }: StepRowProps) {
  const labelClass =
    status === 'done'
      ? 'text-white/40 line-through'
      : status === 'active'
        ? 'text-white font-medium'
        : 'text-white/30';

  return (
    <li className="flex items-start gap-3 px-2 py-2 rounded-md transition-all duration-200">
      <Circle status={status} index={step.index} />
      <div className="flex-1 min-w-0 pt-0.5">
        <div className={`text-[13px] leading-snug ${labelClass}`}>{step.label}</div>
        {status === 'active' && (
          <div className="text-[10px] text-accent-light/80 mt-0.5 font-mono-num uppercase tracking-wider">
            Sedang ditanya…
          </div>
        )}
        {status === 'done' && answer && (
          <div className="text-[11px] text-white/50 mt-0.5 truncate">{answer}</div>
        )}
      </div>
    </li>
  );
}

function Circle({ status, index }: { status: 'done' | 'active' | 'pending'; index: number }) {
  if (status === 'done') {
    return (
      <div
        className="h-6 w-6 rounded-full flex items-center justify-center shrink-0"
        style={{
          background: 'linear-gradient(135deg, var(--accent), var(--accent-dark))',
          boxShadow: '0 0 0 1px rgba(255,255,255,0.05), 0 4px 14px rgba(45,106,79,0.35)',
        }}
        aria-label="Selesai"
      >
        <svg viewBox="0 0 12 12" className="h-3 w-3 text-white" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M2 6.5 L5 9 L10 3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>
    );
  }

  if (status === 'active') {
    return (
      <div
        className="h-6 w-6 rounded-full flex items-center justify-center shrink-0 font-mono-num text-[11px] text-text relative"
        style={{
          background: '#ffffff',
          boxShadow: '0 0 0 4px rgba(45,106,79,0.18), 0 6px 18px rgba(45,106,79,0.35)',
        }}
        aria-current="step"
      >
        <span
          aria-hidden
          className="absolute inset-0 rounded-full animate-pulse"
          style={{ boxShadow: '0 0 0 3px rgba(45,106,79,0.25)' }}
        />
        {index + 1}
      </div>
    );
  }

  return (
    <div
      className="h-6 w-6 rounded-full flex items-center justify-center shrink-0 font-mono-num text-[11px] text-white/40"
      style={{ background: 'rgba(255,255,255,0.04)', border: '0.5px solid rgba(255,255,255,0.08)' }}
    >
      {index + 1}
    </div>
  );
}
