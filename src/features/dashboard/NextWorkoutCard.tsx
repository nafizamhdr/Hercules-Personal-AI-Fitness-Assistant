import { useNavigate } from 'react-router-dom';
import type { HerculesProfile, Session } from '../../types';
import { nextWorkoutSuggestion } from '../../lib/metrics';

interface NextWorkoutCardProps {
  sessions: Session[];
  profile: HerculesProfile;
}

export function NextWorkoutCard({ sessions, profile }: NextWorkoutCardProps) {
  const navigate = useNavigate();
  const isNew = sessions.length === 0;
  const suggestion = nextWorkoutSuggestion(sessions, profile.goal);

  function handleClick() {
    navigate('/workout', {
      state: isNew ? undefined : { suggestedPrompt: suggestion.prompt },
    });
  }

  return (
    <div
      className="relative overflow-hidden rounded-[12px] p-5"
      style={{
        background:
          'linear-gradient(135deg, var(--accent) 0%, var(--accent-dark) 100%)',
        boxShadow: 'var(--shadow-glow-accent)',
      }}
    >
      <div
        aria-hidden
        className="absolute -right-12 -bottom-12 h-40 w-40 rounded-full opacity-25 pointer-events-none"
        style={{ background: 'rgba(255,255,255,0.35)', filter: 'blur(36px)' }}
      />
      <div className="relative">
        <div className="font-mono-num text-[10px] uppercase tracking-[0.18em] text-white/70 mb-1">
          {isNew ? 'Mulai Perjalananmu' : 'Sesi Berikutnya'}
        </div>
        <div className="text-white text-[17px] font-medium leading-tight">
          {isNew ? 'Workout Pertama' : suggestion.name}
        </div>
        {!isNew && (
          <div className="text-[11.5px] text-white/75 mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className="font-mono-num">~{suggestion.estMin} min</span>
            <span aria-hidden>·</span>
            <span>{suggestion.muscles.join(' · ')}</span>
          </div>
        )}

        <button
          type="button"
          onClick={handleClick}
          className="mt-4 w-full text-[13px] font-medium rounded-md py-2.5 transition-all duration-150 active:scale-[0.98]"
          style={{
            background: '#fff',
            color: 'var(--accent-dark)',
            boxShadow: '0 4px 14px rgba(0,0,0,0.15)',
          }}
        >
          {isNew ? 'Workout Pertama →' : 'Generate Workout →'}
        </button>
      </div>
    </div>
  );
}
