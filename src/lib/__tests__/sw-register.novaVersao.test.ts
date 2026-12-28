import { toast } from 'sonner';
import { describe, expect, it, vi } from 'vitest';
import { avisarNovaVersao } from '../sw-register';

vi.mock('sonner', () => ({ toast: vi.fn() }));

describe('aviso de nova versão', () => {
  it('oferece o botão Atualizar sem recarregar sozinho', () => {
    avisarNovaVersao();

    expect(toast).toHaveBeenCalledWith(
      'Nova versão disponível',
      expect.objectContaining({ action: expect.objectContaining({ label: 'Atualizar' }) }),
    );
  });
});
