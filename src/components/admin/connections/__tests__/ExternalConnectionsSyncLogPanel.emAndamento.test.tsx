import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ExternalConnectionsSyncLogPanel } from '../ExternalConnectionsSyncLogPanel';

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => ({
      select: () => ({
        order: () => ({
          limit: async () => ({
            data: [
              {
                id: '1',
                started_at: '2026-12-28T10:00:00Z',
                connection_name: 'Conexão A',
                sync_type: 'rotate',
                records_processed: 0,
                records_failed: 0,
                status: 'running',
              },
            ],
            error: null,
          }),
        }),
      }),
    }),
  },
}));

describe('auditoria de sync', () => {
  it('execução em andamento não aparece como última falha', async () => {
    render(<ExternalConnectionsSyncLogPanel />);

    const titulo = await screen.findByText('Última falha');
    expect(titulo.parentElement?.textContent).toContain('Nenhuma');
  });
});
