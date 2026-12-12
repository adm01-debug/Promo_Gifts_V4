import { describe, it, expect } from 'vitest';
import { listFailedBatchLabels, summarizeBatchOutcome } from '../batch-outcome';

const labels = ['Escritório', 'Evento', 'Loja'];

describe('summarizeBatchOutcome', () => {
  it('reporta sucesso com o placar quando todas as variações saem', () => {
    const toast = summarizeBatchOutcome(
      labels,
      labels.map(() => ({ ok: true })),
    );
    expect(toast.kind).toBe('success');
    expect(toast.message).toBe('Fila de variações concluída: 3 de 3 geradas');
  });

  it('não anuncia conclusão quando 100% falham', () => {
    const toast = summarizeBatchOutcome(
      labels,
      labels.map(() => ({ ok: false, error: 'timeout na edge' })),
    );
    expect(toast.kind).toBe('error');
    expect(toast.message).toBe('Nenhuma das 3 variações foi gerada');
    expect(toast.description).toBe('timeout na edge');
  });

  it('mostra placar parcial e nomeia as variações sem imagem', () => {
    const toast = summarizeBatchOutcome(labels, [
      { ok: true },
      { ok: false, error: 'sem logo' },
      { ok: true },
    ]);
    expect(toast.kind).toBe('warning');
    expect(toast.message).toBe('2 de 3 variações geradas');
    expect(toast.description).toContain('Sem imagem: Evento');
    expect(toast.description).toContain('Último erro: sem logo');
  });

  it('trata resultado ausente (geração bloqueada) como falha', () => {
    const results = [undefined, { ok: true }, undefined];
    expect(listFailedBatchLabels(labels, results)).toEqual(['Escritório', 'Loja']);
    const toast = summarizeBatchOutcome(labels, results);
    expect(toast.kind).toBe('warning');
    expect(toast.message).toBe('1 de 3 variações geradas');
  });

  it('avisa fila vazia sem chamar API', () => {
    const toast = summarizeBatchOutcome([], []);
    expect(toast.kind).toBe('warning');
    expect(toast.message).toBe('Fila de variações vazia');
  });
});
