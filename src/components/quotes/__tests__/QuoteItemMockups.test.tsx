import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const mockQuery = vi.hoisted(() => ({
  data: undefined as unknown,
  isPending: false,
  isError: false,
  isFetching: false,
  refetch: vi.fn(),
}));

vi.mock('@/hooks/mockup/useClientMockups', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...(actual as Record<string, unknown>),
    useClientMockups: () => mockQuery,
  };
});

import { QuoteItemMockups } from '@/components/quotes/QuoteItemMockups';

const mockup = (id: string, path: string | null) => ({
  id,
  productName: `Caneca ${id}`,
  techniqueName: 'Laser',
  createdAt: '2026-12-01T10:00:00.000Z',
  path,
  thumbnailUrl: path ? `https://signed/${path}` : 'https://external/x.png',
});

describe('QuoteItemMockups — anexar mockups ao item do orçamento', () => {
  beforeEach(() => {
    mockQuery.data = undefined;
    mockQuery.isPending = false;
    mockQuery.isError = false;
    mockQuery.isFetching = false;
    mockQuery.refetch.mockClear();
  });

  it('não consulta nem lista sem cliente selecionado', async () => {
    const onChange = vi.fn();
    render(<QuoteItemMockups clientId="" attachedPaths={[]} onChange={onChange} />);
    await userEvent.click(screen.getByTestId('quote-item-attach-mockups'));
    expect(screen.getByTestId('quote-mockups-no-client')).toBeInTheDocument();
  });

  it('mostra esqueleto enquanto carrega', async () => {
    mockQuery.isPending = true;
    render(<QuoteItemMockups clientId="c1" attachedPaths={[]} onChange={vi.fn()} />);
    await userEvent.click(screen.getByTestId('quote-item-attach-mockups'));
    expect(screen.getByRole('status', { name: /carregando mockups/i })).toBeInTheDocument();
  });

  it('mostra erro com repetição', async () => {
    mockQuery.isError = true;
    render(<QuoteItemMockups clientId="c1" attachedPaths={[]} onChange={vi.fn()} />);
    await userEvent.click(screen.getByTestId('quote-item-attach-mockups'));
    expect(screen.getByTestId('quote-mockups-error')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /tentar novamente/i }));
    expect(mockQuery.refetch).toHaveBeenCalledTimes(1);
  });

  it('mostra vazio quando o cliente não tem mockup', async () => {
    mockQuery.data = [];
    render(<QuoteItemMockups clientId="c1" attachedPaths={[]} onChange={vi.fn()} />);
    await userEvent.click(screen.getByTestId('quote-item-attach-mockups'));
    expect(screen.getByTestId('quote-mockups-empty')).toBeInTheDocument();
  });

  it('grava o CAMINHO no bucket, não a URL assinada', async () => {
    mockQuery.data = [mockup('m1', 'clients/c1/m1.png')];
    const onChange = vi.fn();
    render(<QuoteItemMockups clientId="c1" attachedPaths={[]} onChange={onChange} />);
    await userEvent.click(screen.getByTestId('quote-item-attach-mockups'));
    await userEvent.click(screen.getByTestId('quote-mockup-option-m1'));
    await userEvent.click(screen.getByTestId('quote-mockup-picker-confirm'));
    expect(onChange).toHaveBeenCalledWith(['clients/c1/m1.png']);
  });

  it('soma aos já anexados sem duplicar e permite escolher vários', async () => {
    mockQuery.data = [mockup('m1', 'clients/c1/m1.png'), mockup('m2', 'clients/c1/m2.png')];
    const onChange = vi.fn();
    render(
      <QuoteItemMockups
        clientId="c1"
        attachedPaths={['clients/c1/m1.png']}
        onChange={onChange}
      />,
    );
    await userEvent.click(screen.getByTestId('quote-item-attach-mockups'));
    await userEvent.click(screen.getByTestId('quote-mockup-option-m1'));
    await userEvent.click(screen.getByTestId('quote-mockup-option-m2'));
    await userEvent.click(screen.getByTestId('quote-mockup-picker-confirm'));
    expect(onChange).toHaveBeenCalledWith(['clients/c1/m1.png', 'clients/c1/m2.png']);
  });

  it('não habilita confirmar sem seleção', async () => {
    mockQuery.data = [mockup('m1', 'clients/c1/m1.png')];
    render(<QuoteItemMockups clientId="c1" attachedPaths={[]} onChange={vi.fn()} />);
    await userEvent.click(screen.getByTestId('quote-item-attach-mockups'));
    expect(screen.getByTestId('quote-mockup-picker-confirm')).toBeDisabled();
  });

  it('lista os anexados pelo nome do arquivo e remove um', async () => {
    const onChange = vi.fn();
    render(
      <QuoteItemMockups
        clientId="c1"
        attachedPaths={['clients/c1/arte-frontal.png', 'clients/c1/arte-costas.png']}
        onChange={onChange}
      />,
    );
    expect(screen.getByText('arte-frontal.png')).toBeInTheDocument();
    await userEvent.click(screen.getByTestId('quote-item-mockup-remove-arte-frontal.png'));
    expect(onChange).toHaveBeenCalledWith(['clients/c1/arte-costas.png']);
  });

  it('desabilita mockup sem caminho no bucket (arquivo externo)', async () => {
    mockQuery.data = [mockup('m9', null)];
    render(<QuoteItemMockups clientId="c1" attachedPaths={[]} onChange={vi.fn()} />);
    await userEvent.click(screen.getByTestId('quote-item-attach-mockups'));
    expect(screen.queryByTestId('quote-mockup-option-m9')).not.toBeInTheDocument();
    expect(screen.getByText('arquivo externo')).toBeInTheDocument();
  });

  it('deduplica anexados repetidos na exibição', () => {
    render(
      <QuoteItemMockups
        clientId="c1"
        attachedPaths={['a.png', 'a.png']}
        onChange={vi.fn()}
      />,
    );
    expect(screen.getAllByText('a.png')).toHaveLength(1);
    expect(screen.getByText('1')).toBeInTheDocument();
  });

  it('desabilita o botão quando o handler não existe', () => {
    render(<QuoteItemMockups clientId="c1" attachedPaths={[]} onChange={vi.fn()} disabled />);
    expect(screen.getByTestId('quote-item-attach-mockups')).toBeDisabled();
  });
});
