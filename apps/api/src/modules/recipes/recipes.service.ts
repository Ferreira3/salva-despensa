import { Types } from 'mongoose';
import { getTodayCivilDate, parseCivilDate } from '../../lib/dates.js';
import { AppError } from '../../lib/errors.js';
import { PantryItemModel } from '../pantry/pantry.model.js';
import { mapPantryNameToIngredientKey } from './ingredient-mapper.js';
import {
  RecipeCacheModel,
  type CachedRecipeItem,
} from './recipe-cache.model.js';

export interface RecipeSuggestionDTO {
  externalId: string;
  title: string;
  thumbnail: string;
  matchedIngredient: string;
}

export interface RecipeSuggestionsResponseDTO {
  basedOn: string[];
  recipes: RecipeSuggestionDTO[];
  warning?: string;
}

export interface RecipeIngredientDTO {
  name: string;
  measure: string;
}

export interface RecipeDetailDTO {
  externalId: string;
  title: string;
  category: string | null;
  area: string | null;
  instructions: string;
  thumbnail: string;
  youtubeUrl: string | null;
  sourceUrl: string | null;
  ingredients: RecipeIngredientDTO[];
}

interface MealDbFilterItem {
  idMeal?: string;
  strMeal?: string;
  strMealThumb?: string;
}

interface MealDbFilterResponse {
  meals?: MealDbFilterItem[] | null;
}

type MealDbLookupItem = Record<string, string | null | undefined>;

interface MealDbLookupResponse {
  meals?: MealDbLookupItem[] | null;
}

const THEMEALDB_BASE_URL = 'https://www.themealdb.com/api/json/v1/1';
const REQUEST_TIMEOUT_MS = 5000;
const MAX_URGENT_INGREDIENTS = 3;
const MAX_RECIPES_PER_INGREDIENT = 10;
const MAX_TOTAL_SUGGESTIONS = 18;

async function fetchRecipesByIngredient(ingredientKey: string): Promise<{
  recipes: CachedRecipeItem[];
  failed: boolean;
}> {
  const cached = await RecipeCacheModel.findOne({ ingredientKey }).lean();
  if (cached) {
    return {
      recipes: cached.recipes,
      failed: false,
    };
  }

  const url = `${THEMEALDB_BASE_URL}/filter.php?i=${encodeURIComponent(ingredientKey)}`;

  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    if (!response.ok) {
      return { recipes: [], failed: true };
    }

    const data = (await response.json()) as MealDbFilterResponse;
    const rawMeals = Array.isArray(data.meals) ? data.meals : [];

    const normalized: CachedRecipeItem[] = rawMeals
      .slice(0, MAX_RECIPES_PER_INGREDIENT)
      .filter(
        (meal): meal is Required<Pick<MealDbFilterItem, 'idMeal' | 'strMeal' | 'strMealThumb'>> =>
          Boolean(meal.idMeal && meal.strMeal && meal.strMealThumb),
      )
      .map((meal) => ({
        externalId: meal.idMeal.trim(),
        title: meal.strMeal.trim(),
        thumbnail: meal.strMealThumb.trim(),
        sourceUrl: null,
      }));

    // Atualiza ou insere no cache somente quando a consulta remota teve sucesso
    await RecipeCacheModel.findOneAndUpdate(
      { ingredientKey },
      {
        $set: {
          ingredientKey,
          recipes: normalized,
          cachedAt: new Date(),
        },
      },
      { upsert: true },
    );

    return {
      recipes: normalized,
      failed: false,
    };
  } catch {
    return { recipes: [], failed: true };
  }
}

/**
 * Extrai a lista normalizada de ingredientes e medidas dos campos strIngredient1..20 da TheMealDB.
 */
function extractMealIngredients(meal: MealDbLookupItem): RecipeIngredientDTO[] {
  const ingredients: RecipeIngredientDTO[] = [];

  for (let i = 1; i <= 20; i++) {
    const rawName = meal[`strIngredient${i}`]?.trim();
    if (!rawName) {
      continue;
    }

    const rawMeasure = meal[`strMeasure${i}`]?.trim() ?? '';
    ingredients.push({
      name: rawName,
      measure: rawMeasure,
    });
  }

  return ingredients;
}

export const recipesService = {
  async getSuggestions(
    userId: string,
    now: Date = new Date(),
  ): Promise<RecipeSuggestionsResponseDTO> {
    const todayUtc = parseCivilDate(getTodayCivilDate(now));

    // Prioriza itens ativos e ainda não vencidos, ordenados pelos mais próximos do vencimento
    const activeItems = await PantryItemModel.find({
      userId: new Types.ObjectId(userId),
      status: 'active',
      expirationDate: { $gte: todayUtc },
    })
      .sort({ expirationDate: 1, createdAt: 1 })
      .limit(25)
      .lean();

    const basedOn: string[] = [];
    const seenIngredients = new Set<string>();

    for (const item of activeItems) {
      const ingredientKey = mapPantryNameToIngredientKey(item.name);
      if (!ingredientKey || seenIngredients.has(ingredientKey)) {
        continue;
      }

      seenIngredients.add(ingredientKey);
      basedOn.push(ingredientKey);

      if (basedOn.length >= MAX_URGENT_INGREDIENTS) {
        break;
      }
    }

    if (basedOn.length === 0) {
      return {
        basedOn: [],
        recipes: [],
      };
    }

    const lookups = await Promise.all(
      basedOn.map(async (ingredientKey) => ({
        ingredientKey,
        ...(await fetchRecipesByIngredient(ingredientKey)),
      })),
    );

    const recipes: RecipeSuggestionDTO[] = [];
    const seenRecipeIds = new Set<string>();
    let anyUpstreamFailure = false;

    for (const lookup of lookups) {
      if (lookup.failed) {
        anyUpstreamFailure = true;
        continue;
      }

      for (const recipe of lookup.recipes) {
        if (seenRecipeIds.has(recipe.externalId)) {
          continue;
        }

        seenRecipeIds.add(recipe.externalId);
        recipes.push({
          externalId: recipe.externalId,
          title: recipe.title,
          thumbnail: recipe.thumbnail,
          matchedIngredient: lookup.ingredientKey,
        });

        if (recipes.length >= MAX_TOTAL_SUGGESTIONS) {
          break;
        }
      }

      if (recipes.length >= MAX_TOTAL_SUGGESTIONS) {
        break;
      }
    }

    return {
      basedOn,
      recipes,
      ...(anyUpstreamFailure
        ? {
            warning:
              'Algumas sugestões não puderam ser carregadas porque a TheMealDB oscilou no momento.',
          }
        : {}),
    };
  },

  async getByExternalId(externalId: string): Promise<{ recipe: RecipeDetailDTO }> {
    const url = `${THEMEALDB_BASE_URL}/lookup.php?i=${encodeURIComponent(externalId)}`;

    let data: MealDbLookupResponse;
    try {
      const response = await fetch(url, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });

      if (!response.ok) {
        throw AppError.serviceUnavailable(
          'A API externa de receitas retornou um erro temporário.',
        );
      }

      data = (await response.json()) as MealDbLookupResponse;
    } catch (error) {
      if (error instanceof AppError) {
        throw error;
      }
      throw AppError.serviceUnavailable(
        'Não foi possível consultar os detalhes da receita na TheMealDB no momento.',
      );
    }

    const meal = data.meals?.[0];

    if (!meal || !meal.idMeal || !meal.strMeal) {
      throw AppError.notFound('Receita não encontrada.');
    }

    return {
      recipe: {
        externalId: meal.idMeal.trim(),
        title: meal.strMeal.trim(),
        category: meal.strCategory?.trim() || null,
        area: meal.strArea?.trim() || null,
        instructions: meal.strInstructions?.trim() || '',
        thumbnail: meal.strMealThumb?.trim() || '',
        youtubeUrl: meal.strYoutube?.trim() || null,
        sourceUrl: meal.strSource?.trim() || null,
        ingredients: extractMealIngredients(meal),
      },
    };
  },
};
