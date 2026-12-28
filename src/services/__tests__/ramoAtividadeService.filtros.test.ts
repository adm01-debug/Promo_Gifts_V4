import { describe, expect, it, vi } from 'vitest';
import { ramoAtividadeService } from '../ramoAtividadeService';

describe('ramos para os filtros do catálogo', () => {
  it('pedem só ramos e segmentos ativos', async () => {
    const ramos = vi
      .spyOn(ramoAtividadeService, 'getRamos')
      .mockResolvedValue({ ramos: [], count: 0 });
    const segmentos = vi
      .spyOn(ramoAtividadeService, 'getSegmentos')
      .mockResolvedValue({ segmentos: [], count: 0 });

    await ramoAtividadeService.getRamosComEstatisticas();

    expect(ramos).toHaveBeenCalledWith(true);
    expect(segmentos).toHaveBeenCalledWith(true);
  });
});
