/**
 * TDEE + macro calculator. Pure functions, no React, no IO.
 * Harris-Benedict (revised 1984) BMR × activity multiplier.
 */

import type { Goal, HerculesProfile } from '../types';

type TdeeInputs = Pick<
  HerculesProfile,
  'weight_kg' | 'height_cm' | 'age' | 'gender' | 'daysPerWeek'
>;

const ACTIVITY_MULTIPLIER: Record<number, number> = {
  1: 1.2,
  2: 1.375,
  3: 1.375,
  4: 1.55,
  5: 1.55,
  6: 1.725,
  7: 1.9,
};

export function calculateTDEE(profile: TdeeInputs): number {
  const { weight_kg, height_cm, age, gender, daysPerWeek } = profile;

  const bmr =
    gender === 'male'
      ? 88.36 + 13.4 * weight_kg + 4.8 * height_cm - 5.7 * age
      : 447.6 + 9.2 * weight_kg + 3.1 * height_cm - 4.3 * age;

  const clampedDays = Math.max(1, Math.min(7, Math.round(daysPerWeek)));
  const multiplier = ACTIVITY_MULTIPLIER[clampedDays] ?? 1.375;

  return Math.round(bmr * multiplier);
}

export interface MacroTargets {
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  calories: number;
}

interface MacroSplit {
  caloriesDelta: number;
  proteinPerKg: number;
  fatPctOfKcal: number;
}

const MACRO_SPLIT_BY_GOAL: Record<Goal, MacroSplit> = {
  fat_loss: { caloriesDelta: -400, proteinPerKg: 2.2, fatPctOfKcal: 0.25 },
  muscle_gain: { caloriesDelta: 300, proteinPerKg: 2.0, fatPctOfKcal: 0.25 },
  strength: { caloriesDelta: 200, proteinPerKg: 2.0, fatPctOfKcal: 0.3 },
  endurance: { caloriesDelta: 100, proteinPerKg: 1.6, fatPctOfKcal: 0.2 },
  general: { caloriesDelta: 0, proteinPerKg: 1.8, fatPctOfKcal: 0.25 },
};

const KCAL_PER_G = { protein: 4, carbs: 4, fat: 9 };

export function getMacroTargets(tdee: number, goal: Goal, weight_kg: number): MacroTargets {
  const split = MACRO_SPLIT_BY_GOAL[goal];
  const calories = tdee + split.caloriesDelta;
  const protein_g = Math.round(split.proteinPerKg * weight_kg);
  const fat_g = Math.round((calories * split.fatPctOfKcal) / KCAL_PER_G.fat);
  const carbs_kcal = calories - protein_g * KCAL_PER_G.protein - fat_g * KCAL_PER_G.fat;
  const carbs_g = Math.max(0, Math.round(carbs_kcal / KCAL_PER_G.carbs));

  return {
    protein_g,
    carbs_g,
    fat_g,
    calories: Math.round(calories),
  };
}
