import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { collectCategoryNames, resolveCategoryId } from './resolve-category.ts';

const CANECAS = '11111111-1111-1111-1111-111111111111';
const CAMISAS = '22222222-2222-2222-2222-222222222222';
const LEGADO = '33333333-3333-3333-3333-333333333333';

const maps = {
  byAlias: new Map([['Canecas Personalizadas', CANECAS]]),
  byName: new Map([
    ['Canecas', CANECAS],
    ['Camisas', CAMISAS],
  ]),
  byLegacyId: new Map([[42, LEGADO]]),
};

Deno.test('alias tem prioridade sobre nome e sobre id legado', () => {
  assertEquals(
    resolveCategoryId(
      { category_name: 'Canecas Personalizadas', category_id: 42 },
      maps,
    ),
    CANECAS,
  );
});

Deno.test('resolve por nome quando n\u00e3o h\u00e1 alias', () => {
  assertEquals(resolveCategoryId({ category_name: 'Camisas' }, maps), CAMISAS);
});

Deno.test('subcategory \u00e9 usada quando category_name n\u00e3o casa', () => {
  assertEquals(
    resolveCategoryId({ category_name: 'Inexistente', subcategory: 'Camisas' }, maps),
    CAMISAS,
  );
});

Deno.test('nome com espa\u00e7os nas bordas ainda casa', () => {
  assertEquals(resolveCategoryId({ category_name: '  Camisas  ' }, maps), CAMISAS);
});

Deno.test('id num\u00e9rico legado continua resolvendo como \u00faltimo recurso', () => {
  assertEquals(resolveCategoryId({ category_id: 42 }, maps), LEGADO);
});

Deno.test('nome desconhecido cai para o id legado', () => {
  assertEquals(
    resolveCategoryId({ category_name: 'Nova Categoria', category_id: 42 }, maps),
    LEGADO,
  );
});

Deno.test('sem nome e sem id resolvido devolve null', () => {
  assertEquals(resolveCategoryId({}, maps), null);
  assertEquals(resolveCategoryId({ category_name: '   ' }, maps), null);
  assertEquals(resolveCategoryId({ category_id: 999 }, maps), null);
});

Deno.test('category_id como texto n\u00e3o \u00e9 aceito (s\u00f3 n\u00famero)', () => {
  assertEquals(resolveCategoryId({ category_id: '42' }, maps), null);
});

Deno.test('collectCategoryNames deduplica e normaliza espa\u00e7os', () => {
  assertEquals(
    collectCategoryNames([
      { category_name: 'Camisas', subcategory: 'Canecas' },
      { category_name: ' Camisas ', subcategory: '' },
      { category_name: '   ', category_id: 42 },
      {},
    ]).sort(),
    ['Camisas', 'Canecas'],
  );
});
