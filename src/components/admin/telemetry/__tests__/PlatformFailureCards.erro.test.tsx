import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PlatformFailureCards } from '../PlatformFailureCards';

const refetch = vi.fn().mockResolvedValue(undefined);
vi.mock('@/pages/admin/telemetry/usePlatformFailureMetrics', () => ({
  usePlatformFailureMetrics: () => ({
    data: undefined,
    isLoading: false,
    isError: true,
    refetch,
  }),
}));

describe('PlatformFailureCards', () => {
  it('falha de consulta mostra erro e tenta de novo, sem carregar para sempre', () => {
    render(<PlatformFailureCards />);

    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));

    expect(screen.getByRole('alert').textContent).toContain('Não foi possível carregar');
    expect(refetch).toHaveBeenCalled();
  });
});
