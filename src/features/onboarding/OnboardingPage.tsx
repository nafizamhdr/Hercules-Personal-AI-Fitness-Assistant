import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppStore } from '../../store/useAppStore';
import { calculateTDEE } from '../../lib/tdee';
import type { HerculesProfile } from '../../types';
import { StepsSidebar } from './StepsSidebar';
import { OnboardingChat } from './OnboardingChat';

export function OnboardingPage() {
  const navigate = useNavigate();
  const profile = useAppStore((s) => s.profile);
  const updateProfile = useAppStore((s) => s.updateProfile);
  const addToast = useAppStore((s) => s.addToast);

  const [currentStep, setCurrentStep] = useState(0);
  const [completedAnswers, setCompletedAnswers] = useState<Record<number, string>>({});

  /* Skip onboarding if user already has a profile */
  useEffect(() => {
    if (profile) {
      navigate('/dashboard', { replace: true });
    }
  }, [profile, navigate]);

  function handleStepComplete(step: number, value: string) {
    setCompletedAnswers((prev) => ({ ...prev, [step]: value }));
    setCurrentStep((s) => Math.max(s, step + 1));
  }

  function handleProfileComplete(partial: Omit<HerculesProfile, 'tdee'>) {
    const tdee = calculateTDEE({
      weight_kg: partial.weight_kg,
      height_cm: partial.height_cm,
      age: partial.age,
      gender: partial.gender,
      daysPerWeek: partial.daysPerWeek,
    });
    const fullProfile: HerculesProfile = { ...partial, tdee };
    updateProfile(fullProfile);
    addToast({
      type: 'success',
      message: `Selamat datang, ${partial.name}! Profilmu sudah tersimpan.`,
    });
    navigate('/dashboard', { replace: true });
  }

  return (
    <div className="grid min-h-screen" style={{ gridTemplateColumns: '280px 1fr' }}>
      <StepsSidebar currentStep={currentStep} completedAnswers={completedAnswers} />
      <OnboardingChat
        onStepComplete={handleStepComplete}
        onProfileComplete={handleProfileComplete}
      />
    </div>
  );
}
