export interface CatalogProductDTO {
  externalCode: string;
  name: string;
  brand: string | null;
  category: string;
  imageUrl: string | null;
}

export interface CatalogSearchResultDTO {
  results: CatalogProductDTO[];
  warning?: string;
}

interface OpenFoodFactsProduct {
  code?: string;
  product_name?: string;
  product_name_pt?: string;
  brands?: string;
  categories?: string;
  categories_tags?: string[];
  image_front_small_url?: string;
  image_url?: string;
}

interface OpenFoodFactsResponse {
  products?: OpenFoodFactsProduct[];
}

const OPEN_FOOD_FACTS_SEARCH_URL =
  'https://world.openfoodfacts.org/cgi/search.pl';
const REQUEST_TIMEOUT_MS = 5000;
const USER_AGENT = 'SalvaDespensa/1.0 (https://github.com/salva-despensa)';

/**
 * Converte tags ou texto de categorias da Open Food Facts para categorias padronizadas do app.
 */
export function normalizeCatalogCategory(
  categoriesTags?: string[],
  categoriesText?: string,
): string {
  const combined = [
    ...(categoriesTags ?? []),
    categoriesText ?? '',
  ]
    .join(' ')
    .toLowerCase();

  if (
    /dairy|dairies|milk|leite|yogurt|iogurte|cheese|queijo|butter|manteiga|laticin|laticín/.test(
      combined,
    )
  ) {
    return 'Laticínios';
  }

  if (
    /meat|beef|pork|chicken|poultry|fish|seafood|carne|frango|peixe|aves|pescado|presunto|bacon/.test(
      combined,
    )
  ) {
    return 'Carnes';
  }

  if (
    /beverage|drink|juice|soda|water|coffee|tea|bebida|suco|refrigerante|café|cafe|chá|cha/.test(
      combined,
    )
  ) {
    return 'Bebidas';
  }

  if (
    /fruit|vegetable|produce|legume|verdura|hortifruti|fruta|salada|tomate|batata|banana|maçã|maca/.test(
      combined,
    )
  ) {
    return 'Hortifruti';
  }

  if (
    /grain|cereal|rice|pasta|bean|lentil|flour|oat|arroz|feijao|feijão|macarr|grão|grao|farinha|aveia/.test(
      combined,
    )
  ) {
    return 'Grãos';
  }

  if (
    /bread|bakery|biscuit|cookie|cake|padaria|pão|pao|biscoito|bolacha|bolo/.test(
      combined,
    )
  ) {
    return 'Padaria';
  }

  return 'Outros';
}

export const catalogService = {
  async search(query: string): Promise<CatalogSearchResultDTO> {
    const url = new URL(OPEN_FOOD_FACTS_SEARCH_URL);
    url.searchParams.set('search_terms', query);
    url.searchParams.set('search_simple', '1');
    url.searchParams.set('action', 'process');
    url.searchParams.set('json', '1');
    url.searchParams.set('page_size', '12');
    url.searchParams.set(
      'fields',
      'code,product_name,product_name_pt,brands,categories,categories_tags,image_front_small_url,image_url',
    );

    try {
      const response = await fetch(url.toString(), {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          'User-Agent': USER_AGENT,
        },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });

      if (!response.ok) {
        return {
          results: [],
          warning:
            'Catálogo externo indisponível no momento. Você pode cadastrar o produto manualmente.',
        };
      }

      const data = (await response.json()) as OpenFoodFactsResponse;
      const products = Array.isArray(data.products) ? data.products : [];

      const results: CatalogProductDTO[] = [];
      const seenCodes = new Set<string>();

      for (const product of products) {
        const externalCode = product.code?.trim();
        const name = (product.product_name_pt || product.product_name || '').trim();

        if (!externalCode || !name || seenCodes.has(externalCode)) {
          continue;
        }

        seenCodes.add(externalCode);

        // Seleciona a primeira marca quando a Open Food Facts retorna lista separada por vírgula
        const rawBrand = product.brands?.split(',')[0]?.trim() || null;
        const imageUrl =
          product.image_front_small_url?.trim() ||
          product.image_url?.trim() ||
          null;

        results.push({
          externalCode,
          name,
          brand: rawBrand,
          category: normalizeCatalogCategory(
            product.categories_tags,
            product.categories,
          ),
          imageUrl,
        });
      }

      return { results };
    } catch {
      // Falha ou timeout na API externa não deve derrubar o fluxo principal do usuário
      return {
        results: [],
        warning:
          'Tempo limite excedido ao consultar a Open Food Facts. Você pode cadastrar o produto manualmente.',
      };
    }
  },
};
