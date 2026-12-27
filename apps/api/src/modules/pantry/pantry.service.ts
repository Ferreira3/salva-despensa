import { Types } from 'mongoose';
import {
  diffCivilDays,
  formatUtcCivilDate,
  getTodayCivilDate,
  parseCivilDate,
} from '../../lib/dates.js';
import { AppError } from '../../lib/errors.js';
import {
  gamificationService,
  type ConsumeRewardDTO,
} from '../gamification/gamification.service.js';
import {
  PantryItemModel,
  type IPantryItem,
  type PantryItemDocument,
  type PantrySource,
  type PantryStatus,
  type PantryUnit,
} from './pantry.model.js';
import type {
  CreatePantryItemBody,
  ListPantryQuery,
  UpdatePantryItemBody,
} from './pantry.schemas.js';

export interface PantryItemDTO {
  _id: string;
  userId: string;
  name: string;
  category: string;
  quantity: number;
  unit: PantryUnit;
  expirationDate: string;
  daysUntilExpiration: number;
  estimatedPrice: number;
  status: PantryStatus;
  source: PantrySource;
  externalCode: string | null;
  imageUrl: string | null;
  consumedAt: string | null;
  createdAt: string;
}

type PantryItemLike = Pick<
  IPantryItem,
  | 'userId'
  | 'name'
  | 'category'
  | 'quantity'
  | 'unit'
  | 'expirationDate'
  | 'estimatedPrice'
  | 'status'
  | 'source'
  | 'externalCode'
  | 'imageUrl'
  | 'consumedAt'
  | 'createdAt'
> & { _id: Types.ObjectId };

export function toPantryItemDTO(
  item: PantryItemDocument | PantryItemLike,
  todayCivilDate: string = getTodayCivilDate(),
): PantryItemDTO {
  const expirationDateStr = formatUtcCivilDate(new Date(item.expirationDate));
  return {
    _id: item._id.toString(),
    userId: item.userId.toString(),
    name: item.name,
    category: item.category,
    quantity: item.quantity,
    unit: item.unit,
    expirationDate: expirationDateStr,
    daysUntilExpiration: diffCivilDays(todayCivilDate, expirationDateStr),
    estimatedPrice: item.estimatedPrice,
    status: item.status,
    source: item.source,
    externalCode: item.externalCode ?? null,
    imageUrl: item.imageUrl ?? null,
    consumedAt: item.consumedAt ? new Date(item.consumedAt).toISOString() : null,
    createdAt: new Date(item.createdAt).toISOString(),
  };
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export const pantryService = {
  async list(
    userId: string,
    query: ListPantryQuery,
  ): Promise<{ items: PantryItemDTO[] }> {
    const filter: Record<string, unknown> = {
      userId: new Types.ObjectId(userId),
    };

    if (query.status !== 'all') {
      filter.status = query.status;
    }

    if (query.category) {
      filter.category = new RegExp(`^${escapeRegex(query.category)}$`, 'i');
    }

    const sortOptions: Record<string, 1 | -1> =
      query.sort === 'created_desc'
        ? { createdAt: -1 }
        : { expirationDate: 1, createdAt: -1 };

    const items = await PantryItemModel.find(filter).sort(sortOptions);
    const today = getTodayCivilDate();

    return {
      items: items.map((item) => toPantryItemDTO(item, today)),
    };
  },

  async create(
    userId: string,
    input: CreatePantryItemBody,
  ): Promise<{ item: PantryItemDTO }> {
    const item = await PantryItemModel.create({
      userId: new Types.ObjectId(userId),
      name: input.name,
      category: input.category,
      quantity: input.quantity,
      unit: input.unit,
      expirationDate: parseCivilDate(input.expirationDate),
      estimatedPrice: input.estimatedPrice,
      status: 'active',
      source: input.source,
      externalCode: input.externalCode ?? null,
      imageUrl: input.imageUrl ?? null,
      consumedAt: null,
      discardedAt: null,
    });

    return {
      item: toPantryItemDTO(item),
    };
  },

  async update(
    userId: string,
    itemId: string,
    input: UpdatePantryItemBody,
  ): Promise<{ item: PantryItemDTO }> {
    const existing = await PantryItemModel.findOne({
      _id: itemId,
      userId: new Types.ObjectId(userId),
    });

    if (!existing) {
      throw AppError.notFound('Item não encontrado na despensa.');
    }

    if (existing.status !== 'active') {
      throw AppError.conflict('Apenas itens ativos podem ser editados.');
    }

    if (input.name !== undefined) existing.name = input.name;
    if (input.category !== undefined) existing.category = input.category;
    if (input.quantity !== undefined) existing.quantity = input.quantity;
    if (input.unit !== undefined) existing.unit = input.unit;
    if (input.expirationDate !== undefined) {
      existing.expirationDate = parseCivilDate(input.expirationDate);
    }
    if (input.estimatedPrice !== undefined) {
      existing.estimatedPrice = input.estimatedPrice;
    }
    if (input.imageUrl !== undefined) {
      existing.imageUrl = input.imageUrl;
    }

    await existing.save();

    return {
      item: toPantryItemDTO(existing),
    };
  },

  async consume(
    userId: string,
    itemId: string,
  ): Promise<{ item: PantryItemDTO; reward: ConsumeRewardDTO }> {
    const now = new Date();
    const ownerObjectId = new Types.ObjectId(userId);

    // Transição atômica de "active" -> "consumed" evita XP duplicado em cliques duplos
    const updated = await PantryItemModel.findOneAndUpdate(
      {
        _id: itemId,
        userId: ownerObjectId,
        status: 'active',
      },
      {
        $set: {
          status: 'consumed',
          consumedAt: now,
        },
      },
      { new: true },
    );

    if (!updated) {
      const existing = await PantryItemModel.findOne({
        _id: itemId,
        userId: ownerObjectId,
      }).lean();

      if (!existing) {
        throw AppError.notFound('Item não encontrado na despensa.');
      }

      throw AppError.conflict(
        'Este item não está mais ativo e não pode ser consumido novamente.',
      );
    }

    const reward = await gamificationService.applyItemConsumed({
      userId,
      itemId: updated._id.toString(),
      itemName: updated.name,
      expirationDate: updated.expirationDate,
      estimatedPrice: updated.estimatedPrice,
      now,
    });

    return {
      item: toPantryItemDTO(updated, getTodayCivilDate(now)),
      reward,
    };
  },

  async discard(
    userId: string,
    itemId: string,
  ): Promise<{ item: PantryItemDTO; streakReset: boolean }> {
    const now = new Date();
    const ownerObjectId = new Types.ObjectId(userId);

    const updated = await PantryItemModel.findOneAndUpdate(
      {
        _id: itemId,
        userId: ownerObjectId,
        status: 'active',
      },
      {
        $set: {
          status: 'discarded',
          discardedAt: now,
        },
      },
      { new: true },
    );

    if (!updated) {
      const existing = await PantryItemModel.findOne({
        _id: itemId,
        userId: ownerObjectId,
      }).lean();

      if (!existing) {
        throw AppError.notFound('Item não encontrado na despensa.');
      }

      throw AppError.conflict(
        'Este item não está mais ativo e não pode ser descartado.',
      );
    }

    const { streakReset } = await gamificationService.applyItemDiscarded(userId);

    return {
      item: toPantryItemDTO(updated, getTodayCivilDate(now)),
      streakReset,
    };
  },

  async remove(userId: string, itemId: string): Promise<void> {
    const deleted = await PantryItemModel.findOneAndDelete({
      _id: itemId,
      userId: new Types.ObjectId(userId),
    });

    if (!deleted) {
      throw AppError.notFound('Item não encontrado na despensa.');
    }
  },
};
