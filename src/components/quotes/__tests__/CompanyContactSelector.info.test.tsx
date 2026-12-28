/**
 * Abrir um orçamento não pode acrescentar à empresa um dado que o orçamento não grava
 * (senão a tela acusa "alterações não salvas" sem o vendedor ter mexido).
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { CompanyContactSelector } from '@/components/quotes/CompanyContactSelector';

vi.mock('@/lib/crm-db', () => ({
  selectCrm: vi.fn((table: string) =>
    Promise.resolve(
      table === 'companies'
        ? [{ id: 'c1', nome_fantasia: 'ACME', cnpj: '12345678000190', ramo_atividade: 'Varejo' }]
        : [],
    ),
  ),
  searchCrm: vi.fn().mockResolvedValue([]),
}));

describe('CompanyContactSelector — dados da empresa', () => {
  it('entrega id, nome e CNPJ, sem o ramo de atividade', async () => {
    const onCompanyInfoChange = vi.fn();
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <CompanyContactSelector
          companyId="c1"
          onCompanyChange={vi.fn()}
          onCompanyInfoChange={onCompanyInfoChange}
        />
      </QueryClientProvider>,
    );

    await waitFor(() => expect(onCompanyInfoChange).toHaveBeenCalled());
    expect(onCompanyInfoChange.mock.calls[0]?.[0]).toStrictEqual({
      id: 'c1',
      name: 'ACME',
      cnpj: '12345678000190',
    });
  });
});
