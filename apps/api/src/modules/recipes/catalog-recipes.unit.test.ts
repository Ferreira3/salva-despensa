import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppError } from '../../lib/errors.js';
import {
  catalogService,
  normalizeCatalogCategory,
} from '../catalog/catalog.service.js';
import {
  mapPantryNameToIngredientKey,
  normalizeIngredientText,
} from './ingredient-mapper.js';
import { recipesService } from './recipes.service.js';

describe('PT-BR to EN Ingredient Mapper & Catalog Helpers', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('normalizes accents, punctuation, and whitespace', () => {
    expect(normalizeIngredientText('  Peito de Frango — Orgânico! ')).toBe(
      'peito de frango organico',
    );
  });

  it('maps Portuguese phrases and single words to TheMealDB ingredient keys', () => {
    expect(mapPantryNameToIngredientKey('Peito de Frango Orgânico')).toBe(
      'chicken',
    );
    expect(mapPantryNameToIngredientKey('Tomate Cereja Fresco')).toBe('tomato');
    expect(mapPantryNameToIngredientKey('Batata Doce Roxa')).toBe(
      'sweet potato',
    );
    expect(mapPantryNameToIngredientKey('Iogurte Natural Integral')).toBe(
      'yogurt',
    );
    expect(mapPantryNameToIngredientKey('Maçã Gala')).toBe('apple');
    expect(mapPantryNameToIngredientKey('Brócolis Ninja')).toBe('broccoli');
    expect(mapPantryNameToIngredientKey('Feijão Preto')).toBe('black beans');
  });

  it('falls back cleanly to English ingredient names and returns null for empty input', () => {
    expect(mapPantryNameToIngredientKey('Salmon Fillet')).toBe('salmon');
    expect(mapPantryNameToIngredientKey('Chicken')).toBe('chicken');
    expect(mapPantryNameToIngredientKey('123 !!!')).toBeNull();
  });

  it('normalizes Open Food Facts categories into Portuguese pantry categories', () => {
    expect(normalizeCatalogCategory(['en:dairies', 'en:milks'])).toBe(
      'Laticínios',
    );
    expect(normalizeCatalogCategory(['en:meats', 'en:poultries'])).toBe(
      'Carnes',
    );
    expect(normalizeCatalogCategory(['en:fresh-vegetables'])).toBe(
      'Hortifruti',
    );
    expect(normalizeCatalogCategory(['en:rices'])).toBe('Grãos');
    expect(normalizeCatalogCategory(['en:fruit-juices'])).toBe('Bebidas');
    expect(normalizeCatalogCategory(['en:breads'])).toBe('Padaria');
    expect(normalizeCatalogCategory(['en:miscellaneous'])).toBe('Outros');
  });

  it('falls back gracefully when Open Food Facts times out or returns error', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockRejectedValue(new Error('Network timeout')),
    );

    const networkErrorResult = await catalogService.search('leite');
    expect(networkErrorResult.results).toEqual([]);
    expect(networkErrorResult.warning).toBeTruthy();

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(null, { status: 503 })),
    );

    const httpErrorResult = await catalogService.search('leite');
    expect(httpErrorResult.results).toEqual([]);
    expect(httpErrorResult.warning).toBeTruthy();
  });

  it('throws 503 AppError when TheMealDB returns malformed JSON on recipe details', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response('<html>Service temporarily degraded</html>', {
          status: 200,
          headers: { 'Content-Type': 'text/html' },
        }),
      ),
    );

    await expect(recipesService.getByExternalId('52772')).rejects.toMatchObject(
      new AppError(
        503,
        'SERVICE_UNAVAILABLE',
        'Não foi possível consultar os detalhes da receita na TheMealDB no momento.',
      ),
    );
  });
});
