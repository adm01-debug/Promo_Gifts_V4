/**
 * Promessas de reposição do fornecedor — histórico, não foto.
 *
 * `/reposicao` já mostra a data que o fornecedor anuncia HOJE
 * (`variant_supplier_sources.next_date_1..6`). O que nenhuma tela lia é
 * `public.supplier_replenishment_events`: o histórico desses anúncios, com
 * `resolution = 'superseded'` cada vez que o fornecedor troca a data antes de
 * ela vencer. É essa contagem que diz se a data vale algo.
 *
 * Só leitura. A tabela não tem política de INSERT/UPDATE/DELETE, então a RLS
 * barra escrita de qualquer forma.
 */
import { useQuery } from '@tanstack/react-query';
import type { PostgrestError } from '@supabase/supabase-js';

import { supabase } from '@/integrations/supabase/client';

/** Teto de linhas por página do PostgREST. */
const PAGE = 1000;
/** Trava de segurança: nenhuma leitura desta tela passa de 4 páginas. */
const MAX_PAGES = 4;
/** Dias para trás na janela — promessa vencida e ainda em aberto importa. */
const DIAS_ATRAS = 7;
/** Dias para frente na janela. */
const DIAS_FRENTE = 14;

export interface PromessaAberta {
  id: string;
  produtoId: string | null;
  produto: string | null;
  variante: string | null;
  fornecedor: string | null;
  /** Data que o fornecedor anuncia agora. */
  prometidaPara: string;
  /** Primeira data que ele anunciou para este mesmo item e posição. */
  primeiraPrometida: string | null;
  /** Quantas vezes a data já foi trocada antes de vencer. */
  remarcacoes: number;
  quantidadeAnunciada: number;
  /** Quanto o fornecedor diz ter agora. */
  estoqueFornecedor: number | null;
  /** Quanto nós temos. */
  estoqueProprio: number | null;
  ativo: boolean;
  /** Zero aqui e zero no fornecedor: não há como vender sem essa reposição. */
  semSaida: boolean;
  atrasada: boolean;
}

export interface SupplierPromises {
  promessas: PromessaAberta[];
  /** Promessas abertas na janela lida. */
  abertasNaJanela: number;
  /** Quantas já venceram e seguem em aberto. */
  atrasadas: number;
  produtosEnvolvidos: number;
  /** Zero aqui e zero no fornecedor. */
  semSaida: number;
  /** Quantas das promessas abertas já tiveram a data trocada ao menos uma vez. */
  jaRemarcadas: number;
  mediaRemarcacoes: number;
  piorCasoRemarcacoes: number;
  /** Data mais antiga já prometida para os itens que ainda estão em aberto. */
  primeiraPromessaMaisAntiga: string | null;
  /** Contadores — acima do teto de leitura, nunca listas. */
  abertasAte30Dias: number;
  abertasDepoisDe30Dias: number;
  anunciosTotal: number;
  anunciosTrocados: number;
  /** Base do aviso sobre por que não exibimos taxa de cumprimento. */
  chegadasRegistradas: number;
  chegadasCreditadasAntesDaData: number;
  ultimaSincronizacao: string | null;
  truncado: boolean;
}

interface LinhaEvento {
  id: string;
  source_id: string;
  supplier_id: string;
  variant_id: string;
  slot: number;
  promised_date: string;
  promised_quantity: number;
}

interface LinhaHistorico {
  source_id: string;
  slot: number;
  promised_date: string;
}

interface LinhaFonte {
  id: string;
  quantity: number | null;
  last_synced_at: string | null;
}

interface LinhaVariante {
  id: string;
  name: string | null;
  product_id: string | null;
}

interface LinhaProduto {
  id: string;
  name: string | null;
  is_active: boolean | null;
  stock_quantity: number | null;
}

export const SUPPLIER_PROMISES_KEY = ['supplier-promises'] as const;

/** Resultados vazios anotados: evita asserção de tipo quando não há id a ler. */
const SEM_FONTES: { data: LinhaFonte[]; error: PostgrestError | null } = {
  data: [],
  error: null,
};
const SEM_VARIANTES: { data: LinhaVariante[]; error: PostgrestError | null } = {
  data: [],
  error: null,
};
const SEM_FORNECEDORES: {
  data: Array<{ id: string; name: string | null }>;
  error: PostgrestError | null;
} = { data: [], error: null };
const SEM_PRODUTOS: { data: LinhaProduto[]; error: PostgrestError | null } = {
  data: [],
  error: null,
};

/** `YYYY-MM-DD` deslocado em dias, sem depender de fuso do navegador. */
export function diaIso(base: Date, deslocamento: number): string {
  const d = new Date(
    Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate() + deslocamento),
  );
  return d.toISOString().slice(0, 10);
}

/** Chave de uma promessa: o fornecedor reusa a mesma posição para remarcar. */
export function chaveSlot(sourceId: string, slot: number): string {
  return `${sourceId}#${slot}`;
}

/**
 * Conta, por posição, quantas vezes a data foi trocada e qual foi a primeira
 * data anunciada. Função pura — testável sem banco.
 */
export function agregarHistorico(
  linhas: LinhaHistorico[],
): Map<string, { remarcacoes: number; primeira: string }> {
  const mapa = new Map<string, { remarcacoes: number; primeira: string }>();
  for (const linha of linhas) {
    const chave = chaveSlot(linha.source_id, linha.slot);
    const atual = mapa.get(chave);
    if (!atual) {
      mapa.set(chave, { remarcacoes: 1, primeira: linha.promised_date });
      continue;
    }
    atual.remarcacoes += 1;
    if (linha.promised_date < atual.primeira) atual.primeira = linha.promised_date;
  }
  return mapa;
}

async function lerPaginado<T>(
  consulta: (
    de: number,
    ate: number,
  ) => PromiseLike<{ data: T[] | null; error: PostgrestError | null }>,
): Promise<{ linhas: T[]; truncado: boolean }> {
  const linhas: T[] = [];
  for (let pagina = 0; pagina < MAX_PAGES; pagina += 1) {
    const { data, error } = await consulta(pagina * PAGE, pagina * PAGE + PAGE - 1);
    if (error) throw error;
    const lote = data ?? [];
    linhas.push(...lote);
    if (lote.length < PAGE) return { linhas, truncado: false };
  }
  return { linhas, truncado: true };
}

async function contar(
  montar: () => PromiseLike<{ count: number | null; error: PostgrestError | null }>,
): Promise<number> {
  const { count, error } = await montar();
  if (error) throw error;
  return count ?? 0;
}

export function useSupplierPromises() {
  return useQuery({
    queryKey: SUPPLIER_PROMISES_KEY,
    staleTime: 5 * 60_000,
    gcTime: 10 * 60_000,
    retry: 1,
    queryFn: async (): Promise<SupplierPromises> => {
      const hoje = new Date();
      const inicio = diaIso(hoje, -DIAS_ATRAS);
      const fim = diaIso(hoje, DIAS_FRENTE);
      const trintaDias = diaIso(hoje, 30);
      const hojeIso = diaIso(hoje, 0);

      // Os filtros vêm antes de `order`/`range`: depois deles o builder do
      // PostgREST já não aceita `eq`/`gte`.
      const abertas = await lerPaginado<LinhaEvento>((de, ate) =>
        supabase
          .from('supplier_replenishment_events')
          .select('id, source_id, supplier_id, variant_id, slot, promised_date, promised_quantity')
          .eq('resolution', 'pending')
          .gte('promised_date', inicio)
          .lte('promised_date', fim)
          .order('promised_date', { ascending: true })
          .range(de, ate),
      );

      const sourceIds = [...new Set(abertas.linhas.map((l) => l.source_id))];
      const variantIds = [...new Set(abertas.linhas.map((l) => l.variant_id))];
      const supplierIds = [...new Set(abertas.linhas.map((l) => l.supplier_id))];

      const historicoLido = sourceIds.length
        ? await lerPaginado<LinhaHistorico>((de, ate) =>
            supabase
              .from('supplier_replenishment_events')
              .select('source_id, slot, promised_date')
              .eq('resolution', 'superseded')
              .in('source_id', sourceIds)
              .order('promised_date', { ascending: true })
              .range(de, ate),
          )
        : { linhas: [], truncado: false };

      const [fontes, variantes, fornecedores] = await Promise.all([
        sourceIds.length
          ? supabase
              .from('variant_supplier_sources')
              .select('id, quantity, last_synced_at')
              .in('id', sourceIds)
          : Promise.resolve(SEM_FONTES),
        variantIds.length
          ? supabase.from('product_variants').select('id, name, product_id').in('id', variantIds)
          : Promise.resolve(SEM_VARIANTES),
        supplierIds.length
          ? supabase.from('v_suppliers_public').select('id, name').in('id', supplierIds)
          : Promise.resolve(SEM_FORNECEDORES),
      ]);
      if (fontes.error) throw fontes.error;
      if (variantes.error) throw variantes.error;
      if (fornecedores.error) throw fornecedores.error;

      const mapaFonte = new Map((fontes.data ?? []).map((f) => [f.id, f]));
      const mapaVariante = new Map((variantes.data ?? []).map((v) => [v.id, v]));
      const mapaFornecedor = new Map((fornecedores.data ?? []).map((f) => [f.id, f.name ?? null]));

      const productIds = [
        ...new Set(
          (variantes.data ?? []).map((v) => v.product_id).filter((id): id is string => Boolean(id)),
        ),
      ];
      const produtosLidos = productIds.length
        ? await supabase
            .from('products')
            .select('id, name, is_active, stock_quantity')
            .in('id', productIds)
        : SEM_PRODUTOS;
      if (produtosLidos.error) throw produtosLidos.error;
      const mapaProduto = new Map((produtosLidos.data ?? []).map((p) => [p.id, p]));

      const historico = agregarHistorico(historicoLido.linhas);

      const promessas: PromessaAberta[] = abertas.linhas.map((linha) => {
        const variante = mapaVariante.get(linha.variant_id) ?? null;
        const produto = variante?.product_id
          ? (mapaProduto.get(variante.product_id) ?? null)
          : null;
        const fonte = mapaFonte.get(linha.source_id) ?? null;
        const chain = historico.get(chaveSlot(linha.source_id, linha.slot)) ?? null;
        const estoqueFornecedor = fonte?.quantity ?? null;
        const estoqueProprio = produto?.stock_quantity ?? null;
        return {
          id: linha.id,
          produtoId: variante?.product_id ?? null,
          produto: produto?.name ?? null,
          variante: variante?.name ?? null,
          fornecedor: mapaFornecedor.get(linha.supplier_id) ?? null,
          prometidaPara: linha.promised_date,
          primeiraPrometida: chain?.primeira ?? null,
          remarcacoes: chain?.remarcacoes ?? 0,
          quantidadeAnunciada: linha.promised_quantity,
          estoqueFornecedor,
          estoqueProprio,
          ativo: produto?.is_active === true,
          semSaida: (estoqueFornecedor ?? 0) === 0 && (estoqueProprio ?? 0) === 0,
          atrasada: linha.promised_date < hojeIso,
        };
      });

      const comRemarcacao = promessas.filter((p) => p.remarcacoes > 0);
      const somaRemarcacoes = promessas.reduce((soma, p) => soma + p.remarcacoes, 0);
      const primeiras = promessas
        .map((p) => p.primeiraPrometida)
        .filter((d): d is string => Boolean(d))
        .sort();

      const [
        abertasAte30Dias,
        abertasDepoisDe30Dias,
        anunciosTotal,
        anunciosTrocados,
        chegadasRegistradas,
        chegadasCreditadasAntesDaData,
      ] = await Promise.all([
        contar(() =>
          supabase
            .from('supplier_replenishment_events')
            .select('id', { count: 'exact', head: true })
            .eq('resolution', 'pending')
            .gte('promised_date', hojeIso)
            .lte('promised_date', trintaDias),
        ),
        contar(() =>
          supabase
            .from('supplier_replenishment_events')
            .select('id', { count: 'exact', head: true })
            .eq('resolution', 'pending')
            .gt('promised_date', trintaDias),
        ),
        contar(() =>
          supabase
            .from('supplier_replenishment_events')
            .select('id', { count: 'exact', head: true }),
        ),
        contar(() =>
          supabase
            .from('supplier_replenishment_events')
            .select('id', { count: 'exact', head: true })
            .eq('resolution', 'superseded'),
        ),
        contar(() =>
          supabase
            .from('supplier_replenishment_events')
            .select('id', { count: 'exact', head: true })
            .eq('resolution', 'fulfilled'),
        ),
        contar(() =>
          supabase
            .from('supplier_replenishment_events')
            .select('id', { count: 'exact', head: true })
            .eq('resolution', 'fulfilled')
            .lt('delay_days', 0),
        ),
      ]);

      const sincronizacoes = (fontes.data ?? [])
        .map((f) => f.last_synced_at)
        .filter((d): d is string => Boolean(d))
        .sort();

      return {
        promessas,
        abertasNaJanela: promessas.length,
        atrasadas: promessas.filter((p) => p.atrasada).length,
        produtosEnvolvidos: new Set(
          promessas.map((p) => p.produtoId).filter((id): id is string => Boolean(id)),
        ).size,
        semSaida: promessas.filter((p) => p.semSaida).length,
        jaRemarcadas: comRemarcacao.length,
        mediaRemarcacoes: promessas.length ? somaRemarcacoes / promessas.length : 0,
        piorCasoRemarcacoes: promessas.reduce((pior, p) => Math.max(pior, p.remarcacoes), 0),
        primeiraPromessaMaisAntiga: primeiras[0] ?? null,
        abertasAte30Dias,
        abertasDepoisDe30Dias,
        anunciosTotal,
        anunciosTrocados,
        chegadasRegistradas,
        chegadasCreditadasAntesDaData,
        ultimaSincronizacao: sincronizacoes[sincronizacoes.length - 1] ?? null,
        truncado: abertas.truncado || historicoLido.truncado,
      };
    },
  });
}
