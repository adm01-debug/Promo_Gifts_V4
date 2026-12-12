/**
 * Mapeia o produto do Simulador para o vocabulário de `fn_recomendar_tecnica`.
 *
 * A função só entende estas categorias: caneta, sacochila, camiseta, mochila,
 * sacola, cilindrico, plano; e estes materiais: metal, plastico, sublimatica,
 * poliester, microfibra, dryfit. Qualquer outro valor vira `undefined`
 * (argumento omitido = NULL no banco = "sem filtro"), nunca chute.
 */

export type ComplexidadeArte = 'complexa' | 'simples';

const norm = (s: string | null | undefined): string =>
  (s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

const CATEGORIAS: ReadonlyArray<[string, RegExp]> = [
  ['sacochila', /\bsacochila/],
  ['caneta', /\b(caneta|esferografica|lapiseira)/],
  ['camiseta', /\b(camiseta|camisa)/],
  ['mochila', /\bmochila/],
  ['sacola', /\b(sacola|ecobag)/],
  ['cilindrico', /\b(caneca|garrafa|copo|squeeze)/],
];

const MATERIAIS: ReadonlyArray<[string, RegExp]> = [
  ['sublimatica', /\bsublim/],
  ['dryfit', /\bdry ?fit/],
  ['microfibra', /\bmicrofibra/],
  ['poliester', /\bpoliester/],
  ['metal', /\b(metal|metalic[oa]s?|aluminio|inox|aco)\b/],
  ['plastico', /\bplastic/],
];

const firstMatch = (table: ReadonlyArray<[string, RegExp]>, text: string): string | undefined =>
  table.find(([, re]) => re.test(text))?.[0];

export interface TecnicaRecomendadaParams {
  p_categoria?: string;
  p_material?: string;
  p_n_cores: number;
  p_complexidade_arte: ComplexidadeArte;
  p_qty: number;
}

export function buildTecnicaRecomendadaParams(input: {
  productName?: string | null;
  categoryName?: string | null;
  nCores: number;
  complexidade: ComplexidadeArte;
  quantity: number;
}): TecnicaRecomendadaParams {
  const text = `${norm(input.categoryName)} ${norm(input.productName)}`;
  const params: TecnicaRecomendadaParams = {
    p_n_cores: Math.max(1, Math.floor(input.nCores) || 1),
    p_complexidade_arte: input.complexidade,
    p_qty: Math.max(1, Math.floor(input.quantity) || 1),
  };
  const categoria = firstMatch(CATEGORIAS, text);
  const material = firstMatch(MATERIAIS, text);
  if (categoria) params.p_categoria = categoria;
  if (material) params.p_material = material;
  return params;
}
