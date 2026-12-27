import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { toast } from 'sonner';
import { useKitTemplateMode } from '../useKitTemplateMode';

const h = vi.hoisted(() => ({
  auth: { isSupervisorOrAbove: true },
  from: vi.fn(),
  row: vi.fn(),
}));

vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => h.auth }));
vi.mock('sonner', () => ({ toast: { error: vi.fn() } }));
vi.mock('@/lib/logger', () => ({ logger: { warn: vi.fn() } }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (table: string) => {
      h.from(table);
      return { select: () => ({ eq: () => ({ maybeSingle: h.row }) }) };
    },
  },
}));

const template = {
  id: 'tpl-1',
  name: 'Boas-vindas',
  color: '#112233',
  icon: 'Gift',
  tag: null,
  description: 'Kit de entrada',
  box_data: null,
  items_data: [],
  personalization_data: {},
};

describe('useKitTemplateMode', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    h.auth.isSupervisorOrAbove = true;
    h.row.mockResolvedValue({ data: template, error: null });
  });

  it('carrega o modelo para quem pode editar e só então libera a atualização', async () => {
    const onLoad = vi.fn();
    const { result } = renderHook(() => useKitTemplateMode('tpl-1', onLoad));
    expect(result.current.templateId).toBeUndefined();
    expect(result.current.isLoadingTemplate).toBe(true);

    await waitFor(() => expect(result.current.templateId).toBe('tpl-1'));
    expect(result.current.isLoadingTemplate).toBe(false);
    expect(h.from).toHaveBeenCalledWith('kit_templates');
    expect(onLoad).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Boas-vindas',
        identity: expect.objectContaining({ color: '#112233', icon: 'Gift' }),
      }),
    );
  });

  it('quem não edita modelos não consulta nem entra no modo modelo', () => {
    h.auth.isSupervisorOrAbove = false;
    const { result } = renderHook(() => useKitTemplateMode('tpl-1', vi.fn()));
    expect(result.current).toEqual({ templateId: undefined, isLoadingTemplate: false });
    expect(h.from).not.toHaveBeenCalled();
  });

  it('modelo que não abre avisa e não libera a atualização', async () => {
    h.row.mockResolvedValue({ data: null, error: null });
    const onLoad = vi.fn();
    const { result } = renderHook(() => useKitTemplateMode('tpl-x', onLoad));
    await waitFor(() => expect(result.current.isLoadingTemplate).toBe(false));
    expect(result.current.templateId).toBeUndefined();
    expect(onLoad).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalled();
  });
});
