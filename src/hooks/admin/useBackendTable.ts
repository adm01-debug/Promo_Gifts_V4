/**
 * Leitura genérica das tabelas da Central de dados do backend.
 *
 * Passo 1 (`useBackendTableColumns`): uma sonda de 1 linha descobre as colunas
 * reais da tabela e descarta as sensíveis (token, senha, hash…).
 * Passo 2 (`useBackendTableRows`): leitura paginada pedindo só as colunas
 * visíveis, com busca (ilike nas colunas de texto), ordenação e contagem.
 *
 * Leitura apenas. A RLS de cada tabela decide quais linhas o papel enxerga.
 */
import { useQuery, keepPreviousData } from '@tanstack/react-query';

import { useAuth } from '@/contexts/AuthContext';
import { untypedFrom } from '@/lib/supabase-untyped';
import { colunaVisivel, type BackendDataTable } from '@/lib/backend-data/types';

export const BACKEND_TABLE_KEY = 'backend-data-table';

export type CelulaValor = boolean | number | object | string | null;
export type LinhaTabela = Record<string, CelulaValor>;

export interface ColunaInfo {
  nome: string;
  /** `texto` entra na busca; os demais só na ordenação. */
  tipo: 'booleano' | 'data' | 'id' | 'json' | 'numero' | 'texto';
}

export interface ConsultaTabela {
  pagina: number;
  porPagina: number;
  busca: string;
  ordenarPor: string | null;
  decrescente: boolean;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Linha útil só quando é objeto simples; qualquer outra forma é descartada. */
function ehLinha(valor: unknown): valor is LinhaTabela {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}

function paraLinhas(bruto: unknown): LinhaTabela[] {
  return Array.isArray(bruto) ? bruto.filter(ehLinha) : [];
}
const DATA_ISO = /^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}.*)?$/;

export function inferirTipo(valor: CelulaValor | undefined): ColunaInfo['tipo'] {
  if (typeof valor === 'number') return 'numero';
  if (typeof valor === 'boolean') return 'booleano';
  if (typeof valor === 'object' && valor !== null) return 'json';
  if (typeof valor === 'string') {
    if (DATA_ISO.test(valor)) return 'data';
    return UUID.test(valor) ? 'id' : 'texto';
  }
  return 'texto';
}

/** Monta o filtro `.or()` do PostgREST sem deixar o termo quebrar a sintaxe. */
export function montarFiltroBusca(colunas: ColunaInfo[], busca: string): string | null {
  const termo = busca.replace(/[,()*%\\]/g, ' ').trim();
  if (!termo) return null;
  const alvos = colunas.filter((c) => c.tipo === 'texto').slice(0, 6);
  if (alvos.length === 0) return null;
  return alvos.map((c) => `${c.nome}.ilike.%${termo}%`).join(',');
}

export function escolherOrdenacao(
  config: BackendDataTable,
  colunas: ColunaInfo[],
): { coluna: string | null; decrescente: boolean } {
  const nomes = new Set(colunas.map((c) => c.nome));
  const candidatas = [config.ordenarPor, 'created_at', 'updated_at', 'id'];
  const coluna = candidatas.find((c): c is string => !!c && nomes.has(c)) ?? null;
  return { coluna, decrescente: config.decrescente ?? false };
}

const PESQUISAVEIS = new Map<string, ColunaInfo[]>();

async function colunasPesquisaveis(tabela: string, colunas: ColunaInfo[]): Promise<ColunaInfo[]> {
  const guardado = PESQUISAVEIS.get(tabela);
  if (guardado) return guardado;
  const candidatas = colunas.filter((c) => c.tipo === 'texto');
  const aprovadas: ColunaInfo[] = [];
  for (const coluna of candidatas) {
    const { error } = await untypedFrom(tabela)
      .select(coluna.nome)
      .ilike(coluna.nome, '%a%')
      .limit(1);
    if (!error) aprovadas.push(coluna);
  }
  PESQUISAVEIS.set(tabela, aprovadas);
  return aprovadas;
}

export function useBackendTableColumns(config: BackendDataTable | undefined) {
  const { rolesLoaded, isAdmin } = useAuth();

  return useQuery({
    queryKey: [BACKEND_TABLE_KEY, 'colunas', config?.tabela],
    queryFn: async (): Promise<ColunaInfo[]> => {
      const { data, error } = await untypedFrom(config!.tabela)
        .select(config!.colunas?.join(',') ?? '*')
        .limit(1);
      if (error) throw new Error(error.message);
      const amostra = paraLinhas(data)[0];
      if (!amostra) return [];
      return Object.keys(amostra)
        .filter(colunaVisivel)
        .map((nome) => ({ nome, tipo: inferirTipo(amostra[nome]) }));
    },
    enabled: rolesLoaded && isAdmin && !!config,
    staleTime: 30 * 60 * 1000,
    refetchOnWindowFocus: false,
  });
}

export function useBackendTableRows(
  config: BackendDataTable | undefined,
  colunas: ColunaInfo[] | undefined,
  consulta: ConsultaTabela,
) {
  const { rolesLoaded, isAdmin } = useAuth();
  const pronto = !!config && !!colunas && colunas.length > 0;

  return useQuery({
    queryKey: [BACKEND_TABLE_KEY, 'linhas', config?.tabela, consulta],
    queryFn: async (): Promise<{ linhas: LinhaTabela[]; total: number }> => {
      const tabela = config!.tabela;
      const nomes = colunas!.map((c) => c.nome).join(',');
      const de = (consulta.pagina - 1) * consulta.porPagina;

      const buscar = async (alvos: ColunaInfo[]) => {
        let q = untypedFrom(tabela).select(nomes, { count: 'exact' });
        const filtro = montarFiltroBusca(alvos, consulta.busca);
        if (filtro) q = q.or(filtro);
        if (consulta.ordenarPor) {
          q = q.order(consulta.ordenarPor, { ascending: !consulta.decrescente });
        }
        return q.range(de, de + consulta.porPagina - 1);
      };

      let resposta = await buscar(colunas!);
      // Coluna de enum/uuid disfarçada de texto quebra o ILIKE: descobre quais
      // colunas aceitam a busca, guarda o resultado e repete uma única vez.
      if (
        resposta.error &&
        consulta.busca.trim() &&
        /operator does not exist/i.test(resposta.error.message)
      ) {
        const boas = await colunasPesquisaveis(tabela, colunas!);
        resposta = await buscar(boas);
      }

      const { data, error, count } = resposta;
      if (error) throw new Error(error.message);

      const linhas = paraLinhas(data);
      return { linhas, total: count ?? linhas.length };
    },
    enabled: rolesLoaded && isAdmin && pronto,
    placeholderData: keepPreviousData,
    staleTime: 60 * 1000,
    refetchOnWindowFocus: false,
  });
}
