import { Types } from 'mongoose';
import {
  addCivilDays,
  getTodayCivilDate,
  parseCivilDate,
} from '../../lib/dates.js';
import { AppError } from '../../lib/errors.js';
import { UserModel } from '../auth/user.model.js';
import { calculateNextLevelXp } from '../gamification/gamification.rules.js';
import { PantryItemModel, type IPantryItem } from '../pantry/pantry.model.js';
import { toPantryItemDTO, type PantryItemDTO } from '../pantry/pantry.service.js';

export interface DashboardSummaryDTO {
  xp: number;
  level: number;
  nextLevelXp: number;
  streakDays: number;
  totalSavedEstimate: number;
  counts: {
    active: number;
    expiringIn3Days: number;
    consumedThisMonth: number;
    discardedThisMonth: number;
  };
  urgentItems: PantryItemDTO[];
}

interface DashboardFacetResult {
  activeCount: Array<{ count: number }>;
  expiringIn3DaysCount: Array<{ count: number }>;
  consumedThisMonthCount: Array<{ count: number }>;
  discardedThisMonthCount: Array<{ count: number }>;
  urgentItems: Array<IPantryItem & { _id: Types.ObjectId }>;
}

export const dashboardService = {
  async getSummary(
    userId: string,
    now: Date = new Date(),
  ): Promise<DashboardSummaryDTO> {
    const user = await UserModel.findById(userId).lean();
    if (!user) {
      throw AppError.unauthorized('Usuário não encontrado.');
    }

    const todayCivil = getTodayCivilDate(now);
    const in3DaysUtc = parseCivilDate(addCivilDays(todayCivil, 3));
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);

    const [aggregated] = await PantryItemModel.aggregate<DashboardFacetResult>([
      {
        $match: {
          userId: new Types.ObjectId(userId),
        },
      },
      {
        $facet: {
          activeCount: [
            { $match: { status: 'active' } },
            { $count: 'count' },
          ],
          expiringIn3DaysCount: [
            {
              $match: {
                status: 'active',
                expirationDate: { $lte: in3DaysUtc },
              },
            },
            { $count: 'count' },
          ],
          consumedThisMonthCount: [
            {
              $match: {
                status: 'consumed',
                consumedAt: { $gte: startOfMonth },
              },
            },
            { $count: 'count' },
          ],
          discardedThisMonthCount: [
            {
              $match: {
                status: 'discarded',
                $or: [
                  { discardedAt: { $gte: startOfMonth } },
                  { discardedAt: null, createdAt: { $gte: startOfMonth } },
                ],
              },
            },
            { $count: 'count' },
          ],
          urgentItems: [
            {
              $match: {
                status: 'active',
                expirationDate: { $lte: in3DaysUtc },
              },
            },
            { $sort: { expirationDate: 1, createdAt: 1 } },
            { $limit: 10 },
          ],
        },
      },
    ]);

    const summary = aggregated ?? {
      activeCount: [],
      expiringIn3DaysCount: [],
      consumedThisMonthCount: [],
      discardedThisMonthCount: [],
      urgentItems: [],
    };

    return {
      xp: user.xp,
      level: user.level,
      nextLevelXp: calculateNextLevelXp(user.level),
      streakDays: user.streakDays,
      totalSavedEstimate: user.totalSavedEstimate,
      counts: {
        active: summary.activeCount[0]?.count ?? 0,
        expiringIn3Days: summary.expiringIn3DaysCount[0]?.count ?? 0,
        consumedThisMonth: summary.consumedThisMonthCount[0]?.count ?? 0,
        discardedThisMonth: summary.discardedThisMonthCount[0]?.count ?? 0,
      },
      urgentItems: summary.urgentItems.map((item) =>
        toPantryItemDTO(item, todayCivil),
      ),
    };
  },
};
