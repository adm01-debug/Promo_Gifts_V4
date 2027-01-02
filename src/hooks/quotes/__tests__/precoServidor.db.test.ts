/**
 * E102 — tela x banco. Monta o orçamento com as MESMAS funções da tela, salva pela mesma RPC e
 * compara o que foi gravado, centavo por centavo.
 *
 * Só roda com E102_DATABASE_URL apontando para um banco DESCARTÁVEL local (cópia de ensaio):
 *   E102_DATABASE_URL=postgresql://postgres:...@127.0.0.1:PORTA/postgres npx vitest run precoServidor.db
 */
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  buildInsertPayload,
  buildItemsInsertPayload,
  buildPersonalizationsInsertPayload,
  calculateQuoteTotals,
} from '../quoteHelpers';
import type { Quote, QuoteItem } from '../quoteTypes';
import { isEngravingAboveLimit } from '@/lib/quotes/engravingRatio';

const URL_DB = process.env.E102_DATABASE_URL ?? '';
const LOCAL = /@(127\.0\.0\.1|localhost):\d+\//.test(URL_DB);

const RODADA = randomUUID().slice(0, 8);
const ORG = randomUUID();
const VENDEDOR = randomUUID();
const GESTOR = randomUUID();
const OUTRO = randomUUID();
const PRODUTO = randomUUID();
const VARIANTE = randomUUID();
const PRECO_PRODUTO = 33.33;

const lit = (v: unknown) => `'${JSON.stringify(v).replace(/'/g, "''")}'::jsonb`;

function psql(sql: string): string {
  return execFileSync('psql', [URL_DB, '-X', '-q', '-At', '-v', 'ON_ERROR_STOP=1'], {
    input: sql,
    encoding: 'utf8',
    stdio: ['pipe', 'pipe', 'pipe'],
  }).trim();
}

const como = (user: string) =>
  `set role authenticated;
   select set_config('request.jwt.claims', '{"sub":"${user}","role":"authenticated"}', false) \\g /dev/null
   select set_config('request.jwt.claim.sub', '${user}', false), set_config('request.jwt.claim.role', 'authenticated', false) \\g /dev/null
  `;

function tenta(user: string, sql: string): string {
  try {
    psql(como(user) + sql);
    return 'ok';
  } catch (e) {
    return String((e as { stderr?: string }).stderr ?? e).split('\n')[0];
  }
}

const item = (over: Partial<QuoteItem> = {}): QuoteItem =>
  ({
    product_name: 'Item',
    color_name: 'Azul',
    quantity: 1,
    unit_price: 200,
    ...over,
  }) as QuoteItem;

function montar(nome: string, quote: Partial<Quote>, items: QuoteItem[], user: string) {
  const q = {
    client_name: `${nome}-${RODADA}`,
    status: 'draft',
    shipping_type: 'cif',
    ...quote,
  } as Partial<Quote>;
  const tela = calculateQuoteTotals(q, items);
  const payloadItems = buildItemsInsertPayload(items, '').map((row, i) => ({
    ...row,
    personalizations: buildPersonalizationsInsertPayload(items[i].personalizations ?? [], ''),
  }));
  return { tela, quote: buildInsertPayload(q, user, ORG, tela), items: payloadItems };
}

const criar = (user: string, nome: string, q: Partial<Quote>, items: QuoteItem[]) => {
  const m = montar(nome, q, items, user);
  return {
    ...m,
    r: tenta(
      user,
      `select create_quote_transactional(${lit(m.quote)}, ${lit(m.items)}) \\g /dev/null`,
    ),
  };
};

interface Gravado {
  id: string;
  version: number;
  subtotal: number;
  real_subtotal: number;
  discount_amount: number;
  total: number;
  pct: number;
  itens: Array<{ id: string; subtotal: number; variante: string | null }>;
}

const ler = (nome: string): Gravado | null =>
  JSON.parse(
    psql(`select row_to_json(x) from (
      select q.id, q.version, q.subtotal, q.real_subtotal, q.discount_amount, q.total,
             q.real_discount_percent as pct,
             (select coalesce(json_agg(json_build_object('id', i.id, 'subtotal', i.subtotal,
                      'variante', i.product_variant_id) order by i.sort_order, i.id), '[]')
                from quote_items i where i.quote_id = q.id) as itens
        from quotes q where q.client_name = '${nome}-${RODADA}') x`) || 'null',
  ) as Gravado | null;

function conferir(nome: string, tela: ReturnType<typeof calculateQuoteTotals>) {
  const g = ler(nome)!;
  expect({ subtotal: g.subtotal, desconto: g.discount_amount, total: g.total }).toEqual({
    subtotal: tela.subtotal,
    desconto: tela.discountAmount,
    total: tela.total,
  });
  return g;
}

describe.skipIf(!URL_DB)('E102: valor gravado igual ao da tela', () => {
  beforeAll(() => {
    if (!LOCAL) throw new Error('E102_DATABASE_URL precisa ser um banco descartável local');
    const categoria = randomUUID();
    const fornecedor = randomUUID();
    const users = [VENDEDOR, GESTOR, OUTRO];
    psql(`
      ${users.map((u) => `insert into auth.users (id, email) values ('${u}', '${u}@ensaio.invalid');`).join('\n')}
      insert into organizations (id, name, slug) values ('${ORG}', 'Ensaio', 'ensaio-${ORG}');
      ${users.map((u) => `insert into user_organizations (organization_id, user_id) values ('${ORG}', '${u}');`).join('\n')}
      delete from user_roles where user_id in ('${users.join("','")}');
      insert into user_roles (user_id, role) values ('${VENDEDOR}', 'vendedor'), ('${GESTOR}', 'supervisor'), ('${OUTRO}', 'vendedor');
      insert into seller_discount_limits (user_id, max_discount_percent) values ('${VENDEDOR}', 10), ('${OUTRO}', 10)
        on conflict (user_id) do update set max_discount_percent = 10, approval_required_above = null;
      insert into categories (id, name, slug, organization_id) values ('${categoria}', 'Ensaio', 'ensaio-${categoria}', '${ORG}');
      insert into suppliers (id, name, code) values ('${fornecedor}', 'Ensaio', 'E-${fornecedor.slice(0, 8)}');
      insert into products (id, name, sku, sku_promo, category_id, supplier_id, sale_price, is_active)
        values ('${PRODUTO}', 'Caneca', 'E102-${PRODUTO.slice(0, 8)}', 'P-${PRODUTO.slice(0, 8)}', '${categoria}', '${fornecedor}', ${PRECO_PRODUTO}, true);
      insert into product_variants (id, product_id, sku, name, attributes)
        values ('${VARIANTE}', '${PRODUTO}', 'V-${VARIANTE.slice(0, 8)}', 'Azul', '{}');
    `);
  }, 60_000);

  it('sem desconto: 400,00 e 0%', () => {
    const a = criar(VENDEDOR, 'normal', {}, [item(), item()]);
    expect(a.r).toBe('ok');
    expect(conferir('normal', a.tela)).toMatchObject({ subtotal: 400, total: 400, pct: 0 });
  });

  it.each([
    ['percentual', { discount_percentage: 50 }],
    ['reais', { discount_amount: 100 }],
  ])('desconto do item em %s: 300,00 e cabeçalho 25%%', (nome, desconto) => {
    const a = criar(GESTOR, nome, {}, [item(desconto), item()]);
    expect(a.r).toBe('ok');
    const g = conferir(nome, a.tela);
    console.log(nome, JSON.stringify(g));
    expect(g).toMatchObject({ subtotal: 300, real_subtotal: 400, total: 300, pct: 25 });
    expect(a.tela.realDiscountPercent).toBe(25);
  });

  it('centavos com variante: tela = banco, variante mantida ao reabrir e ao salvar de novo', () => {
    const base = { product_id: PRODUTO, product_variant_id: VARIANTE, unit_price: PRECO_PRODUTO };
    const items = [
      item({ ...base, quantity: 7, discount_percentage: 6.5 }),
      item({ ...base, quantity: 13, discount_amount: 1.01 }),
      item({
        ...base,
        quantity: 3,
        discount_percentage: 7.77,
        personalizations: [{ total_cost: 10.15 }] as QuoteItem['personalizations'],
      }),
    ];
    const a = criar(
      VENDEDOR,
      'centavos',
      { discount_percent: 1.15, negotiation_markup_percent: 3.33 },
      items,
    );
    expect(a.r).toBe('ok');
    const g = conferir('centavos', a.tela);
    expect(g.itens.map((i) => i.variante)).toEqual([VARIANTE, VARIANTE, VARIANTE]);
    console.log('centavos', JSON.stringify({ tela: a.tela, banco: g }));

    const reaberto = items.map((linha, i) => ({ ...linha, id: g.itens[i].id, sort_order: i }));
    const m = montar(
      'centavos',
      { discount_percent: 1.15, negotiation_markup_percent: 3.33 },
      reaberto,
      VENDEDOR,
    );
    const payload = buildItemsInsertPayload(reaberto, g.id, { includeIdentity: true }).map(
      (row, i) => ({
        ...row,
        personalizations: m.items[i].personalizations,
      }),
    );
    for (let n = 0; n < 2; n += 1) {
      const versao = ler('centavos')!.version;
      expect(
        tenta(
          VENDEDOR,
          `select update_quote_transactional('${g.id}', ${lit(m.quote)}, ${lit(payload)}, ${versao}) \\g /dev/null`,
        ),
      ).toBe('ok');
      const depois = conferir('centavos', a.tela);
      expect(depois.itens).toEqual(g.itens);
    }
  });

  it('150 orçamentos sorteados (markup, frete, descontos): nenhum centavo de diferença', () => {
    let semente = 102;
    const rand = (max: number) => {
      semente = (semente * 48271) % 2147483647;
      return semente % max;
    };
    const casos = Array.from({ length: 150 }, (_, n) => {
      const items = Array.from({ length: 1 + rand(4) }, () =>
        item({
          quantity: 1 + rand(400),
          unit_price: (1 + rand(99_999)) / 100,
          ...(rand(2)
            ? { discount_percentage: (1 + rand(2000)) / 100 }
            : { discount_amount: rand(500) / 100 }),
        }),
      );
      const q: Partial<Quote> = {
        negotiation_markup_percent: rand(2) ? rand(3000) / 100 : 0,
        discount_percent: rand(2) ? (1 + rand(900)) / 100 : 0,
        shipping_type: rand(2) ? 'fob_pre' : 'cif',
        shipping_cost: rand(10_000) / 100,
      };
      return { nome: `sorteio-${n}`, ...montar(`sorteio-${n}`, q, items, GESTOR) };
    });
    psql(
      como(GESTOR) +
        casos
          .map(
            (c) =>
              `select create_quote_transactional(${lit(c.quote)}, ${lit(c.items)}) \\g /dev/null`,
          )
          .join('\n'),
    );
    const diferentes = casos.filter((c) => {
      const g = ler(c.nome)!;
      return (
        g.subtotal !== c.tela.subtotal ||
        g.discount_amount !== c.tela.discountAmount ||
        g.total !== c.tela.total
      );
    });
    console.log(`sorteio: ${casos.length - diferentes.length}/${casos.length} iguais`);
    expect(diferentes.map((c) => ({ tela: c.tela, banco: ler(c.nome) }))).toEqual([]);
  }, 120_000);

  it('vendedor com limite 10%: 10,00% passa; 10,01% é recusado; com pedido fica pendente', () => {
    const ok = criar(VENDEDOR, 'limite-10', {}, [item({ discount_percentage: 10 })]);
    const nao = criar(VENDEDOR, 'limite-1001', {}, [item({ discount_percentage: 10.01 })]);
    console.log('limite 10,00 =', ok.r, '| 10,01 =', nao.r);
    expect(ok.r).toBe('ok');
    expect(nao.r).toMatch(/10\.01 por cento acima do seu limite/);
    expect(ler('limite-1001')).toBeNull();

    const m = montar(
      'pedido',
      { status: 'pending_approval' },
      [item({ discount_percentage: 10.01 })],
      VENDEDOR,
    );
    expect(
      tenta(
        VENDEDOR,
        `select create_quote_with_discount_approval_transactional(${lit(m.quote)}, ${lit(m.items)}, 'ensaio') \\g /dev/null`,
      ),
    ).toBe('ok');
    const g = ler('pedido')!;
    expect(psql(`select status from quotes where id = '${g.id}'`)).toBe('pending_approval');

    // item alterado depois do pedido: não aprova com o total velho
    psql(`update quote_items set quantity = 2 where quote_id = '${g.id}'`);
    const pedido = psql(`select id from discount_approval_requests where quote_id = '${g.id}'`);
    const versao = psql(`select version from discount_approval_requests where id = '${pedido}'`);
    const aprovar = tenta(
      GESTOR,
      `select respond_discount_approval_transactional('${pedido}', true, 'ensaio', ${versao}) \\g /dev/null`,
    );
    console.log('aprovar com item alterado =', aprovar);
    expect(aprovar).not.toBe('ok');
  });

  it('E745: item com o aviso de gravação acima de 50% salva com os mesmos valores', () => {
    const linha = item({
      personalizations: [{ total_cost: 150 }] as QuoteItem['personalizations'],
    });
    expect(isEngravingAboveLimit(linha)).toBe(true);
    const a = criar(VENDEDOR, 'gravacao-acima', {}, [linha]);
    expect(a.r).toBe('ok');
    const g = conferir('gravacao-acima', a.tela);
    expect(g).toMatchObject({ subtotal: 350, total: 350 });
    const gravada = psql(
      `select sum(total_cost) from quote_item_personalizations where quote_item_id = '${g.itens[0].id}'`,
    );
    expect(Number(gravada)).toBe(150);
  });

  it('desconto negativo ou maior que a linha não gera total negativo', () => {
    const a = criar(GESTOR, 'erro', {}, [
      item({ discount_amount: 999 }),
      item({ discount_percentage: -5 }),
    ]);
    expect(a.r).toBe('ok');
    expect(conferir('erro', a.tela)).toMatchObject({ subtotal: 200, total: 200 });
  });

  it('orçamento sem itens: 0,00 sem divisão por zero', () => {
    const a = criar(VENDEDOR, 'vazio', {}, []);
    expect(a.r).toBe('ok');
    expect(conferir('vazio', a.tela)).toMatchObject({ subtotal: 0, total: 0, pct: 0 });
  });

  it('outro vendedor não altera o orçamento', () => {
    const antes = ler('normal')!;
    tenta(OUTRO, `update quote_items set quantity = 9 where quote_id = '${antes.id}'`);
    const r = tenta(
      OUTRO,
      `select update_quote_transactional('${antes.id}', '{}'::jsonb, '[]'::jsonb, ${antes.version}) \\g /dev/null`,
    );
    console.log('sem permissão =', r);
    expect(r).not.toBe('ok');
    expect(ler('normal')).toEqual(antes);
  });

  it('duas sessões alterando itens do mesmo orçamento: total = soma das linhas', async () => {
    const a = criar(GESTOR, 'concorrente', {}, [item(), item()]);
    expect(a.r).toBe('ok');
    const [x, y] = ler('concorrente')!.itens;
    const { spawn } = await import('node:child_process');
    const sessao = (id: string) =>
      new Promise<number | null>((fim) => {
        const p = spawn('psql', [URL_DB, '-X', '-q', '-v', 'ON_ERROR_STOP=1']);
        p.on('close', fim);
        p.stdin.end(
          `begin; update quote_items set quantity = 3 where id = '${id}'; select pg_sleep(1) \\g /dev/null\ncommit;`,
        );
      });
    expect(await Promise.all([sessao(x.id), sessao(y.id)])).toEqual([0, 0]);
    const g = ler('concorrente')!;
    console.log(
      'concorrente',
      g.total,
      g.itens.map((i) => i.subtotal),
    );
    expect(g.total).toBe(g.itens.reduce((s, i) => s + i.subtotal, 0));
  }, 30_000);

  it('item passa do orçamento A para o B: A e B recalculados', () => {
    const a = criar(GESTOR, 'troca-a', {}, [item(), item()]);
    const b = criar(GESTOR, 'troca-b', {}, [item()]);
    expect([a.r, b.r]).toEqual(['ok', 'ok']);
    const movido = ler('troca-a')!.itens[0].id;
    psql(
      `${como(GESTOR)} update quote_items set quote_id = '${ler('troca-b')!.id}' where id = '${movido}'`,
    );
    expect([ler('troca-a')!.total, ler('troca-b')!.total]).toEqual([200, 400]);
  });
});
