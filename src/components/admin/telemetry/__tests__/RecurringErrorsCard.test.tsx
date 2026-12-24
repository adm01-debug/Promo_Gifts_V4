/**
 * RecurringErrorsCard + useRecurringErrors (/admin/telemetria): lista, vazio, erro 42501, limiar,
 * guard de papel e validação da forma do RPC admin_recurring_errors_last_hour.
 */
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RecurringErrorsCard } from '../RecurringErrorsCard';
import {
  normalizeMinOccurrences,
  parseRecurringErrors,
} from '@/pages/admin/telemetry/useRecurringErrors';

const untypedRpc = vi.fn();
vi.mock('@/lib/supabase-untyped', () => ({
  untypedRpc: (...args: unknown[]) => untypedRpc(...args),
}));

const auth = { rolesLoaded: true, isAdmin: true };
vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => auth,
}));

function renderCard() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <RecurringErrorsCard />
    </QueryClientProvider>,
  );
}

const ROW = {
  source: 'query_telemetry',
  message: 'permission denied for table x',
  occurrences: 250,
  first_seen: '2026-12-09T10:00:00Z',
  last_seen: '2026-12-09T10:30:00Z',
};

describe('RecurringErrorsCard', () => {
  beforeEach(() => {
    untypedRpc.mockReset();
    auth.rolesLoaded = true;
    auth.isAdmin = true;
  });

  it('lista os erros recorrentes com origem, mensagem e ocorrências', async () => {
    untypedRpc.mockResolvedValue({
      data: [
        ROW,
        { ...ROW, source: 'frontend_telemetry', message: 'Loop no render', occurrences: '130' },
      ],
      error: null,
    });
    renderCard();

    expect(await screen.findByText('permission denied for table x')).toBeInTheDocument();
    expect(screen.getByText('Loop no render')).toBeInTheDocument();
    expect(screen.getByText('250')).toBeInTheDocument();
    expect(screen.getByText('130')).toBeInTheDocument();
    expect(screen.getByText('Query')).toBeInTheDocument();
    expect(screen.getByText('Front-end')).toBeInTheDocument();
    expect(untypedRpc).toHaveBeenCalledWith('admin_recurring_errors_last_hour', {
      _min_occurrences: 100,
    });
  });

  it('mostra o estado vazio quando nada passa do limiar', async () => {
    untypedRpc.mockResolvedValue({ data: [], error: null });
    renderCard();

    expect(await screen.findByText(/Nenhum erro recorrente na última hora/)).toBeInTheDocument();
  });

  it('mostra erro 42501 com botão para tentar de novo', async () => {
    untypedRpc.mockResolvedValue({
      data: null,
      error: { message: 'forbidden: requer papel admin', code: '42501' },
    });
    renderCard();

    expect(await screen.findByRole('alert')).toHaveTextContent('forbidden: requer papel admin');
    expect(screen.getByRole('button', { name: 'Tentar de novo' })).toBeInTheDocument();
  });

  it('aplica o limiar digitado (mínimo 1) e refaz a consulta', async () => {
    untypedRpc.mockResolvedValue({ data: [], error: null });
    renderCard();
    await screen.findByText(/Nenhum erro recorrente/);

    const field = screen.getByLabelText('Mais de');
    await userEvent.clear(field);
    await userEvent.type(field, '0');
    await userEvent.tab();

    await screen.findByText(/limiar: mais de 1 ocorrências/);
    expect(untypedRpc).toHaveBeenLastCalledWith('admin_recurring_errors_last_hour', {
      _min_occurrences: 1,
    });
  });

  it('não consulta o banco enquanto o papel não for admin', () => {
    auth.isAdmin = false;
    renderCard();

    expect(screen.getByText('Erros recorrentes na última hora')).toBeInTheDocument();
    expect(untypedRpc).not.toHaveBeenCalled();
  });
});

describe('parseRecurringErrors / normalizeMinOccurrences', () => {
  it('rejeita payload fora do contrato e aceita null como vazio', () => {
    expect(parseRecurringErrors(null)).toEqual([]);
    expect(() => parseRecurringErrors({ a: 1 })).toThrow('Resposta inesperada');
    expect(() => parseRecurringErrors([{ ...ROW, source: 'outro' }])).toThrow(
      'Resposta inesperada',
    );
  });

  it('converte occurrences (bigint como string) para number', () => {
    expect(parseRecurringErrors([{ ...ROW, occurrences: '777' }])[0].occurrences).toBe(777);
  });

  it('limiar nunca fica abaixo de 1 e valor inválido volta ao padrão 100', () => {
    expect(normalizeMinOccurrences(0)).toBe(1);
    expect(normalizeMinOccurrences(-5)).toBe(1);
    expect(normalizeMinOccurrences(12.9)).toBe(12);
    expect(normalizeMinOccurrences(Number.NaN)).toBe(100);
  });
});
