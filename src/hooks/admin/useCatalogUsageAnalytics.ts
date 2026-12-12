/**
 * Uso do catálogo — leitura de `public.catalog_analytics` e
 * `public.voice_command_logs`.
 *
 * As duas tabelas recebiam escrita e nenhuma tela as lia:
 *  - `catalog_analytics` (event_type `sort`) é gravada em
 *    `src/hooks/products/useProductAnalytics.ts` a cada reordenação da vitrine,
 *    com `sortBy`, `previousSortBy`, `hasSearch` e `resultsCount`.
 *  - `voice_command_logs` é gravada em `src/hooks/voice/logVoiceCommand.ts` a
 *    cada comando de voz, com `action`, `success` e `duration_ms`.
 *
 * Ambas têm policy de SELECT para `authenticated` com
 * `is_manager_or_admin() OR auth.uid() = user_id`, e a tela fica sob
 * `<AdminRoute />` (admin ou manager), então a leitura é direta — sem RPC nova
 * e sem nenhuma alteração no banco.
 *
 * A agregação é feita no cliente porque não existe view nem função de resumo
 * desses eventos. O volume é baixo (milhares de linhas) e a leitura é paginada:
 * o PostgREST corta em 1.000 linhas por requisição, e sem paginação os totais
 * sairiam errados em silêncio.
 */
import { useQuery } from '@tanstack/react-query';

import { supabase } from '@/integrations/supabase/client';

/** Linhas por requisição ao PostgREST. */
const PAGE = 1000;
/** Teto de páginas: evita varrer a tabela inteira se o volume explodir. */
const MAX_PAGES = 12;

export interface SortEventoBruto {
  user_id: string | null;
  event_data: unknown;
  created_at: string | null;
}

export interface VoiceLogBruto {
  id: string;
  user_id: string | null;
  transcript: string | null;
  action: string | null;
  success: boolean | null;
  duration_ms: number | null;
  created_at: string | null;
}

export interface OrdenacaoContagem {
  sortBy: string;
  n: number;
  pct: number;
}

export interface OrdenacaoTransicao {
  de: string;
  para: string;
  n: number;
}

export interface UsoOrdenacao {
  total: number;
  usuarios: number;
  porOrdenacao: OrdenacaoContagem[];
  transicoes: OrdenacaoTransicao[];
  semResultado: number;
  semResultadoPct: number;
  comBusca: number;
  mediaResultadosComBusca: number | null;
  mediaResultadosSemBusca: number | null;
  primeiro: string | null;
  ultimo: string | null;
  truncado: boolean;
}

export interface UsoVoz {
  total: number;
  usuarios: number;
  sucesso: number;
  falha: number;
  duracaoMediaMs: number | null;
  porAcao: Array<{ action: string; n: number }>;
  ultimos: Array<{
    id: string;
    transcript: string;
    action: string;
    success: boolean;
    created_at: string | null;
  }>;
  primeiro: string | null;
  ultimo: string | null;
  truncado: boolean;
}

export interface UsoDoCatalogo {
  ordenacao: UsoOrdenacao;
  voz: UsoVoz;
}

interface SortEventData {
  sortBy: string;
  previousSortBy: string | null;
  hasSearch: boolean;
  resultsCount: number | null;
}

/**
 * `event_data` é `jsonb`, portanto chega como `unknown`: sem type guard um
 * registro gravado fora do formato derrubaria a agregação inteira.
 */
export function lerSortEventData(valor: unknown): SortEventData | null {
  if (typeof valor !== 'object' || valor === null || Array.isArray(valor)) return null;
  const bruto: Record<string, unknown> = { ...valor };
  const sortBy = bruto.sortBy;
  if (typeof sortBy !== 'string' || sortBy === '') return null;
  const anterior = bruto.previousSortBy;
  const resultados = bruto.resultsCount;
  return {
    sortBy,
    previousSortBy: typeof anterior === 'string' && anterior !== '' ? anterior : null,
    hasSearch: bruto.hasSearch === true,
    resultsCount: typeof resultados === 'number' && Number.isFinite(resultados) ? resultados : null,
  };
}

function media(valores: number[]): number | null {
  if (valores.length === 0) return null;
  return valores.reduce((soma, v) => soma + v, 0) / valores.length;
}

function extremos(datas: Array<string | null>): { primeiro: string | null; ultimo: string | null } {
  const validas = datas.filter((d): d is string => typeof d === 'string' && d !== '').sort();
  return {
    primeiro: validas[0] ?? null,
    ultimo: validas.length > 0 ? validas[validas.length - 1] : null,
  };
}

/** Agregação pura das reordenações — testável sem banco nem React. */
export function agregarOrdenacao(rows: SortEventoBruto[], truncado = false): UsoOrdenacao {
  const porOrdenacao = new Map<string, number>();
  const transicoes = new Map<string, number>();
  const usuarios = new Set<string>();
  let semResultado = 0;
  let comBusca = 0;
  const resultadosComBusca: number[] = [];
  const resultadosSemBusca: number[] = [];
  let total = 0;

  for (const row of rows) {
    const dados = lerSortEventData(row.event_data);
    if (!dados) continue;
    total += 1;
    if (row.user_id) usuarios.add(row.user_id);
    porOrdenacao.set(dados.sortBy, (porOrdenacao.get(dados.sortBy) ?? 0) + 1);
    if (dados.previousSortBy && dados.previousSortBy !== dados.sortBy) {
      const chave = `${dados.previousSortBy}\u0000${dados.sortBy}`;
      transicoes.set(chave, (transicoes.get(chave) ?? 0) + 1);
    }
    if (dados.resultsCount === 0) semResultado += 1;
    if (dados.hasSearch) {
      comBusca += 1;
      if (dados.resultsCount !== null) resultadosComBusca.push(dados.resultsCount);
    } else if (dados.resultsCount !== null) {
      resultadosSemBusca.push(dados.resultsCount);
    }
  }

  const { primeiro, ultimo } = extremos(rows.map((r) => r.created_at));

  return {
    total,
    usuarios: usuarios.size,
    porOrdenacao: [...porOrdenacao.entries()]
      .map(([sortBy, n]) => ({ sortBy, n, pct: total === 0 ? 0 : (n / total) * 100 }))
      .sort((a, b) => b.n - a.n),
    transicoes: [...transicoes.entries()]
      .map(([chave, n]) => {
        const [de, para] = chave.split('\u0000');
        return { de, para, n };
      })
      .sort((a, b) => b.n - a.n)
      .slice(0, 8),
    semResultado,
    semResultadoPct: total === 0 ? 0 : (semResultado / total) * 100,
    comBusca,
    mediaResultadosComBusca: media(resultadosComBusca),
    mediaResultadosSemBusca: media(resultadosSemBusca),
    primeiro,
    ultimo,
    truncado,
  };
}

/** Agregação pura dos comandos de voz. */
export function agregarVoz(rows: VoiceLogBruto[], truncado = false): UsoVoz {
  const usuarios = new Set<string>();
  const porAcao = new Map<string, number>();
  const duracoes: number[] = [];
  let sucesso = 0;

  for (const row of rows) {
    if (row.user_id) usuarios.add(row.user_id);
    const acao = row.action ?? '—';
    porAcao.set(acao, (porAcao.get(acao) ?? 0) + 1);
    if (row.success === true) sucesso += 1;
    if (typeof row.duration_ms === 'number' && Number.isFinite(row.duration_ms)) {
      duracoes.push(row.duration_ms);
    }
  }

  const { primeiro, ultimo } = extremos(rows.map((r) => r.created_at));

  return {
    total: rows.length,
    usuarios: usuarios.size,
    sucesso,
    falha: rows.length - sucesso,
    duracaoMediaMs: media(duracoes),
    porAcao: [...porAcao.entries()].map(([action, n]) => ({ action, n })).sort((a, b) => b.n - a.n),
    ultimos: rows
      .slice()
      .sort((a, b) => (b.created_at ?? '').localeCompare(a.created_at ?? ''))
      .slice(0, 20)
      .map((r) => ({
        id: r.id,
        transcript: r.transcript ?? '',
        action: r.action ?? '—',
        success: r.success === true,
        created_at: r.created_at,
      })),
    primeiro,
    ultimo,
    truncado,
  };
}

/** Recorte de datas do filtro de período (`null` = tudo). */
export function corteIso(dias: number | null, agora: Date = new Date()): string | null {
  if (dias === null || !Number.isFinite(dias) || dias <= 0) return null;
  return new Date(agora.getTime() - dias * 24 * 60 * 60 * 1000).toISOString();
}

async function lerOrdenacao(desde: string | null): Promise<{
  rows: SortEventoBruto[];
  truncado: boolean;
}> {
  const rows: SortEventoBruto[] = [];
  for (let pagina = 0; pagina < MAX_PAGES; pagina += 1) {
    // Os filtros vêm antes de `order`/`range`: depois deles o builder do
    // PostgREST já não aceita `gte`.
    let filtro = supabase
      .from('catalog_analytics')
      .select('user_id, event_data, created_at')
      .eq('event_type', 'sort');
    if (desde) filtro = filtro.gte('created_at', desde);
    const { data, error } = await filtro
      .order('created_at', { ascending: false })
      .range(pagina * PAGE, pagina * PAGE + PAGE - 1);
    if (error) throw error;
    const lote = data ?? [];
    rows.push(...lote);
    if (lote.length < PAGE) return { rows, truncado: false };
  }
  return { rows, truncado: true };
}

async function lerVoz(desde: string | null): Promise<{ rows: VoiceLogBruto[]; truncado: boolean }> {
  const rows: VoiceLogBruto[] = [];
  for (let pagina = 0; pagina < MAX_PAGES; pagina += 1) {
    let filtro = supabase
      .from('voice_command_logs')
      .select('id, user_id, transcript, action, success, duration_ms, created_at');
    if (desde) filtro = filtro.gte('created_at', desde);
    const { data, error } = await filtro
      .order('created_at', { ascending: false })
      .range(pagina * PAGE, pagina * PAGE + PAGE - 1);
    if (error) throw error;
    const lote = data ?? [];
    rows.push(...lote);
    if (lote.length < PAGE) return { rows, truncado: false };
  }
  return { rows, truncado: true };
}

export const CATALOG_USAGE_KEY = 'catalog-usage-analytics';

export function useCatalogUsageAnalytics(dias: number | null) {
  return useQuery({
    queryKey: [CATALOG_USAGE_KEY, dias],
    staleTime: 5 * 60_000,
    gcTime: 10 * 60_000,
    retry: 1,
    queryFn: async (): Promise<UsoDoCatalogo> => {
      const desde = corteIso(dias);
      const [ordenacao, voz] = await Promise.all([lerOrdenacao(desde), lerVoz(desde)]);
      return {
        ordenacao: agregarOrdenacao(ordenacao.rows, ordenacao.truncado),
        voz: agregarVoz(voz.rows, voz.truncado),
      };
    },
  });
}
