import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

/**
 * Anexo A linha 11 da revalidacao de 2026-12-05: webhooks automaticos de
 * orcamento/pedido/desconto nunca disparavam.
 *
 * `dispatch_quote_webhook_event()` passou por tres versoes:
 *
 *  - 20260419130037 so tratava `quotes` e gravava em `webhook_outbox`;
 *  - 20260514112149 passou a tratar `quotes`, `orders` e
 *    `discount_approval_requests` e a checar `outbound_webhooks.events`, mas
 *    chamava `http_post` sincrono dentro da trigger;
 *  - a de 19/04 acabou sendo reaplicada depois e producao ficou de novo so com
 *    `quotes`, sem trigger nenhuma em `orders` e `discount_approval_requests`.
 *
 * A migration 20261223150000 reinstala o corpo multi-tabela gravando em
 * `webhook_outbox` (entrega assincrona por `webhook-dispatcher`, fora da
 * transacao do pedido) e liga as tres triggers. Este teste protege os dois
 * pontos que se perdem em silencio: alguem reintroduzir `http_post` sincrono e
 * alguem remover uma das tres triggers.
 *
 * O caso "ultima definicao vence" existe porque a funcao e reescrita em varias
 * migrations: bastaria uma migration nova com o corpo antigo para apagar
 * pedido/desconto de novo, como ja aconteceu uma vez.
 */
const MIGRATIONS = path.resolve(import.meta.dirname, '../../supabase/migrations');
const ALVO = '20261224231000_webhooks_quote_order_discount.sql';
const MIG = readFileSync(path.join(MIGRATIONS, ALVO), 'utf8');

const TABELAS = [
  ['quotes', 'trg_dispatch_quote_webhook_event'],
  ['orders', 'trg_dispatch_order_webhook_event'],
  ['discount_approval_requests', 'trg_dispatch_discount_webhook_event'],
] as const;

describe('webhooks de saida: orcamento, pedido e desconto (anexo A linha 11)', () => {
  it.each(TABELAS)('a migration liga a trigger de %s', (tabela, trigger) => {
    expect(MIG).toMatch(
      new RegExp(
        `CREATE TRIGGER ${trigger}\\s+AFTER INSERT OR UPDATE OF status ON public\\.${tabela}`,
        'i',
      ),
    );
    expect(MIG).toMatch(new RegExp(`DROP TRIGGER IF EXISTS ${trigger} ON public\\.${tabela}`, 'i'));
  });

  it.each(TABELAS)('o corpo da funcao trata a tabela %s', (tabela) => {
    expect(MIG).toContain(`TG_TABLE_NAME = '${tabela}'`);
  });

  it('evento sem webhook inscrito em outbound_webhooks nao vai para a outbox', () => {
    expect(MIG).toMatch(/SELECT 1 FROM public\.outbound_webhooks\s+WHERE active = true AND _event = ANY \(events\)/i);
  });

  it('grava em webhook_outbox em vez de chamar http_post dentro da transacao', () => {
    expect(MIG).toMatch(/INSERT INTO public\.webhook_outbox/);
    expect(MIG).not.toMatch(/http_post\s*\(/i);
  });

  it('a ultima definicao da funcao no repositorio e a multi-tabela', () => {
    const definem = readdirSync(MIGRATIONS)
      .filter((f) => f.endsWith('.sql'))
      .sort()
      .filter((f) => /FUNCTION\s+public\.dispatch_quote_webhook_event\s*\(/i.test(readFileSync(path.join(MIGRATIONS, f), 'utf8')));
    expect(definem.at(-1)).toBe(ALVO);
  });
});