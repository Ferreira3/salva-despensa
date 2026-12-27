import { addCivilDays } from '../../lib/dates.js';

export type RescueTier = 'expired' | 'critical' | 'attentive' | 'early';

export interface BadgeDefinition {
  code: 'primeiro_resgate' | 'salva_vidas' | 'semana_zero' | 'chef_economico';
  title: string;
  description: string;
}

export const BADGE_CATALOG: readonly BadgeDefinition[] = [
  {
    code: 'primeiro_resgate',
    title: 'Primeiro Resgate',
    description: 'Consumir o 1º item antes do vencimento.',
  },
  {
    code: 'salva_vidas',
    title: 'Salva-Vidas',
    description: 'Acumular 5 resgates críticos (<= 2 dias para vencer).',
  },
  {
    code: 'semana_zero',
    title: 'Semana Zero',
    description: 'Atingir 7 dias seguidos sem desperdício.',
  },
  {
    code: 'chef_economico',
    title: 'Chef Econômico',
    description: 'Atingir R$ 100 em economia estimada.',
  },
] as const;

export const XP_PER_LEVEL = 250;

export function calculateLevel(xp: number): number {
  return Math.floor(Math.max(0, xp) / XP_PER_LEVEL) + 1;
}

export function calculateNextLevelXp(level: number): number {
  return Math.max(1, level) * XP_PER_LEVEL;
}

export function calculateRescueXp(daysUntilExpiration: number): {
  xpEarned: number;
  tier: RescueTier;
} {
  if (daysUntilExpiration < 0) {
    return { xpEarned: 0, tier: 'expired' };
  }
  if (daysUntilExpiration <= 2) {
    return { xpEarned: 50, tier: 'critical' };
  }
  if (daysUntilExpiration <= 7) {
    return { xpEarned: 25, tier: 'attentive' };
  }
  return { xpEarned: 10, tier: 'early' };
}

export function calculateNextStreak(
  currentStreak: number,
  lastActivityDate: string | null,
  todayCivilDate: string,
): { streakDays: number; lastActivityDate: string } {
  if (lastActivityDate === todayCivilDate) {
    return {
      streakDays: currentStreak > 0 ? currentStreak : 1,
      lastActivityDate: todayCivilDate,
    };
  }

  const yesterdayCivilDate = addCivilDays(todayCivilDate, -1);
  if (lastActivityDate === yesterdayCivilDate) {
    return {
      streakDays: currentStreak + 1,
      lastActivityDate: todayCivilDate,
    };
  }

  return {
    streakDays: 1,
    lastActivityDate: todayCivilDate,
  };
}

export interface BadgeEvaluationInput {
  existingBadgeCodes: Set<string>;
  totalSavedItemsCount: number;
  criticalRescuesCount: number;
  streakDays: number;
  totalSavedEstimate: number;
}

export function evaluateNewBadges(input: BadgeEvaluationInput): BadgeDefinition[] {
  const unlocked: BadgeDefinition[] = [];

  for (const badge of BADGE_CATALOG) {
    if (input.existingBadgeCodes.has(badge.code)) {
      continue;
    }

    const meetsCondition =
      (badge.code === 'primeiro_resgate' && input.totalSavedItemsCount >= 1) ||
      (badge.code === 'salva_vidas' && input.criticalRescuesCount >= 5) ||
      (badge.code === 'semana_zero' && input.streakDays >= 7) ||
      (badge.code === 'chef_economico' && input.totalSavedEstimate >= 100);

    if (meetsCondition) {
      unlocked.push(badge);
    }
  }

  return unlocked;
}
