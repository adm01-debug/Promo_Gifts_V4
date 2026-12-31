import { describe, expect, it } from 'vitest';
import { mutationError } from '@/services/magazineService.errors';

const MENSAGEM_DE_CONFLITO = 'alterada em outra sess?o';

describe('mutationError - conflito de versao da revista', () => {
  it('codigo antigo (40001) pede recarregar', () => {
    const erro = mutationError('salvar', { code: '40001', message: 'could not serialize' });
    expect(erro.message).toContain(MENSAGEM_DE_CONFLITO);
    expect(erro.code).toBe('40001');
  });

  it('codigo devolvido pelo banco desde a migration 20270103205700 (PT409) pede recarregar', () => {
    const erro = mutationError('salvar', { code: 'PT409', message: 'could not serialize' });
    expect(erro.message).toContain(MENSAGEM_DE_CONFLITO);
    expect(erro.code).toBe('PT409');
  });

  it('outro erro mantem a mensagem da operacao', () => {
    const erro = mutationError('publicar', { code: '23514', message: 'revista sem pagina' });
    expect(erro.message).toBe('N?o foi poss?vel publicar: revista sem pagina');
  });
});
