import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../../app.js';
import {
  connectDatabase,
  disconnectDatabase,
  isDatabaseConnected,
} from '../../config/database.js';
import { addCivilDays, getTodayCivilDate } from '../../lib/dates.js';
import { UserModel } from '../auth/user.model.js';
import { XpEventModel } from '../gamification/xp-event.model.js';
import { PantryItemModel } from './pantry.model.js';

const TEST_MONGODB_URI =
  process.env.TEST_MONGODB_URI ?? 'mongodb://localhost:27017/salva-despensa-test';

describe('Pantry, Gamification & Dashboard API (Phase 2)', () => {
  let app: FastifyInstance;
  let appInitialized = false;

  async function createAuthenticatedUser(email: string, name = 'Usuário Teste') {
    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: {
        name,
        email,
        password: 'password123',
      },
    });
    expect(res.statusCode).toBe(201);
    const body = res.json();
    return {
      userId: body.user._id as string,
      token: body.token as string,
      headers: { authorization: `Bearer ${body.token as string}` },
    };
  }

  beforeAll(async () => {
    await connectDatabase(TEST_MONGODB_URI);
    await Promise.all([
      UserModel.syncIndexes(),
      PantryItemModel.syncIndexes(),
      XpEventModel.syncIndexes(),
    ]);
    app = await buildApp({ logger: false });
    await app.ready();
    appInitialized = true;
  });

  beforeEach(async () => {
    await Promise.all([
      UserModel.deleteMany({}),
      PantryItemModel.deleteMany({}),
      XpEventModel.deleteMany({}),
    ]);
  });

  afterAll(async () => {
    if (isDatabaseConnected()) {
      await Promise.all([
        UserModel.deleteMany({}),
        PantryItemModel.deleteMany({}),
        XpEventModel.deleteMany({}),
      ]);
    }
    if (appInitialized) {
      await app.close();
    }
    await disconnectDatabase();
  });

  it('supports CRUD, filtering, sorting, editing, deleting, and ownership isolation', async () => {
    const userA = await createAuthenticatedUser('a@example.com', 'Ana');
    const userB = await createAuthenticatedUser('b@example.com', 'Bruno');
    const today = getTodayCivilDate();

    const item1Res = await app.inject({
      method: 'POST',
      url: '/api/pantry',
      headers: userA.headers,
      payload: {
        name: 'Iogurte Natural',
        category: 'Laticínios',
        quantity: 2,
        unit: 'un',
        expirationDate: addCivilDays(today, 2),
        estimatedPrice: 9.5,
      },
    });
    expect(item1Res.statusCode).toBe(201);
    const item1 = item1Res.json().item;
    expect(item1).toMatchObject({
      name: 'Iogurte Natural',
      category: 'Laticínios',
      status: 'active',
      daysUntilExpiration: 2,
      source: 'manual',
    });

    const item2Res = await app.inject({
      method: 'POST',
      url: '/api/pantry',
      headers: userA.headers,
      payload: {
        name: 'Arroz Integral',
        category: 'Grãos',
        quantity: 1,
        unit: 'kg',
        expirationDate: addCivilDays(today, 20),
        estimatedPrice: 12,
      },
    });
    expect(item2Res.statusCode).toBe(201);
    const item2 = item2Res.json().item;

    // Ordenação padrão é expiration_asc
    const listRes = await app.inject({
      method: 'GET',
      url: '/api/pantry',
      headers: userA.headers,
    });
    expect(listRes.statusCode).toBe(200);
    expect(listRes.json().items.map((i: { name: string }) => i.name)).toEqual([
      'Iogurte Natural',
      'Arroz Integral',
    ]);

    // Filtro por categoria (case-insensitive)
    const filteredRes = await app.inject({
      method: 'GET',
      url: '/api/pantry?category=latic%C3%ADnios',
      headers: userA.headers,
    });
    expect(filteredRes.statusCode).toBe(200);
    expect(filteredRes.json().items).toHaveLength(1);
    expect(filteredRes.json().items[0].name).toBe('Iogurte Natural');

    // Edição de item ativo
    const editRes = await app.inject({
      method: 'PATCH',
      url: `/api/pantry/${item1._id}`,
      headers: userA.headers,
      payload: { quantity: 3, estimatedPrice: 14.25 },
    });
    expect(editRes.statusCode).toBe(200);
    expect(editRes.json().item.quantity).toBe(3);
    expect(editRes.json().item.estimatedPrice).toBe(14.25);

    // Isolamento de propriedade: usuário B não pode ver, editar, consumir nem excluir itens do usuário A
    const userBList = await app.inject({
      method: 'GET',
      url: '/api/pantry',
      headers: userB.headers,
    });
    expect(userBList.json().items).toHaveLength(0);

    const userBConsume = await app.inject({
      method: 'PATCH',
      url: `/api/pantry/${item1._id}/consume`,
      headers: userB.headers,
    });
    expect(userBConsume.statusCode).toBe(404);

    // Remove item2 sem afetar XP ou streak
    const delRes = await app.inject({
      method: 'DELETE',
      url: `/api/pantry/${item2._id}`,
      headers: userA.headers,
    });
    expect(delRes.statusCode).toBe(204);
  });

  it('awards XP, updates level/streak/savings, unlocks badges, and enforces idempotent consume', async () => {
    const user = await createAuthenticatedUser('hero@example.com', 'Hero');
    const today = getTodayCivilDate();

    // 1. Item vencido concede 0 XP e NÃO desbloqueia primeiro_resgate
    const expiredCreate = await app.inject({
      method: 'POST',
      url: '/api/pantry',
      headers: user.headers,
      payload: {
        name: 'Leite Vencido',
        category: 'Laticínios',
        quantity: 1,
        unit: 'L',
        expirationDate: addCivilDays(today, -1),
        estimatedPrice: 8,
      },
    });
    const expiredId = expiredCreate.json().item._id;

    const expiredConsume = await app.inject({
      method: 'PATCH',
      url: `/api/pantry/${expiredId}/consume`,
      headers: user.headers,
    });
    expect(expiredConsume.statusCode).toBe(200);
    expect(expiredConsume.json().reward).toEqual({
      xpEarned: 0,
      newTotalXp: 0,
      newLevel: 1,
      leveledUp: false,
      streakDays: 0,
      unlockedBadges: [],
    });

    // Consumir o mesmo item duas vezes retorna 409 Conflict
    const duplicateConsume = await app.inject({
      method: 'PATCH',
      url: `/api/pantry/${expiredId}/consume`,
      headers: user.headers,
    });
    expect(duplicateConsume.statusCode).toBe(409);
    expect(duplicateConsume.json().error.code).toBe('CONFLICT');

    // 2. Cinco resgates críticos (5 * 50 XP = 250 XP -> Nível 2, R$ 110 economizados)
    let lastReward: Record<string, unknown> = {};
    for (let i = 1; i <= 5; i++) {
      const created = await app.inject({
        method: 'POST',
        url: '/api/pantry',
        headers: user.headers,
        payload: {
          name: `Item Crítico ${i}`,
          category: 'Hortifruti',
          quantity: 1,
          unit: 'un',
          expirationDate: addCivilDays(today, 1),
          estimatedPrice: 22,
        },
      });
      const id = created.json().item._id;

      // Simula streak = 6 ontem antes do 5º resgate para desbloquear também semana_zero
      if (i === 5) {
        await UserModel.findByIdAndUpdate(user.userId, {
          streakDays: 6,
          lastActivityDate: addCivilDays(today, -1),
        });
      }

      const consumeRes = await app.inject({
        method: 'PATCH',
        url: `/api/pantry/${id}/consume`,
        headers: user.headers,
      });
      expect(consumeRes.statusCode).toBe(200);
      const body = consumeRes.json();
      lastReward = body.reward;

      if (i === 1) {
        expect(body.reward.xpEarned).toBe(50);
        expect(body.reward.streakDays).toBe(1);
        expect(body.reward.unlockedBadges).toEqual([
          { code: 'primeiro_resgate', title: 'Primeiro Resgate' },
        ]);
      }
    }

    expect(lastReward).toMatchObject({
      xpEarned: 50,
      newTotalXp: 250,
      newLevel: 2,
      leveledUp: true,
      streakDays: 7,
    });
    expect(
      (lastReward.unlockedBadges as Array<{ code: string }>).map((b) => b.code),
    ).toEqual(['salva_vidas', 'semana_zero', 'chef_economico']);

    // Valida perfil de gamificação
    const profileRes = await app.inject({
      method: 'GET',
      url: '/api/gamification/profile',
      headers: user.headers,
    });
    expect(profileRes.statusCode).toBe(200);
    const profile = profileRes.json();
    expect(profile.badges).toHaveLength(4);
    expect(profile.badges.every((b: { unlocked: boolean }) => b.unlocked)).toBe(true);
    // 5 eventos item_saved + 4 eventos badge_unlocked = 9 registros de auditoria
    expect(profile.recentEvents).toHaveLength(9);
  });

  it('resets streak on discard and aggregates accurate counts in GET /api/dashboard/summary', async () => {
    const user = await createAuthenticatedUser('dash@example.com', 'Clara');
    const today = getTodayCivilDate();

    // Cria 4 itens: 1 ativo urgente, 1 ativo futuro, 1 para consumir e 1 para descartar
    const [urgentRes, futureRes, consumeTargetRes, discardTargetRes] =
      await Promise.all([
        app.inject({
          method: 'POST',
          url: '/api/pantry',
          headers: user.headers,
          payload: {
            name: 'Tomate Cereja',
            category: 'Hortifruti',
            quantity: 300,
            unit: 'g',
            expirationDate: addCivilDays(today, 2),
            estimatedPrice: 10,
          },
        }),
        app.inject({
          method: 'POST',
          url: '/api/pantry',
          headers: user.headers,
          payload: {
            name: 'Feijão Preto',
            category: 'Grãos',
            quantity: 1,
            unit: 'kg',
            expirationDate: addCivilDays(today, 30),
            estimatedPrice: 9,
          },
        }),
        app.inject({
          method: 'POST',
          url: '/api/pantry',
          headers: user.headers,
          payload: {
            name: 'Queijo Minas',
            category: 'Laticínios',
            quantity: 1,
            unit: 'un',
            expirationDate: addCivilDays(today, 5),
            estimatedPrice: 25,
          },
        }),
        app.inject({
          method: 'POST',
          url: '/api/pantry',
          headers: user.headers,
          payload: {
            name: 'Alface',
            category: 'Hortifruti',
            quantity: 1,
            unit: 'un',
            expirationDate: addCivilDays(today, 0),
            estimatedPrice: 5,
          },
        }),
      ]);

    expect(urgentRes.statusCode).toBe(201);
    expect(futureRes.statusCode).toBe(201);

    // Consome Queijo Minas (+25 XP, streak = 1, economia = 25)
    const consumed = await app.inject({
      method: 'PATCH',
      url: `/api/pantry/${consumeTargetRes.json().item._id}/consume`,
      headers: user.headers,
    });
    expect(consumed.statusCode).toBe(200);
    expect(consumed.json().reward.xpEarned).toBe(25);
    expect(consumed.json().reward.streakDays).toBe(1);

    // Descarta Alface -> zera o streak para 0
    const discarded = await app.inject({
      method: 'PATCH',
      url: `/api/pantry/${discardTargetRes.json().item._id}/discard`,
      headers: user.headers,
    });
    expect(discarded.statusCode).toBe(200);
    expect(discarded.json()).toMatchObject({
      item: { status: 'discarded' },
      streakReset: true,
    });

    // Segundo descarte retorna 409
    const duplicateDiscard = await app.inject({
      method: 'PATCH',
      url: `/api/pantry/${discardTargetRes.json().item._id}/discard`,
      headers: user.headers,
    });
    expect(duplicateDiscard.statusCode).toBe(409);

    // Valida resumo do Dashboard
    const dashboardRes = await app.inject({
      method: 'GET',
      url: '/api/dashboard/summary',
      headers: user.headers,
    });
    expect(dashboardRes.statusCode).toBe(200);
    const summary = dashboardRes.json();

    expect(summary).toMatchObject({
      xp: 25,
      level: 1,
      nextLevelXp: 250,
      streakDays: 0,
      totalSavedEstimate: 25,
      counts: {
        active: 2,
        expiringIn3Days: 1,
        consumedThisMonth: 1,
        discardedThisMonth: 1,
      },
    });
    expect(summary.urgentItems).toHaveLength(1);
    expect(summary.urgentItems[0].name).toBe('Tomate Cereja');
  });
});
