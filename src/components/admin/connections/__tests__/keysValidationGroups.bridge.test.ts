import { describe, it, expect } from 'vitest';
import { FEATURE_GROUPS } from '../keysValidationGroups';

describe('telas de diagnóstico e a ponte desligada', () => {
  it('nenhum grupo de chaves apresenta o external-db-bridge como fonte', () => {
    expect(JSON.stringify(FEATURE_GROUPS.map(({ Icon: _icon, ...group }) => group))).not.toContain(
      'external-db-bridge',
    );
  });

  it('o banco antigo não aparece como bloqueador do catálogo', () => {
    const legado = FEATURE_GROUPS.find((group) => group.id === 'catalog');

    expect(legado?.keys.some((key) => key.severity === 'required')).toBe(false);
  });
});
