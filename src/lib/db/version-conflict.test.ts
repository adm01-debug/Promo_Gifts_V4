import { describe, expect, it } from 'vitest';
import { isVersionConflict } from './version-conflict';

describe('isVersionConflict', () => {
  it.each(['PT409', '40001'])('reconhece %s, o código novo e o antigo', (code) =>
    expect(isVersionConflict({ code })).toBe(true),
  );
  it.each([{ code: '23514' }, { code: 409 }, {}, null, undefined, 'PT409'])(
    'não confunde %o',
    (erro) => expect(isVersionConflict(erro)).toBe(false),
  );
});
