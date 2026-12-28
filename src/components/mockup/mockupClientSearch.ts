/**
 * Busca de cliente do mockup no CRM. O filtro de cliente ativo vai na consulta
 * (senão fornecedores ocupam as 50 vagas) e resposta degradada vira erro, não
 * "nenhuma empresa".
 */
import { invokeCrmDb } from '@/lib/crm-db';
import { getCompanyDisplayName, type CrmCompany } from '@/types/crm';

const SEARCH_SELECT =
  'id, razao_social, nome_fantasia, ramo_atividade, cnpj, logo_url, is_customer, deleted_at';

type CompanyRow = CrmCompany & { is_customer?: boolean | null; deleted_at?: string | null };

async function searchColumn(column: string, term: string): Promise<CompanyRow[]> {
  const result = await invokeCrmDb<CompanyRow[]>({
    table: 'companies',
    operation: 'search',
    search: { column, term },
    filters: { is_customer: true, deleted_at: null },
    select: SEARCH_SELECT,
    limit: 50,
  });
  if ('stale' in result && result.stale) {
    throw new Error('A busca no CRM demorou demais. Tente de novo.');
  }
  return result.data ?? [];
}

/** Termo só com dígitos e pontuação de CNPJ busca o documento; texto busca o ramo. */
function searchTerms(term: string): [string, string][] {
  const names: [string, string][] = [
    ['razao_social', term],
    ['nome_fantasia', term],
  ];
  const digits = term.replace(/\D/g, '');
  const isDocument = digits.length >= 3 && /^[\d.\-/\s]+$/.test(term);
  if (!isDocument) return [...names, ['ramo_atividade', term]];
  const documents: [string, string][] = [['cnpj', digits]];
  if (digits !== term) documents.push(['cnpj', term]);
  return [...names, ...documents];
}

export async function searchCompaniesRemote(term: string) {
  const results = await Promise.all(
    searchTerms(term).map(([column, value]) => searchColumn(column, value)),
  );
  const seen = new Set<string>();
  const out = [];
  for (const c of results.flat()) {
    if (seen.has(c.id) || c.deleted_at || !c.is_customer) continue;
    seen.add(c.id);
    out.push({
      id: c.id,
      name: getCompanyDisplayName(c),
      razao_social: c.razao_social,
      nome_fantasia: c.nome_fantasia,
      ramo: c.ramo_atividade,
      logo_url: c.logo_url,
      cnpj: c.cnpj,
    });
  }
  return out;
}
