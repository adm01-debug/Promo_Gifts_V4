/**
 * Saúde fiscal do catálogo — leitura de `public.product_fiscal` e
 * `public.ncm_codes`.
 *
 * As duas tabelas existem, são preenchidas pelo banco e **nenhuma tela, hook ou
 * edge function as lia**: `product_fiscal` é espelho de `products` mantido por
 * trigger, e `ncm_codes` é a tabela de referência de NCM. Sem vitrine, ninguém
 * via quantos produtos estão sem código fiscal (não faturam), quantos têm
 * código que não existe na referência, nem que a referência está parada.
 *
 * Permissões já existentes (sem migration):
 * - `product_fiscal` → policy `product_fiscal_authenticated_select`
 *   (SELECT, role `authenticated`, qual `true`); `anon` sem GRANT.
 * - `ncm_codes` → policy `auth_read_ncm_codes`
 *   (SELECT, role `authenticated`, qual `true`); `anon` sem GRANT.
 *
 * A tela não escreve nada: a correção de NCM é feita no formulário de produto
 * que já existe (`/admin/cadastros/produto/:id`), e o trigger replica para
 * `product_fiscal`.
 *
 * Paginação: `product_fiscal` tem ~8,5 mil linhas e o PostgREST corta em 1.000.
 * A leitura pagina com `.range()`; sem isso os totais sairiam errados em
 * silêncio.
 */
import { useQuery } from '@tanstack/react-query';

import { supabase } from '@/integrations/supabase/client';

/** Linhas por requisição ao PostgREST. */
const PAGE = 1000;
/** Teto de páginas da varredura fiscal (~12 mil linhas). */
const MAX_PAGES = 12;
/** Teto de linhas das listas acionáveis mostradas na tela. */
const MAX_ROWS = 500;

export interface ProdutoSemCodigo {
  productId: string;
  nome: string | null;
  skuPromo: string | null;
  fornecedor: string | null;
  estoque: number;
  ativo: boolean;
  temLinhaFiscal: boolean;
}

export interface CodigoForaDaReferencia {
  productId: string;
  nome: string | null;
  skuPromo: string | null;
  codigoDigitado: string;
  temVinculo: boolean;
}

export interface FiscalHealth {
  /** Produtos sem NCM preenchido — não faturam. */
  semCodigo: ProdutoSemCodigo[];
  semCodigoTotal: number;
  semCodigoAtivos: number;
  /** Unidades em estoque travadas nos produtos sem NCM. */
  estoqueParado: number;
  /** Produtos sem nenhuma linha em `product_fiscal`. */
  semLinhaFiscal: number;
  /** Lançamentos cujo NCM não existe em `ncm_codes`. */
  foraDaReferencia: CodigoForaDaReferencia[];
  foraDaReferenciaTotal: number;
  /** Códigos distintos envolvidos nos lançamentos fora da referência. */
  codigosDistintosFora: number;
  /** NCM válido, mas a referência não tem alíquota de IPI. */
  semAliquota: number;
  /** Linhas fiscais lidas na varredura. */
  linhasFiscais: number;
  /** Total de produtos vivos. */
  produtosTotal: number;
  /** Tamanho e data da tabela de referência. */
  referenciaTotal: number;
  referenciaSemAliquota: number;
  referenciaAtualizadaEm: string | null;
  /** Campos que não existem em nenhuma linha — não há o que mostrar. */
  camposVazios: string[];
  /** A varredura bateu no teto de páginas: números parciais. */
  truncado: boolean;
}

interface LinhaFiscal {
  product_id: string | null;
  ncm_code: string | null;
  ncm_id: string | null;
  ipi_rate: number | null;
  ean: string | null;
  cest: string | null;
  cst_icms: string | null;
}

interface LinhaNcm {
  code: string | null;
  ipi_rate: number | null;
  updated_at: string | null;
}

export const FISCAL_HEALTH_KEY = ['fiscal-health'] as const;

/** Só os dígitos: o campo de NCM é texto livre e chega com ponto e espaço. */
export function normalizarNcm(valor: string | null | undefined): string {
  return (valor ?? '').replace(/\D/g, '');
}

export function preenchido(valor: string | null | undefined): boolean {
  return typeof valor === 'string' && valor.trim() !== '';
}

/**
 * Classifica as linhas fiscais contra a referência de NCM. Função pura —
 * testável sem banco e sem React.
 */
export function classificarLinhasFiscais(
  linhas: LinhaFiscal[],
  referencia: Map<string, { temAliquota: boolean }>,
) {
  const fora: Array<{ productId: string; codigoDigitado: string; temVinculo: boolean }> = [];
  const codigosFora = new Set<string>();
  let semAliquota = 0;
  let comEan = 0;
  let comCest = 0;
  let comCst = 0;

  for (const linha of linhas) {
    if (preenchido(linha.ean)) comEan += 1;
    if (preenchido(linha.cest)) comCest += 1;
    if (preenchido(linha.cst_icms)) comCst += 1;

    if (!preenchido(linha.ncm_code)) continue;
    const codigo = normalizarNcm(linha.ncm_code);
    const ref = referencia.get(codigo);
    if (!ref) {
      codigosFora.add(codigo);
      if (linha.product_id) {
        fora.push({
          productId: linha.product_id,
          codigoDigitado: linha.ncm_code ?? '',
          temVinculo: linha.ncm_id !== null,
        });
      }
      continue;
    }
    if (!ref.temAliquota) semAliquota += 1;
  }

  const camposVazios: string[] = [];
  if (comEan === 0) camposVazios.push('EAN');
  if (comCest === 0) camposVazios.push('CEST');
  if (comCst === 0) camposVazios.push('CST de ICMS');

  return { fora, codigosDistintosFora: codigosFora.size, semAliquota, camposVazios };
}

async function lerReferencia(): Promise<{
  mapa: Map<string, { temAliquota: boolean }>;
  total: number;
  semAliquota: number;
  atualizadaEm: string | null;
}> {
  const linhas: LinhaNcm[] = [];
  for (let pagina = 0; pagina < MAX_PAGES; pagina += 1) {
    const { data, error } = await supabase
      .from('ncm_codes')
      .select('code, ipi_rate, updated_at')
      .order('code', { ascending: true })
      .range(pagina * PAGE, pagina * PAGE + PAGE - 1);
    if (error) throw error;
    const lote = data ?? [];
    linhas.push(...lote);
    if (lote.length < PAGE) break;
  }
  const mapa = new Map<string, { temAliquota: boolean }>();
  let semAliquota = 0;
  let atualizadaEm: string | null = null;
  for (const linha of linhas) {
    const codigo = normalizarNcm(linha.code);
    if (codigo === '') continue;
    const temAliquota = linha.ipi_rate !== null;
    if (!temAliquota) semAliquota += 1;
    mapa.set(codigo, { temAliquota });
    if (linha.updated_at && (atualizadaEm === null || linha.updated_at > atualizadaEm)) {
      atualizadaEm = linha.updated_at;
    }
  }
  return { mapa, total: linhas.length, semAliquota, atualizadaEm };
}

async function lerLinhasFiscais(): Promise<{ linhas: LinhaFiscal[]; truncado: boolean }> {
  const linhas: LinhaFiscal[] = [];
  for (let pagina = 0; pagina < MAX_PAGES; pagina += 1) {
    const { data, error } = await supabase
      .from('product_fiscal')
      .select('product_id, ncm_code, ncm_id, ipi_rate, ean, cest, cst_icms')
      .order('product_id', { ascending: true })
      .range(pagina * PAGE, pagina * PAGE + PAGE - 1);
    if (error) throw error;
    const lote = data ?? [];
    linhas.push(...lote);
    if (lote.length < PAGE) return { linhas, truncado: false };
  }
  return { linhas, truncado: true };
}

interface LinhaProduto {
  id: string;
  name: string | null;
  sku_promo: string | null;
  supplier_id: string | null;
  stock_quantity: number | null;
  is_active: boolean | null;
  ncm_code: string | null;
}

/** Produtos vivos sem NCM — a fila que trava faturamento. */
async function lerProdutosSemNcm(): Promise<LinhaProduto[]> {
  const { data, error } = await supabase
    .from('products')
    .select('id, name, sku_promo, supplier_id, stock_quantity, is_active, ncm_code')
    .not('is_deleted', 'is', true)
    .or('ncm_code.is.null,ncm_code.eq.')
    .order('stock_quantity', { ascending: false, nullsFirst: false })
    .limit(MAX_ROWS);
  if (error) throw error;
  return data ?? [];
}

async function lerProdutosPorId(ids: string[]): Promise<Map<string, LinhaProduto>> {
  const mapa = new Map<string, LinhaProduto>();
  if (ids.length === 0) return mapa;
  const { data, error } = await supabase
    .from('products')
    .select('id, name, sku_promo, supplier_id, stock_quantity, is_active, ncm_code')
    .in('id', ids.slice(0, MAX_ROWS));
  if (error) throw error;
  for (const linha of data ?? []) mapa.set(linha.id, linha);
  return mapa;
}

/**
 * `products.supplier_id` não tem FK para `suppliers`, então o PostgREST não
 * resolve o embed automático: os nomes vêm numa segunda consulta.
 */
async function lerFornecedores(ids: string[]): Promise<Map<string, string>> {
  const mapa = new Map<string, string>();
  if (ids.length === 0) return mapa;
  const { data, error } = await supabase.from('suppliers').select('id, name').in('id', ids);
  if (error) throw error;
  for (const linha of data ?? []) {
    if (linha.name) mapa.set(linha.id, linha.name);
  }
  return mapa;
}

async function contarProdutosVivos(): Promise<number> {
  const { count, error } = await supabase
    .from('products')
    .select('id', { count: 'exact', head: true })
    .not('is_deleted', 'is', true);
  if (error) throw error;
  return count ?? 0;
}

export function useFiscalHealth() {
  return useQuery({
    queryKey: FISCAL_HEALTH_KEY,
    staleTime: 5 * 60_000,
    gcTime: 10 * 60_000,
    retry: 1,
    queryFn: async (): Promise<FiscalHealth> => {
      const [referencia, fiscais, semNcm, produtosTotal] = await Promise.all([
        lerReferencia(),
        lerLinhasFiscais(),
        lerProdutosSemNcm(),
        contarProdutosVivos(),
      ]);

      const classificacao = classificarLinhasFiscais(fiscais.linhas, referencia.mapa);
      const comLinhaFiscal = new Set(
        fiscais.linhas.map((l) => l.product_id).filter((id): id is string => Boolean(id)),
      );

      const idsFora = [...new Set(classificacao.fora.map((f) => f.productId))];
      const [produtosFora, fornecedores] = await Promise.all([
        lerProdutosPorId(idsFora),
        lerFornecedores([
          ...new Set(semNcm.map((p) => p.supplier_id).filter((id): id is string => Boolean(id))),
        ]),
      ]);

      const semCodigo: ProdutoSemCodigo[] = semNcm.map((p) => ({
        productId: p.id,
        nome: p.name,
        skuPromo: p.sku_promo,
        fornecedor: p.supplier_id ? (fornecedores.get(p.supplier_id) ?? null) : null,
        estoque: p.stock_quantity ?? 0,
        ativo: p.is_active === true,
        temLinhaFiscal: comLinhaFiscal.has(p.id),
      }));

      const foraDaReferencia: CodigoForaDaReferencia[] = classificacao.fora
        .slice(0, MAX_ROWS)
        .map((f) => {
          const produto = produtosFora.get(f.productId);
          return {
            productId: f.productId,
            nome: produto?.name ?? null,
            skuPromo: produto?.sku_promo ?? null,
            codigoDigitado: f.codigoDigitado,
            temVinculo: f.temVinculo,
          };
        })
        .sort((a, b) => a.codigoDigitado.localeCompare(b.codigoDigitado));

      return {
        semCodigo,
        semCodigoTotal: semCodigo.length,
        semCodigoAtivos: semCodigo.filter((p) => p.ativo).length,
        estoqueParado: semCodigo.reduce((soma, p) => soma + Math.max(0, p.estoque), 0),
        semLinhaFiscal: semCodigo.filter((p) => !p.temLinhaFiscal).length,
        foraDaReferencia,
        foraDaReferenciaTotal: classificacao.fora.length,
        codigosDistintosFora: classificacao.codigosDistintosFora,
        semAliquota: classificacao.semAliquota,
        linhasFiscais: fiscais.linhas.length,
        produtosTotal,
        referenciaTotal: referencia.total,
        referenciaSemAliquota: referencia.semAliquota,
        referenciaAtualizadaEm: referencia.atualizadaEm,
        camposVazios: classificacao.camposVazios,
        truncado: fiscais.truncado,
      };
    },
  });
}
