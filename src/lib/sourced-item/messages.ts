/**
 * Frases para cada `motivo` e `hint` do banco. O erro original não sai daqui: os detalhes
 * dele podem trazer a linha inteira recusada, com o custo.
 */
const REASON_MESSAGES: Record<string, string> = {
  confirmado_por_compras: 'Valor confirmado por Compras.',
  custo_fora_da_faixa:
    'O valor saiu fora do comum para itens parecidos. Confira a unidade (peça, cento, milheiro). Se estiver certa, anexe a foto do orçamento do fornecedor.',
  custo_vencido: 'O valor cotado passou da validade. Compras precisa confirmar de novo.',
  historico:
    'Confirmações anteriores vieram diferentes do informado: anexe a foto do orçamento do fornecedor.',
  poucos_parecidos:
    'Há poucos produtos parecidos para comparar: anexe a foto do orçamento do fornecedor.',
  quantidade_menor:
    'A cotação foi feita para uma quantidade bem maior. Peça a cotação para esta quantidade.',
  sem_custo: 'Falta o valor do fornecedor. Compras cota e responde.',
  valor_alto: 'Item de valor alto: anexe a foto do orçamento do fornecedor.',
};

export function reasonMessage(reason: string | null | undefined): string | null {
  if (!reason) return null;
  return REASON_MESSAGES[reason] ?? 'Compras precisa confirmar este item.';
}

const HINT_MESSAGES: Record<string, string> = {
  item_fora:
    'Os dados do item não conferem (nome ou cotação de outro item). Remova a linha e adicione o item de novo.',
  item_fora_confirmar: 'Compras ainda precisa confirmar o item antes de virar pedido.',
  item_fora_custo_invalido: 'Informe um valor maior que zero, só com números.',
  item_fora_desligado: 'O item fora do catálogo está desligado. Fale com o administrador.',
  item_fora_foto:
    'Falta a foto do orçamento do fornecedor: os itens sem foto passam do limite, ou o arquivo não foi encontrado. Remova a linha e adicione o item de novo com a foto.',
  item_fora_preco:
    'O valor de um item cotado mudou. Use "Atualizar valor" na linha dele e salve de novo.',
  item_fora_sem_custo:
    'Há item fora do catálogo sem cotação. Peça a cotação ou informe o fornecedor antes de finalizar.',
  item_fora_sem_permissao_de_custo: 'Quem informa o custo é Compras. Use "Pedir cotação".',
  item_fora_vendedor_sem_dp:
    'O acesso do vendedor ainda não está ligado ao Departamento Pessoal. Peça ao administrador.',
  segundo_fator: 'Confirme o segundo fator para continuar.',
};

export class SourcedItemError extends Error {
  readonly hint: string | null;

  constructor(message: string, hint: string | null = null) {
    super(message);
    this.name = 'SourcedItemError';
    this.hint = hint;
  }
}

const field = (error: unknown, key: 'code' | 'hint' | 'message'): string | null => {
  if (typeof error !== 'object' || error === null || !(key in error)) return null;
  const value: unknown = Reflect.get(error, key);
  return typeof value === 'string' && value ? value : null;
};

/** Erro do banco vira erro com frase própria; só `hint`, `code` e a frase do banco são lidos. */
export function toSourcedItemError(error: unknown, fallback: string): SourcedItemError {
  if (error instanceof SourcedItemError) return error;
  const hint = field(error, 'hint');
  const known = hint ? HINT_MESSAGES[hint] : undefined;
  if (known) return new SourcedItemError(known, hint);
  const code = field(error, 'code');
  // Regra de preenchimento escrita pelo próprio banco para o vendedor (nome, quantidade, fornecedor).
  const own = field(error, 'message');
  if ((code === '23514' || code === '42501') && own && /^[A-ZÀ-Ú].*\.$/.test(own)) {
    if (!/violates|constraint|relation|policy/i.test(own)) return new SourcedItemError(own, hint);
  }
  return new SourcedItemError(fallback, hint);
}

/** Recusa do servidor ao gravar o orçamento por causa de item cotado; `null` = não é daqui. */
export function sourcedSaveError(error: unknown): SourcedItemError | null {
  const hint = field(error, 'hint');
  if (!hint?.startsWith('item_fora')) return null;
  return new SourcedItemError(HINT_MESSAGES[hint] ?? HINT_MESSAGES.item_fora, hint);
}

export const isSecondFactorRefusal = (error: unknown): boolean =>
  field(error, 'hint') === 'segundo_fator';
