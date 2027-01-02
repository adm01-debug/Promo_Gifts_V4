/**
 * E575 - Sublimação só pode ser vendida em peça branca.
 *
 * Regra única para orçamento e Kit Maker: identifica a técnica de sublimação
 * por grupo/código/nome estruturados (nunca por texto livre do usuário) e
 * compara o nome da cor normalizado exigindo exatamente "BRANCO".
 */

export const MENSAGEM_SUBLIMACAO_EM_PECA_COLORIDA =
  'Sublimação só pode ser vendida em peça branca. Escolha a variante branca ou outra gravação.';

export const TOAST_ID_SUBLIMACAO_EM_PECA_COLORIDA = 'sublimacao-peca-branca';

export interface TecnicaSublimacaoRef {
  techniqueId?: string | null;
  techniqueName?: string | null;
  techniqueCode?: string | null;
  grupoTecnica?: string | null;
  grupo_tecnica?: string | null;
  tecnica_nome?: string | null;
  codigo_tabela?: string | null;
}

export interface ValidacaoSublimacao {
  permitido: boolean;
  motivo?: string;
}

/** Normaliza texto de classificação: sem acento, maiúsculo, espaços colapsados. */
export function normalizarTextoClassificacao(valor: unknown): string {
  if (typeof valor !== 'string') return '';
  return valor
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase();
}

/**
 * Nome da cor normalizado: sem acento, maiúsculo, espaços internos colapsados.
 * Ainda assim "BRANCO GELO" continua diferente de "BRANCO".
 */
export function normalizarNomeCor(valor: unknown): string {
  if (typeof valor !== 'string') return '';
  return valor
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase();
}

export function isTecnicaSublimacao(tecnica: TecnicaSublimacaoRef | null | undefined): boolean {
  if (!tecnica) return false;
  const grupo = normalizarTextoClassificacao(tecnica.grupoTecnica ?? tecnica.grupo_tecnica);
  if (grupo === 'SUBLIMACAO') return true;
  const codigo = normalizarTextoClassificacao(tecnica.techniqueCode ?? tecnica.codigo_tabela);
  if (codigo.startsWith('SUBL')) return true;
  const nome = normalizarTextoClassificacao(tecnica.techniqueName ?? tecnica.tecnica_nome);
  return nome.includes('SUBLIM');
}

/** Só a cor cadastrada como "Branco" (normalizada) é aceita. */
export function isPecaBranca(colorName: string | null | undefined): boolean {
  return normalizarNomeCor(colorName).replace(/\s+/g, '') === 'BRANCO';
}

export function validarSublimacaoEmPecaBranca(
  tecnica: TecnicaSublimacaoRef | null | undefined,
  colorName: string | null | undefined,
): ValidacaoSublimacao {
  if (!isTecnicaSublimacao(tecnica)) return { permitido: true };
  if (isPecaBranca(colorName)) return { permitido: true };
  return { permitido: false, motivo: MENSAGEM_SUBLIMACAO_EM_PECA_COLORIDA };
}

export interface ItemComPersonalizacaoSublimacao {
  product_name?: string | null;
  product_sku?: string | null;
  product_id?: string | null;
  color_name?: string | null;
  personalizations?: Array<{
    technique_id?: string | null;
    technique_name?: string | null;
  }> | null;
}

/** Itens (não caixas) com sublimação ativa em variante que não é branca. */
export function findSublimacaoEmPecaColorida<T extends ItemComPersonalizacaoSublimacao>(
  items: readonly T[],
): T[] {
  return items.filter(
    (item) =>
      !isPecaBranca(item.color_name) &&
      (item.personalizations ?? []).some((p) =>
        !validarSublimacaoEmPecaBranca(
          { techniqueId: p.technique_id, techniqueName: p.technique_name, techniqueCode: p.technique_name },
          item.color_name,
        ).permitido,
      ),
  );
}

export function mensagemSublimacaoComNomes(nomes: readonly (string | null | undefined)[]): string {
  const lista = nomes.filter(Boolean).join(', ');
  return lista
    ? `${MENSAGEM_SUBLIMACAO_EM_PECA_COLORIDA} Produto(s): ${lista}.`
    : MENSAGEM_SUBLIMACAO_EM_PECA_COLORIDA;
}
