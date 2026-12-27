import { describe, expect, it } from 'vitest';
import {
  addCivilDays,
  diffCivilDays,
  formatUtcCivilDate,
  isValidCivilDate,
  parseCivilDate,
} from '../../lib/dates.js';
import {
  calculateLevel,
  calculateNextLevelXp,
  calculateNextStreak,
  calculateRescueXp,
  evaluateNewBadges,
} from './gamification.rules.js';

describe('Civil Date Helpers', () => {
  it('validates YYYY-MM-DD civil dates accurately', () => {
    expect(isValidCivilDate('2026-12-30')).toBe(true);
    expect(isValidCivilDate('2024-02-29')).toBe(true); // ano bissexto
    expect(isValidCivilDate('2026-02-29')).toBe(false); // ano não bissexto
    expect(isValidCivilDate('2026-02-31')).toBe(false);
    expect(isValidCivilDate('30-12-2026')).toBe(false);
  });

  it('parses, formats, adds and diffs civil days without timezone drift', () => {
    const parsed = parseCivilDate('2026-12-30');
    expect(formatUtcCivilDate(parsed)).toBe('2026-12-30');
    expect(addCivilDays('2026-12-30', 3)).toBe('2027-01-02');
    expect(addCivilDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(diffCivilDays('2026-12-27', '2026-12-29')).toBe(2);
    expect(diffCivilDays('2026-12-27', '2026-12-27')).toBe(0);
    expect(diffCivilDays('2026-12-27', '2026-12-26')).toBe(-1);
  });
});

describe('Gamification Rules (GAMIFICATION.md)', () => {
  it('awards exact XP tiers by daysUntilExpiration', () => {
    expect(calculateRescueXp(-1)).toEqual({ xpEarned: 0, tier: 'expired' });
    expect(calculateRescueXp(0)).toEqual({ xpEarned: 50, tier: 'critical' });
    expect(calculateRescueXp(2)).toEqual({ xpEarned: 50, tier: 'critical' });
    expect(calculateRescueXp(3)).toEqual({ xpEarned: 25, tier: 'attentive' });
    expect(calculateRescueXp(7)).toEqual({ xpEarned: 25, tier: 'attentive' });
    expect(calculateRescueXp(8)).toEqual({ xpEarned: 10, tier: 'early' });
    expect(calculateRescueXp(30)).toEqual({ xpEarned: 10, tier: 'early' });
  });

  it('calculates levels and nextLevelXp using Math.floor(xp / 250) + 1', () => {
    expect(calculateLevel(0)).toBe(1);
    expect(calculateLevel(249)).toBe(1);
    expect(calculateLevel(250)).toBe(2);
    expect(calculateLevel(300)).toBe(2);
    expect(calculateNextLevelXp(1)).toBe(250);
    expect(calculateNextLevelXp(2)).toBe(500);
  });

  it('computes streak transitions across same day, consecutive day, gap, and post-reset', () => {
    // Primeira atividade registrada
    expect(calculateNextStreak(0, null, '2026-12-27')).toEqual({
      streakDays: 1,
      lastActivityDate: '2026-12-27',
    });

    // Mesmo dia mantém o streak atual
    expect(calculateNextStreak(3, '2026-12-27', '2026-12-27')).toEqual({
      streakDays: 3,
      lastActivityDate: '2026-12-27',
    });

    // Mesmo dia após reset por descarte restaura o streak para 1
    expect(calculateNextStreak(0, '2026-12-27', '2026-12-27')).toEqual({
      streakDays: 1,
      lastActivityDate: '2026-12-27',
    });

    // Dia consecutivo incrementa o streak
    expect(calculateNextStreak(3, '2026-12-26', '2026-12-27')).toEqual({
      streakDays: 4,
      lastActivityDate: '2026-12-27',
    });

    // Lacuna de dias reinicia o streak em 1
    expect(calculateNextStreak(5, '2026-12-25', '2026-12-27')).toEqual({
      streakDays: 1,
      lastActivityDate: '2026-12-27',
    });
  });

  it('unlocks each MVP badge once when conditions are met', () => {
    const first = evaluateNewBadges({
      existingBadgeCodes: new Set(),
      totalSavedItemsCount: 1,
      criticalRescuesCount: 1,
      streakDays: 1,
      totalSavedEstimate: 15,
    });
    expect(first.map((b) => b.code)).toEqual(['primeiro_resgate']);

    const allRemaining = evaluateNewBadges({
      existingBadgeCodes: new Set(['primeiro_resgate']),
      totalSavedItemsCount: 5,
      criticalRescuesCount: 5,
      streakDays: 7,
      totalSavedEstimate: 100,
    });
    expect(allRemaining.map((b) => b.code)).toEqual([
      'salva_vidas',
      'semana_zero',
      'chef_economico',
    ]);

    const noneAgain = evaluateNewBadges({
      existingBadgeCodes: new Set([
        'primeiro_resgate',
        'salva_vidas',
        'semana_zero',
        'chef_economico',
      ]),
      totalSavedItemsCount: 10,
      criticalRescuesCount: 10,
      streakDays: 14,
      totalSavedEstimate: 300,
    });
    expect(noneAgain).toEqual([]);
  });
});
