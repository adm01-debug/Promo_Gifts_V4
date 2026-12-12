import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  rpc: vi.fn(),
  auth: { rolesLoaded: true, isAdmin: true, isDev: false },
}));

vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => h.auth }));
vi.mock('@/components/seo/PageSEO', () => ({ PageSEO: () => null }));
vi.mock('@/lib/supabase-untyped', () => ({
  untypedRpc: (fn: string) => h.rpc(fn),
}));

import AdminDiagnosticosPage from '../AdminDiagnosticosPage';

function montar() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(
    <QueryClientProvider client={client}>
      <AdminDiagnosticosPage />
    </QueryClientProvider>,
  );
}

describe('AdminDiagnosticosPage', () => {
  beforeEach(() => {
    h.rpc.mockReset();
    h.auth = { rolesLoaded: true, isAdmin: true, isDev: false };
  });

  it('não consulta nada ao abrir a tela e mostra os três grupos', () => {
    montar();
    expect(h.rpc).not.toHaveBeenCalled();
    expect(screen.getByTestId('diagnostico-fn_categories_health_check')).toBeInTheDocument();
    for (const grupo of [
      'Qualidade do catálogo',
      'Infraestrutura e pipeline',
      'Segurança e permissões',
    ]) {
      expect(screen.getByRole('heading', { name: grupo, level: 2 })).toBeInTheDocument();
    }
  });

  it('consulta só o diagnóstico clicado e mostra a tabela', async () => {
    h.rpc.mockResolvedValue({
      data: [{ check_name: 'órfãs', result: 'FAIL', details: '3 categorias' }],
      error: null,
    });
    montar();
    fireEvent.click(screen.getByTestId('rodar-fn_categories_health_check'));

    await waitFor(() =>
      expect(screen.getAllByTestId('linha-fn_categories_health_check')).toHaveLength(1),
    );
    expect(h.rpc).toHaveBeenCalledTimes(1);
    expect(h.rpc).toHaveBeenCalledWith('fn_categories_health_check');
    expect(screen.getByText('3 categorias')).toBeInTheDocument();
    expect(screen.getByText('FAIL')).toBeInTheDocument();
  });

  it('tabela vazia significa nada apontado', async () => {
    h.rpc.mockResolvedValue({ data: [], error: null });
    montar();
    fireEvent.click(screen.getByTestId('rodar-fn_color_health_full'));
    expect(await screen.findByText(/Nada apontado/)).toBeInTheDocument();
  });

  it('erro do banco fica no cartão, sem derrubar a tela', async () => {
    h.rpc.mockResolvedValue({ data: null, error: { message: 'permission denied' } });
    montar();
    fireEvent.click(screen.getByTestId('rodar-audit_security_definer_acl'));
    expect(await screen.findByTestId('erro-audit_security_definer_acl')).toHaveTextContent(
      'permission denied',
    );
    expect(screen.getByTestId('diagnostico-rls_matrix_export')).toBeInTheDocument();
    expect(h.rpc).toHaveBeenCalledTimes(1);
  });

  it('diagnóstico de dev não aparece para admin comum', () => {
    montar();
    expect(screen.getByTestId('diagnostico-fn_index_usage_report')).toBeInTheDocument();
    expect(screen.queryByTestId('diagnostico-fn_dev_medallion_health')).not.toBeInTheDocument();
  });

  it('diagnóstico de dev aparece para dev', () => {
    h.auth = { rolesLoaded: true, isAdmin: true, isDev: true };
    montar();
    expect(screen.getByTestId('diagnostico-fn_dev_medallion_health')).toBeInTheDocument();
  });

  it('quem não é admin não dispara consulta', () => {
    h.auth = { rolesLoaded: true, isAdmin: false, isDev: false };
    montar();
    fireEvent.click(screen.getByTestId('rodar-fn_categories_health_check'));
    expect(h.rpc).not.toHaveBeenCalled();
  });
});
