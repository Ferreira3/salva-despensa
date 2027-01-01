// Expressões compostas avaliadas antes das palavras isoladas para evitar falsos positivos
const PHRASE_DICTIONARY: ReadonlyArray<readonly [string, string]> = [
  ['peito de frango', 'chicken'],
  ['coxa de frango', 'chicken'],
  ['sobrecoxa de frango', 'chicken'],
  ['file de frango', 'chicken'],
  ['carne moida', 'beef'],
  ['carne bovina', 'beef'],
  ['carne de porco', 'pork'],
  ['lombo suino', 'pork'],
  ['creme de leite', 'heavy cream'],
  ['leite condensado', 'condensed milk'],
  ['leite de coco', 'coconut milk'],
  ['molho de tomate', 'tomato'],
  ['extrato de tomate', 'tomato'],
  ['tomate cereja', 'tomato'],
  ['batata doce', 'sweet potato'],
  ['azeite de oliva', 'olive oil'],
  ['queijo parmesao', 'parmesan'],
  ['queijo mussarela', 'mozzarella'],
  ['queijo mucarela', 'mozzarella'],
  ['queijo minas', 'cheese'],
  ['queijo prato', 'cheese'],
  ['queijo cheddar', 'cheddar cheese'],
  ['pao de forma', 'bread'],
  ['pao frances', 'bread'],
  ['farinha de trigo', 'flour'],
  ['farinha de aveia', 'oats'],
  ['grao de bico', 'chickpeas'],
  ['feijao preto', 'black beans'],
  ['feijao carioca', 'beans'],
  ['oleo de soja', 'vegetable oil'],
  ['manteiga de amendoim', 'peanut butter'],
  ['pasta de amendoim', 'peanut butter'],
  ['suco de laranja', 'orange'],
  ['suco de limao', 'lemon'],
];

// Dicionário principal de termos em português para ingredientes aceitos pela TheMealDB
const WORD_DICTIONARY: Readonly<Record<string, string>> = {
  // Proteínas e carnes
  frango: 'chicken',
  galinha: 'chicken',
  peru: 'turkey',
  carne: 'beef',
  bife: 'beef',
  patinho: 'beef',
  acem: 'beef',
  alcatra: 'beef',
  picanha: 'beef',
  porco: 'pork',
  suino: 'pork',
  bisteca: 'pork',
  bacon: 'bacon',
  presunto: 'ham',
  linguica: 'sausage',
  salsicha: 'sausage',
  calabresa: 'sausage',
  peixe: 'salmon',
  salmao: 'salmon',
  tilapia: 'fish',
  bacalhau: 'cod',
  atum: 'tuna',
  sardinha: 'sardines',
  camarao: 'prawns',
  ovo: 'egg',
  ovos: 'egg',

  // Laticínios
  leite: 'milk',
  iogurte: 'yogurt',
  queijo: 'cheese',
  requeijao: 'cream cheese',
  manteiga: 'butter',
  margarina: 'butter',
  nata: 'cream',
  ricota: 'ricotta',

  // Hortifruti
  tomate: 'tomato',
  tomates: 'tomato',
  batata: 'potato',
  batatas: 'potato',
  cenoura: 'carrot',
  cenouras: 'carrot',
  cebola: 'onion',
  cebolas: 'onion',
  alho: 'garlic',
  alface: 'lettuce',
  espinafre: 'spinach',
  brocolis: 'broccoli',
  couve: 'kale',
  repolho: 'cabbage',
  abobrinha: 'zucchini',
  abobora: 'pumpkin',
  berinjela: 'eggplant',
  pimentao: 'bell pepper',
  pepino: 'cucumber',
  milho: 'corn',
  ervilha: 'peas',
  ervilhas: 'peas',
  cogumelo: 'mushrooms',
  cogumelos: 'mushrooms',
  champignon: 'mushrooms',
  beterraba: 'beetroot',
  mandioca: 'cassava',
  aipim: 'cassava',
  banana: 'banana',
  bananas: 'banana',
  maca: 'apple',
  macas: 'apple',
  laranja: 'orange',
  laranjas: 'orange',
  limao: 'lemon',
  limoes: 'lemon',
  morango: 'strawberries',
  morangos: 'strawberries',
  abacate: 'avocado',
  abacaxi: 'pineapple',
  manga: 'mango',
  uva: 'grapes',
  uvas: 'grapes',
  pera: 'pear',
  coco: 'coconut',

  // Grãos, massas e padaria
  arroz: 'rice',
  feijao: 'beans',
  lentilha: 'lentils',
  macarrao: 'pasta',
  espaguete: 'spaghetti',
  penne: 'penne rigate',
  massa: 'pasta',
  farinha: 'flour',
  aveia: 'oats',
  pao: 'bread',
  torrada: 'bread',
  biscoito: 'biscuits',

  // Temperos, doces e outros
  azeite: 'olive oil',
  mel: 'honey',
  acucar: 'sugar',
  chocolate: 'chocolate',
  cacau: 'cocoa',
  cafe: 'coffee',
  amendoim: 'peanuts',
  castanha: 'cashews',
  nozes: 'walnuts',
  gengibre: 'ginger',
  manjericao: 'basil',
  salsa: 'parsley',
  salsinha: 'parsley',
  coentro: 'coriander',
};

// Palavras genéricas ignoradas quando precisamos usar fallback direto do termo
const STOP_WORDS = new Set([
  'de',
  'da',
  'do',
  'das',
  'dos',
  'com',
  'sem',
  'em',
  'para',
  'por',
  'e',
  'a',
  'o',
  'natural',
  'integral',
  'desnatado',
  'semidesnatado',
  'fresco',
  'fresca',
  'organico',
  'organica',
  'tipo',
  'extra',
  'virgem',
  'picado',
  'picada',
  'fatiado',
  'fatiada',
  'ralado',
  'ralada',
  'congelado',
  'congelada',
  'light',
  'zero',
]);

/**
 * Remove acentos, pontuação e espaços duplicados para padronizar a busca no dicionário.
 */
export function normalizeIngredientText(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Converte o nome de um item da despensa (PT-BR ou EN) em uma chave de ingrediente para a TheMealDB.
 */
export function mapPantryNameToIngredientKey(name: string): string | null {
  const normalized = normalizeIngredientText(name);
  if (!normalized) {
    return null;
  }

  for (const [phrase, englishKey] of PHRASE_DICTIONARY) {
    if (normalized.includes(phrase)) {
      return englishKey;
    }
  }

  const tokens = normalized.split(' ').filter((token) => token.length >= 2);
  for (const token of tokens) {
    const mapped = WORD_DICTIONARY[token];
    if (mapped) {
      return mapped;
    }
  }

  // Fallback: preserva o primeiro termo útil (permite cadastro direto em inglês, ex.: "chicken")
  const meaningfulToken = tokens.find(
    (token) => token.length >= 3 && !STOP_WORDS.has(token),
  );
  return meaningfulToken ?? null;
}
