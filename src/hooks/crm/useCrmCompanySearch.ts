/**
 * Busca de cliente no CRM inteiro, no servidor.
 *
 * As listas de cliente carregam só a primeira página em ordem alfabética; quem
 * filtra apenas essa página não encontra a maior parte da carteira.
 */
import { useQuery } from '@tanstack/react-query';
import { useDebounce } from '@/hooks/common/useDebounce';
import { invokeCrmBatch, type CrmBatchQuery } from '@/lib/crm-db';
import { maskCnpj } from '@/utils/masks';
import { dedupeById, normalizeProductSearch } from '@/utils/product-search';

export const CRM_SEARCH_MIN_CHARS = 2;
const SEARCH_DEBOUNCE_MS = 300;
const PER_QUERY_LIMIT = 30;
const SELECT = 'id, razao_social, nome_fantasia, cnpj, ramo_atividade, logo_url';
const NO_RESULTS: CrmCompanySearchResult[] = [];

export interface CrmCompanySearchResult {
  id: string;
  name: string;
  razao_social: string;
  nome_fantasia: string | null;
  cnpj: string | null;
  ramo_atividade: string | null;
  logo_url: string | null;
}

/**
 * O CRM compara texto sem ignorar acento. Além do que foi digitado, procura a
 * forma sem acento e as terminações mais comuns do português ("cao" → "ção").
 */
export function buildCrmNameTerms(term: string): string[] {
  const typed = term.trim();
  const plain = typed.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const accented = plain
    .replace(/coes\b/gi, 'ções')
    .replace(/cao\b/gi, 'ção')
    .replace(/ao\b/gi, 'ão');
  const unique = new Map([typed, plain, accented].map((t) => [t.toLowerCase(), t]));
  return [...unique.values()];
}

/** CNPJ é gravado com e sem pontuação; devolve as duas formas do trecho digitado. */
export function buildCrmCnpjTerms(term: string): string[] {
  const typed = term.trim();
  if (!/^[\d./\s-]+$/.test(typed)) return [];
  const digits = typed.replace(/\D/g, '');
  if (digits.length < 3) return [];
  return [...new Set([typed, maskCnpj(digits), digits])];
}

export function buildCrmSearchQueries(term: string): CrmBatchQuery[] {
  const base = {
    table: 'companies',
    select: SELECT,
    filters: { deleted_at: null, is_customer: true },
    orderBy: { column: 'razao_social', ascending: true },
    limit: PER_QUERY_LIMIT,
  };
  const cnpjTerms = buildCrmCnpjTerms(term);
  if (cnpjTerms.length > 0) {
    return cnpjTerms.map((t) => ({ ...base, search: { column: 'cnpj', term: t } }));
  }
  return buildCrmNameTerms(term).flatMap((t) =>
    ['nome_fantasia', 'razao_social'].map((column) => ({ ...base, search: { column, term: t } })),
  );
}

function text(row: object, key: string): string | null {
  const value: unknown = Reflect.get(row, key);
  return typeof value === 'string' && value ? value : null;
}

function toResult(row: unknown): CrmCompanySearchResult[] {
  if (typeof row !== 'object' || row === null) return [];
  const id = text(row, 'id');
  const razaoSocial = text(row, 'razao_social');
  const nomeFantasia = text(row, 'nome_fantasia');
  const name = nomeFantasia ?? razaoSocial;
  if (!id || !name) return [];
  return [
    {
      id,
      name,
      razao_social: razaoSocial ?? name,
      nome_fantasia: nomeFantasia,
      cnpj: text(row, 'cnpj'),
      ramo_atividade: text(row, 'ramo_atividade'),
      logo_url: text(row, 'logo_url'),
    },
  ];
}

export async function searchCrmCompanies(term: string): Promise<CrmCompanySearchResult[]> {
  const results = await invokeCrmBatch(buildCrmSearchQueries(term));
  const failed = results.find((r) => !r.success);
  if (failed) throw new Error(failed.error ?? 'Falha na busca de clientes');
  return dedupeById(results.flatMap((r) => r.data?.records ?? []).flatMap(toResult));
}

/** Filtro local (já carregados) sem diferenciar acento nem caixa. */
export function matchesCompanyTerm(
  term: string,
  fields: ReadonlyArray<string | null | undefined>,
): boolean {
  const needle = normalizeProductSearch(term);
  return fields.some((field) => !!field && normalizeProductSearch(field).includes(needle));
}

export function useCrmCompanySearch(term: string) {
  const trimmed = term.trim();
  const debounced = useDebounce(trimmed, SEARCH_DEBOUNCE_MS);
  const isSearching = trimmed.length >= CRM_SEARCH_MIN_CHARS;
  const enabled = isSearching && debounced === trimmed;

  const query = useQuery({
    queryKey: ['crm-company-search', debounced],
    queryFn: () => searchCrmCompanies(debounced),
    enabled,
    staleTime: 2 * 60 * 1000,
    retry: false,
  });

  return {
    isSearching,
    results: enabled ? (query.data ?? NO_RESULTS) : NO_RESULTS,
    isPending: isSearching && (!enabled || query.isFetching),
    isError: enabled && query.isError,
    refetch: query.refetch,
  };
}
