/**
 * Funil de produtos Bronze -> Prata -> Ouro por fornecedor.
 *
 * Fonte: RPC dev-gated `fn_dev_funil_produtos` (migration 20261211070000). Módulo puro (sem React/Supabase)
 * para ser testável direto. O valor `numeric`/`bigint` do Postgres pode chegar como número ou string.
 */

export interface FunilEtapa {
  chave: string;
  rotulo: string;
  total: number;
  /** Estágio contra o qual a perda é medida (o anterior; imagem e preço medem contra "ativo"). */
  referencia: number;
  perda: number;
}

export interface FunilTrava {
  chave: string;
  rotulo: string;
  perda: number;
}

export interface FunilFornecedor {
  supplierId: string;
  codigo: string;
  nome: string;
  linhasBronze: number;
  linhasBronzeSemProduto: number;
  padPendente: number;
  padRejeitado: number;
  etapas: FunilEtapa[];
  trava: FunilTrava | null;
}

export interface FunilProdutos {
  geradoEm: string | null;
  fornecedores: FunilFornecedor[];
}

/** Telas de lista que já existem para um estágio (só imagem tem lista dedicada hoje). */
export const FUNIL_LISTA_POR_ETAPA: Readonly<Record<string, string>> = {
  com_imagem: '/admin/produtos-sem-foto',
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function toNumber(value: unknown): number {
  const parsed = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  return typeof parsed === 'number' && Number.isFinite(parsed) ? parsed : 0;
}

function toText(value: unknown, fallback: string): string {
  return typeof value === 'string' && value !== '' ? value : fallback;
}

function parseEtapa(item: unknown): FunilEtapa | null {
  if (!isRecord(item) || typeof item.chave !== 'string') return null;
  return {
    chave: item.chave,
    rotulo: toText(item.rotulo, item.chave),
    total: toNumber(item.total),
    referencia: toNumber(item.referencia),
    perda: toNumber(item.perda),
  };
}

function parseTrava(item: unknown): FunilTrava | null {
  if (!isRecord(item) || typeof item.chave !== 'string') return null;
  return {
    chave: item.chave,
    rotulo: toText(item.rotulo, item.chave),
    perda: toNumber(item.perda),
  };
}

function parseFornecedor(item: unknown): FunilFornecedor | null {
  if (!isRecord(item) || typeof item.codigo !== 'string') return null;
  const etapas = Array.isArray(item.etapas)
    ? item.etapas.map(parseEtapa).filter((etapa): etapa is FunilEtapa => etapa !== null)
    : [];
  return {
    supplierId: toText(item.supplier_id, item.codigo),
    codigo: item.codigo,
    nome: toText(item.nome, item.codigo),
    linhasBronze: toNumber(item.linhas_bronze),
    linhasBronzeSemProduto: toNumber(item.linhas_bronze_sem_produto),
    padPendente: toNumber(item.pad_pendente),
    padRejeitado: toNumber(item.pad_rejeitado),
    etapas,
    trava: parseTrava(item.trava),
  };
}

export function parseFunilProdutos(raw: unknown): FunilProdutos {
  const payload = isRecord(raw) ? raw : {};
  const lista = Array.isArray(payload.fornecedores) ? payload.fornecedores : [];
  return {
    geradoEm: typeof payload.gerado_em === 'string' ? payload.gerado_em : null,
    fornecedores: lista.map(parseFornecedor).filter((f): f is FunilFornecedor => f !== null),
  };
}

/** Largura da barra em % do Bronze do fornecedor (0 quando o Bronze está vazio). */
export function larguraEtapa(total: number, bronze: number): number {
  return bronze > 0 ? Math.min(100, Math.max(0, (total / bronze) * 100)) : 0;
}
