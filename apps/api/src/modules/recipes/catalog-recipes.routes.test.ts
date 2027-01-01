import type { FastifyInstance } from 'fastify';
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { buildApp } from '../../app.js';
import {
  connectDatabase,
  disconnectDatabase,
  isDatabaseConnected,
} from '../../config/database.js';
import { addCivilDays, getTodayCivilDate } from '../../lib/dates.js';
import { UserModel } from '../auth/user.model.js';
import { PantryItemModel } from '../pantry/pantry.model.js';
import { RecipeCacheModel } from './recipe-cache.model.js';

const TEST_MONGODB_URI =
  process.env.TEST_MONGODB_URI ??
  'mongodb://localhost:27017/salva-despensa-test';

describe('Catalog (Open Food Facts) & Recipes (TheMealDB) API (Phase 3)', () => {
  let app: FastifyInstance;
  let appInitialized = false;

  async function createAuthenticatedUser(email = 'chef@example.com') {
    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: {
        name: 'Chef Teste',
        email,
        password: 'password123',
      },
    });
    expect(res.statusCode).toBe(201);
    const body = res.json();
    return {
      userId: body.user._id as string,
      headers: { authorization: `Bearer ${body.token as string}` },
    };
  }

  beforeAll(async () => {
    await connectDatabase(TEST_MONGODB_URI);
    await Promise.all([
      UserModel.syncIndexes(),
      PantryItemModel.syncIndexes(),
      RecipeCacheModel.syncIndexes(),
    ]);
    app = await buildApp({ logger: false });
    await app.ready();
    appInitialized = true;
  });

  beforeEach(async () => {
    await Promise.all([
      UserModel.deleteMany({}),
      PantryItemModel.deleteMany({}),
      RecipeCacheModel.deleteMany({}),
    ]);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  afterAll(async () => {
    if (isDatabaseConnected()) {
      await Promise.all([
        UserModel.deleteMany({}),
        PantryItemModel.deleteMany({}),
        RecipeCacheModel.deleteMany({}),
      ]);
    }
    if (appInitialized) {
      await app.close();
    }
    await disconnectDatabase();
  });

  it('creates 24h TTL index on recipeCache collection', async () => {
    const indexes = await RecipeCacheModel.collection.indexes();
    const ttlIndex = indexes.find(
      (idx) => idx.key && (idx.key as Record<string, unknown>).cachedAt === 1,
    );
    expect(ttlIndex).toBeDefined();
    expect(ttlIndex?.expireAfterSeconds).toBe(86400);
  });

  it('GET /api/catalog/search validates query, normalizes Open Food Facts products, and handles failures gracefully', async () => {
    const user = await createAuthenticatedUser('catalog@example.com');

    // Termo curto retorna 400 VALIDATION_ERROR
    const invalidRes = await app.inject({
      method: 'GET',
      url: '/api/catalog/search?q=a',
      headers: user.headers,
    });
    expect(invalidRes.statusCode).toBe(400);
    expect(invalidRes.json().error.code).toBe('VALIDATION_ERROR');

    // Mock da resposta da Open Food Facts com duplicata e item incompleto
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            products: [
              {
                code: '7891234567890',
                product_name_pt: 'Leite Integral',
                brands: 'Marca X, Outra Marca',
                categories_tags: ['en:dairies', 'en:milks'],
                image_front_small_url: 'https://images.example.com/leite.jpg',
              },
              {
                // Código duplicado deve ser ignorado
                code: '7891234567890',
                product_name: 'Leite Duplicado',
              },
              {
                // Item sem nome deve ser ignorado
                code: '7899999999999',
                product_name: '',
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      ),
    );

    const searchRes = await app.inject({
      method: 'GET',
      url: '/api/catalog/search?q=leite',
      headers: user.headers,
    });
    expect(searchRes.statusCode).toBe(200);
    expect(searchRes.json()).toEqual({
      results: [
        {
          externalCode: '7891234567890',
          name: 'Leite Integral',
          brand: 'Marca X',
          category: 'Laticínios',
          imageUrl: 'https://images.example.com/leite.jpg',
        },
      ],
    });

    // Em caso de falha da API externa, retorna 200 com lista vazia e aviso amigável
    vi.stubGlobal(
      'fetch',
      vi.fn().mockRejectedValue(new Error('Upstream timeout')),
    );
    const fallbackRes = await app.inject({
      method: 'GET',
      url: '/api/catalog/search?q=leite',
      headers: user.headers,
    });
    expect(fallbackRes.statusCode).toBe(200);
    expect(fallbackRes.json().results).toEqual([]);
    expect(fallbackRes.json().warning).toBeTruthy();
  });

  it('GET /api/recipes/suggestions prioritizes up to 3 urgent active items, caches in MongoDB, and reuses cache', async () => {
    const user = await createAuthenticatedUser('recipes@example.com');
    const today = getTodayCivilDate();

    // Sem itens na despensa retorna listas vazias sem chamar API externa
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const emptyRes = await app.inject({
      method: 'GET',
      url: '/api/recipes/suggestions',
      headers: user.headers,
    });
    expect(emptyRes.statusCode).toBe(200);
    expect(emptyRes.json()).toEqual({ basedOn: [], recipes: [] });
    expect(fetchMock).not.toHaveBeenCalled();

    // Cadastra 1 item vencido (deve ser ignorado) e 4 itens ativos (apenas os 3 mais urgentes entram)
    await Promise.all([
      app.inject({
        method: 'POST',
        url: '/api/pantry',
        headers: user.headers,
        payload: {
          name: 'Leite Vencido',
          category: 'Laticínios',
          quantity: 1,
          unit: 'L',
          expirationDate: addCivilDays(today, -2),
        },
      }),
      app.inject({
        method: 'POST',
        url: '/api/pantry',
        headers: user.headers,
        payload: {
          name: 'Tomate Cereja',
          category: 'Hortifruti',
          quantity: 300,
          unit: 'g',
          expirationDate: addCivilDays(today, 1),
        },
      }),
      app.inject({
        method: 'POST',
        url: '/api/pantry',
        headers: user.headers,
        payload: {
          name: 'Peito de Frango',
          category: 'Carnes',
          quantity: 500,
          unit: 'g',
          expirationDate: addCivilDays(today, 2),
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
          expirationDate: addCivilDays(today, 4),
        },
      }),
      app.inject({
        method: 'POST',
        url: '/api/pantry',
        headers: user.headers,
        payload: {
          name: 'Arroz Integral',
          category: 'Grãos',
          quantity: 1,
          unit: 'kg',
          expirationDate: addCivilDays(today, 30),
        },
      }),
    ]);

    const mealResponses: Record<string, unknown> = {
      tomato: {
        meals: [
          {
            idMeal: '1001',
            strMeal: 'Tomato Soup',
            strMealThumb: 'https://img.example.com/1001.jpg',
          },
          {
            idMeal: '2002',
            strMeal: 'Chicken & Tomato Skillet',
            strMealThumb: 'https://img.example.com/2002.jpg',
          },
        ],
      },
      chicken: {
        meals: [
          // Receita repetida (2002) deve ser deduplicada
          {
            idMeal: '2002',
            strMeal: 'Chicken & Tomato Skillet',
            strMealThumb: 'https://img.example.com/2002.jpg',
          },
          {
            idMeal: '52772',
            strMeal: 'Teriyaki Chicken Casserole',
            strMealThumb: 'https://img.example.com/52772.jpg',
          },
        ],
      },
      cheese: {
        meals: [
          {
            idMeal: '3003',
            strMeal: 'Cheese Omelette',
            strMealThumb: 'https://img.example.com/3003.jpg',
          },
        ],
      },
    };

    fetchMock.mockImplementation(async (input: string | URL) => {
      const url = new URL(String(input));
      const ingredient = url.searchParams.get('i') ?? '';
      return new Response(
        JSON.stringify(mealResponses[ingredient] ?? { meals: null }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    });

    // Primeira chamada consulta a TheMealDB e popula recipeCache
    const firstRes = await app.inject({
      method: 'GET',
      url: '/api/recipes/suggestions',
      headers: user.headers,
    });
    expect(firstRes.statusCode).toBe(200);
    expect(firstRes.json()).toEqual({
      basedOn: ['tomato', 'chicken', 'cheese'],
      recipes: [
        {
          externalId: '1001',
          title: 'Tomato Soup',
          thumbnail: 'https://img.example.com/1001.jpg',
          matchedIngredient: 'tomato',
        },
        {
          externalId: '2002',
          title: 'Chicken & Tomato Skillet',
          thumbnail: 'https://img.example.com/2002.jpg',
          matchedIngredient: 'tomato',
        },
        {
          externalId: '52772',
          title: 'Teriyaki Chicken Casserole',
          thumbnail: 'https://img.example.com/52772.jpg',
          matchedIngredient: 'chicken',
        },
        {
          externalId: '3003',
          title: 'Cheese Omelette',
          thumbnail: 'https://img.example.com/3003.jpg',
          matchedIngredient: 'cheese',
        },
      ],
    });
    expect(fetchMock).toHaveBeenCalledTimes(3);

    // Segunda chamada usa 100% o cache do MongoDB sem novas chamadas HTTP
    fetchMock.mockClear();
    const secondRes = await app.inject({
      method: 'GET',
      url: '/api/recipes/suggestions',
      headers: user.headers,
    });
    expect(secondRes.statusCode).toBe(200);
    expect(secondRes.json().recipes).toHaveLength(4);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('GET /api/recipes/:externalId returns full details, 404 when missing, and 503 on upstream failure', async () => {
    const user = await createAuthenticatedUser('details@example.com');

    // ID não numérico retorna 400
    const badId = await app.inject({
      method: 'GET',
      url: '/api/recipes/abc',
      headers: user.headers,
    });
    expect(badId.statusCode).toBe(400);

    // Sucesso ao buscar detalhes da receita
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            meals: [
              {
                idMeal: '52772',
                strMeal: 'Teriyaki Chicken Casserole',
                strCategory: 'Chicken',
                strArea: 'Japanese',
                strInstructions: 'Cozinhe o frango com molho teriyaki.',
                strMealThumb: 'https://img.example.com/52772.jpg',
                strYoutube: 'https://youtube.com/watch?v=123',
                strSource: 'https://source.example.com/recipe',
                strIngredient1: 'soy sauce',
                strMeasure1: '3/4 cup',
                strIngredient2: 'chicken',
                strMeasure2: '500g',
                strIngredient3: '',
                strMeasure3: '',
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      ),
    );

    const detailRes = await app.inject({
      method: 'GET',
      url: '/api/recipes/52772',
      headers: user.headers,
    });
    expect(detailRes.statusCode).toBe(200);
    expect(detailRes.json().recipe).toEqual({
      externalId: '52772',
      title: 'Teriyaki Chicken Casserole',
      category: 'Chicken',
      area: 'Japanese',
      instructions: 'Cozinhe o frango com molho teriyaki.',
      thumbnail: 'https://img.example.com/52772.jpg',
      youtubeUrl: 'https://youtube.com/watch?v=123',
      sourceUrl: 'https://source.example.com/recipe',
      ingredients: [
        { name: 'soy sauce', measure: '3/4 cup' },
        { name: 'chicken', measure: '500g' },
      ],
    });

    // Receita inexistente retorna 404
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ meals: null }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      ),
    );
    const notFoundRes = await app.inject({
      method: 'GET',
      url: '/api/recipes/999999',
      headers: user.headers,
    });
    expect(notFoundRes.statusCode).toBe(404);

    // Falha de rede retorna 503
    vi.stubGlobal(
      'fetch',
      vi.fn().mockRejectedValue(new Error('Connection refused')),
    );
    const unavailableRes = await app.inject({
      method: 'GET',
      url: '/api/recipes/52772',
      headers: user.headers,
    });
    expect(unavailableRes.statusCode).toBe(503);
    expect(unavailableRes.json().error.code).toBe('SERVICE_UNAVAILABLE');

    // Resposta 200 com corpo inválido (não JSON) também retorna 503
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response('<html><body>Temporary error</body></html>', {
          status: 200,
          headers: { 'Content-Type': 'text/html' },
        }),
      ),
    );
    const malformedJsonRes = await app.inject({
      method: 'GET',
      url: '/api/recipes/52772',
      headers: user.headers,
    });
    expect(malformedJsonRes.statusCode).toBe(503);
    expect(malformedJsonRes.json().error.code).toBe('SERVICE_UNAVAILABLE');
  });
});
