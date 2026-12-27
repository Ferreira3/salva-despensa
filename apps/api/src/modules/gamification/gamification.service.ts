import { diffCivilDays, formatUtcCivilDate, getTodayCivilDate } from '../../lib/dates.js';
import { AppError } from '../../lib/errors.js';
import { UserModel } from '../auth/user.model.js';
import {
  BADGE_CATALOG,
  calculateLevel,
  calculateNextStreak,
  calculateRescueXp,
  evaluateNewBadges,
  type RescueTier,
} from './gamification.rules.js';
import { XpEventModel, type XpEventDocument, type XpEventType } from './xp-event.model.js';

export interface UnlockedBadgeDTO {
  code: string;
  title: string;
}

export interface ConsumeRewardDTO {
  xpEarned: number;
  newTotalXp: number;
  newLevel: number;
  leveledUp: boolean;
  streakDays: number;
  unlockedBadges: UnlockedBadgeDTO[];
}

export interface BadgeStatusDTO {
  code: string;
  title: string;
  description: string;
  unlocked: boolean;
  unlockedAt: string | null;
}

export interface XpEventDTO {
  _id: string;
  type: XpEventType;
  points: number;
  description: string;
  referenceId: string | null;
  createdAt: string;
}

export interface GamificationProfileDTO {
  badges: BadgeStatusDTO[];
  recentEvents: XpEventDTO[];
}

function formatRescueDescription(tier: Exclude<RescueTier, 'expired'>, itemName: string, xp: number): string {
  const labels: Record<Exclude<RescueTier, 'expired'>, string> = {
    critical: 'Resgate crítico',
    attentive: 'Resgate atento',
    early: 'Resgate antecipado',
  };
  return `${labels[tier]} de "${itemName}" (+${xp} XP)`;
}

function toXpEventDTO(event: XpEventDocument): XpEventDTO {
  return {
    _id: event._id.toString(),
    type: event.type,
    points: event.points,
    description: event.description,
    referenceId: event.referenceId,
    createdAt: event.createdAt.toISOString(),
  };
}

export const gamificationService = {
  async applyItemConsumed(params: {
    userId: string;
    itemId: string;
    itemName: string;
    expirationDate: Date;
    estimatedPrice: number;
    now?: Date;
  }): Promise<ConsumeRewardDTO> {
    const user = await UserModel.findById(params.userId);
    if (!user) {
      throw AppError.unauthorized('Usuário não encontrado.');
    }

    const now = params.now ?? new Date();
    const todayCivil = getTodayCivilDate(now);
    const expirationCivil = formatUtcCivilDate(params.expirationDate);
    const daysUntilExpiration = diffCivilDays(todayCivil, expirationCivil);

    const { xpEarned, tier } = calculateRescueXp(daysUntilExpiration);

    if (tier === 'expired') {
      return {
        xpEarned: 0,
        newTotalXp: user.xp,
        newLevel: user.level,
        leveledUp: false,
        streakDays: user.streakDays,
        unlockedBadges: [],
      };
    }

    const previousLevel = user.level;
    const newTotalXp = user.xp + xpEarned;
    const newLevel = calculateLevel(newTotalXp);
    const leveledUp = newLevel > previousLevel;

    const nextStreak = calculateNextStreak(
      user.streakDays,
      user.lastActivityDate,
      todayCivil,
    );

    const addedSavings = Math.max(0, params.estimatedPrice);
    const newTotalSavedEstimate = Number((user.totalSavedEstimate + addedSavings).toFixed(2));

    await XpEventModel.create({
      userId: user._id,
      type: 'item_saved',
      points: xpEarned,
      description: formatRescueDescription(tier, params.itemName, xpEarned),
      referenceId: params.itemId,
    });

    const [totalSavedItemsCount, criticalRescuesCount] = await Promise.all([
      XpEventModel.countDocuments({
        userId: user._id,
        type: 'item_saved',
      }),
      XpEventModel.countDocuments({
        userId: user._id,
        type: 'item_saved',
        points: 50,
      }),
    ]);

    const existingBadgeCodes = new Set(user.badges.map((badge) => badge.code));
    const newlyUnlocked = evaluateNewBadges({
      existingBadgeCodes,
      totalSavedItemsCount,
      criticalRescuesCount,
      streakDays: nextStreak.streakDays,
      totalSavedEstimate: newTotalSavedEstimate,
    });

    if (newlyUnlocked.length > 0) {
      for (const badge of newlyUnlocked) {
        user.badges.push({
          code: badge.code,
          unlockedAt: now,
        });
      }

      await XpEventModel.insertMany(
        newlyUnlocked.map((badge) => ({
          userId: user._id,
          type: 'badge_unlocked' as const,
          points: 0,
          description: `Conquista desbloqueada: ${badge.title}`,
          referenceId: badge.code,
        })),
      );
    }

    user.xp = newTotalXp;
    user.level = newLevel;
    user.streakDays = nextStreak.streakDays;
    user.lastActivityDate = nextStreak.lastActivityDate;
    user.totalSavedEstimate = newTotalSavedEstimate;

    await user.save();

    return {
      xpEarned,
      newTotalXp,
      newLevel,
      leveledUp,
      streakDays: nextStreak.streakDays,
      unlockedBadges: newlyUnlocked.map((badge) => ({
        code: badge.code,
        title: badge.title,
      })),
    };
  },

  async applyItemDiscarded(userId: string): Promise<{ streakReset: boolean }> {
    const user = await UserModel.findById(userId);
    if (!user) {
      throw AppError.unauthorized('Usuário não encontrado.');
    }

    const streakReset = user.streakDays > 0;
    if (streakReset) {
      user.streakDays = 0;
      await user.save();
    }

    return { streakReset };
  },

  async getProfile(userId: string): Promise<GamificationProfileDTO> {
    const user = await UserModel.findById(userId);
    if (!user) {
      throw AppError.unauthorized('Usuário não encontrado.');
    }

    const recentEvents = await XpEventModel.find({ userId: user._id })
      .sort({ createdAt: -1 })
      .limit(20);

    const unlockedMap = new Map(
      user.badges.map((badge) => [badge.code, badge.unlockedAt.toISOString()]),
    );

    const badges: BadgeStatusDTO[] = BADGE_CATALOG.map((badge) => {
      const unlockedAt = unlockedMap.get(badge.code) ?? null;
      return {
        code: badge.code,
        title: badge.title,
        description: badge.description,
        unlocked: unlockedAt !== null,
        unlockedAt,
      };
    });

    return {
      badges,
      recentEvents: recentEvents.map(toXpEventDTO),
    };
  },
};
