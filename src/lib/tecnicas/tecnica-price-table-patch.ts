/**
 * Mapeia o payload EN editado no admin de técnicas para as colunas reais de
 * `tabela_preco_gravacao_oficial` (PT), que é a tabela lida pela listagem e
 * consumida pela precificação.
 *
 * Motivo (catálogo anexo A, item L37): `useTecnicaMutations` gravava em
 * `personalization_techniques` enquanto `useTecnicasList` lê
 * `tabela_preco_gravacao_oficial` (bridge `tecnica_gravacao`). O admin
 * "salvava" a edição numa tabela que nenhuma tela do catálogo lê — e sem a
 * coluna de prazo, que só existe na tabela de preço.
 *
 * Só chaves reconhecidas são traduzidas: nada de campo inventado indo para o
 * PostgREST (que devolveria 400 e derrubaria o save inteiro).
 */
const TECNICA_PATCH_COLUMNS: Record<string, string> = {
  code: 'codigo',
  name: 'nome',
  description: 'descricao',
  group: 'grupo_tecnica',
  group_name: 'nome_grupo',
  setup_price: 'custo_setup',
  handling_price: 'custo_manuseio',
  max_colors: 'max_cores',
  charges_per_color: 'cobra_por_cor',
  price_by_area: 'cobra_por_area',
  price_by_points: 'cobra_por_pontos',
  max_area_cm2: 'area_maxima_cm2',
  display_order: 'ordem_exibicao',
  is_active: 'ativo',
  active: 'ativo',
  minimum_revenue: 'faturamento_minimo',
  valid_from: 'validade_inicio',
  valid_to: 'validade_fim',
  production_days: 'tempo_producao_dias',
};

/** Colunas de texto que precisam ir em maiúsculas quando preenchidas. */
const UPPERCASE_COLUMNS = new Set(['codigo']);

export type TecnicaPatchInput = Record<string, unknown>;

export interface TecnicaPatch {
  /** Payload PT pronto para UPDATE em tabela_preco_gravacao_oficial. */
  data: Record<string, unknown>;
  /** Chaves recebidas que não existem na tabela (descartadas). */
  dropped: string[];
  /**
   * Campos que o formulário oferece mas a tabela de preço não tem coluna
   * equivalente (prazo estimado). Precisa ser tratado pelo chamador — gravar
   * aqui silenciosamente daria a falsa impressão de que o dado foi salvo.
   */
  unsupported: string[];
}

/** Campos sem coluna equivalente em tabela_preco_gravacao_oficial. */
const UNSUPPORTED_FIELDS = new Set(['estimated_days', 'min_quantity', 'id']);

export function toTecnicaPriceTablePatch(input: TecnicaPatchInput): TecnicaPatch {
  const data: Record<string, unknown> = {};
  const dropped: string[] = [];
  const unsupported: string[] = [];

  for (const [key, rawValue] of Object.entries(input)) {
    if (key === 'id') continue;
    if (UNSUPPORTED_FIELDS.has(key)) {
      unsupported.push(key);
      continue;
    }
    const column = TECNICA_PATCH_COLUMNS[key];
    if (!column) {
      dropped.push(key);
      continue;
    }
    let value = rawValue;
    if (
      typeof value === 'string' &&
      UPPERCASE_COLUMNS.has(column) &&
      value.trim()
    ) {
      value = value.trim().toUpperCase();
    }
    data[column] = value;
  }

  return { data, dropped, unsupported };
}

/** Mensagem exibida ao admin quando ele edita um campo sem coluna no banco. */
export const TECNICA_FIELD_NOT_PERSISTED_MESSAGE =
  'Prazo de produção e quantidade mínima são definidos na tabela de preço ' +
  '(Precificação de gravação), não no cadastro da técnica. A alteração não foi salva.';