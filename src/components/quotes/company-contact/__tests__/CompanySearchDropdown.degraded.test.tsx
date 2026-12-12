/**
 * P0 #63 — crm-db-bridge indisponível: o seletor de empresa do orçamento
 * não pode afirmar "Nenhuma empresa encontrada" (mentira: o CRM caiu) e
 * precisa manter o histórico local selecionável + oferecer nova tentativa.
 */
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { vi, describe, it, expect } from 'vitest';
import { useQuery } from '@tanstack/react-query';
import { CompanySearchDropdown } from '../CompanySearchDropdown';
import { useSearchHistory } from '@/hooks/common';

vi.mock('@tanstack/react-query', () => ({
  useQuery: vi.fn(),
}));

vi.mock('@/hooks/common', () => ({
  useSearchHistory: vi.fn(),
}));

vi.mock('@/lib/crm-db', () => ({
  selectCrm: vi.fn().mockRejectedValue(new Error('crm-db-bridge 503')),
  searchCrm: vi.fn().mockRejectedValue(new Error('crm-db-bridge 503')),
}));

const historyFixture = [
  {
    id: '1',
    label: 'Alpha Corp',
    type: 'company',
    metadata: { cnpj: '111' },
    timestamp: Date.now(),
  },
];

describe('CompanySearchDropdown — degradação do CRM externo', () => {
  it('mostra aviso de indisponibilidade em vez de "Nenhuma empresa encontrada"', async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (useQuery as any).mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: true,
      refetch: vi.fn(),
    });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (useSearchHistory as any).mockReturnValue({
      history: historyFixture,
      addToHistory: vi.fn(),
      removeFromHistory: vi.fn(),
      clearHistory: vi.fn(),
    });

    render(
      <CompanySearchDropdown
        companyId=""
        selectedCompany={null}
        onSelectCompany={vi.fn()}
        onClearCompany={vi.fn()}
      />,
    );

    const input = screen.getByTestId('company-search-input');
    fireEvent.focus(input);
    await waitFor(() => expect(screen.getByTestId('search-history-section')).toBeInTheDocument());
    fireEvent.change(input, { target: { value: 'Zeta' } });

    await waitFor(() => {
      expect(screen.getByTestId('company-search-offline')).toBeInTheDocument();
    });
    expect(screen.queryByText('Nenhuma empresa encontrada')).not.toBeInTheDocument();
  });

  it('mantém as empresas do histórico selecionáveis quando o CRM está fora', async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (useQuery as any).mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: true,
      refetch: vi.fn(),
    });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (useSearchHistory as any).mockReturnValue({
      history: historyFixture,
      addToHistory: vi.fn(),
      removeFromHistory: vi.fn(),
      clearHistory: vi.fn(),
    });

    render(
      <CompanySearchDropdown
        companyId=""
        selectedCompany={null}
        onSelectCompany={vi.fn()}
        onClearCompany={vi.fn()}
      />,
    );

    const input = screen.getByTestId('company-search-input');
    fireEvent.focus(input);

    // O histórico local aparece mesmo sem o CRM responder.
    await waitFor(() => {
      expect(screen.getByTestId('search-history-section')).toBeInTheDocument();
    });

    // Ao buscar, a empresa do histórico continua selecionável (vira opção).
    fireEvent.change(input, { target: { value: 'Alpha' } });
    await waitFor(() => {
      expect(screen.getByTestId('company-option-1')).toBeInTheDocument();
    });
    // Com resultado local disponível o aviso não substitui a lista.
    expect(screen.queryByTestId('company-search-offline')).not.toBeInTheDocument();
  });

  it('o botão "Tentar novamente" dispara o refetch', async () => {
    // `mockResolvedValue` e nao `vi.fn()` seco: o `refetch` do react-query devolve
    // Promise e o botao faz `refetchCompanies().catch(...)` — com undefined o clique
    // estourava um Unhandled Error depois do fim do teste.
    const refetch = vi.fn().mockResolvedValue(undefined);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (useQuery as any).mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: true,
      refetch,
    });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (useSearchHistory as any).mockReturnValue({
      history: historyFixture,
      addToHistory: vi.fn(),
      removeFromHistory: vi.fn(),
      clearHistory: vi.fn(),
    });

    render(
      <CompanySearchDropdown
        companyId=""
        selectedCompany={null}
        onSelectCompany={vi.fn()}
        onClearCompany={vi.fn()}
      />,
    );

    const input = screen.getByTestId('company-search-input');
    fireEvent.focus(input);
    await waitFor(() => expect(screen.getByTestId('search-history-section')).toBeInTheDocument());
    fireEvent.change(input, { target: { value: 'Zeta' } });

    fireEvent.click(await screen.findByTestId('company-search-retry'));

    expect(refetch).toHaveBeenCalledTimes(1);
  });
});
