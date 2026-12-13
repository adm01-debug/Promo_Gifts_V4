/**
 * Item 6 do catalogo de edge-functions: o lado Loggi da cotacao de frete nunca
 * tinha sido escrito. O contrato esta em `docs/frete/contrato-cotacao-loggi.md`
 * e o handler roda em Deno, entao aqui ficam duas camadas:
 *   - comportamento: `parseUpstreamQuote`/`classifyUpstreamFailure` sao TS puro
 *     e rodam direto no vitest;
 *   - contrato do handler: o teste le o fonte da edge e prova que a chave do
 *     servico nunca vaza, que a autenticacao vem antes do fetch e que o status
 *     de falha segue o contrato.
 */
import { describe, expect, it } from 'vitest';
import fs from 'fs';
import path from 'path';
import {
  classifyUpstreamFailure,
  parseUpstreamQuote,
} from '../../supabase/functions/_shared/freightQuoteContract';
import { EDGE_AUTHZ_MANIFEST } from '../../supabase/functions/_shared/edge-authz-manifest';

const EDGE = path.join(process.cwd(), 'supabase/functions/freight-quote/index.ts');

function codigo(): string {
  return fs
    .readFileSync(EDGE, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/.*$/gm, '');
}

const OPCAO = {
  carrier: 'Loggi',
  service: 'Express',
  price_brl: 42.9,
  transit_business_days: 3,
  option_id: 'loggi-express',
};

describe('parseUpstreamQuote', () => {
  it('aceita resposta no contrato', () => {
    const r = parseUpstreamQuote({
      quote_id: 'q-1',
      options: [OPCAO],
      computed_at: '2026-12-13T10:00:00.000Z',
    });
    expect(r.status).toBe('ok');
    if (r.status !== 'ok') return;
    expect(r.quote.options[0].price_brl).toBe(42.9);
  });

  it('recusa resposta sem opcoes: 200 vazio nao e cotacao', () => {
    const r = parseUpstreamQuote({ quote_id: 'q-1', options: [], computed_at: 'x' });
    expect(r.status).toBe('error');
    if (r.status !== 'error') return;
    expect(r.error).toBe('carrier_error');
    expect(r.message).toContain('options');
  });

  it('recusa preco nao positivo e prazo fracionado', () => {
    expect(parseUpstreamQuote({ quote_id: 'q', computed_at: 'x', options: [{ ...OPCAO, price_brl: 0 }] }).status).toBe('error');
    expect(parseUpstreamQuote({ quote_id: 'q', computed_at: 'x', options: [{ ...OPCAO, transit_business_days: 2.5 }] }).status).toBe('error');
  });

  it('recusa data de entrega inexistente (2026-02-30)', () => {
    const r = parseUpstreamQuote({
      quote_id: 'q-1',
      computed_at: 'x',
      options: [{ ...OPCAO, delivery_date: '2026-02-30' }],
    });
    expect(r.status).toBe('error');
  });

  it('aceita data de entrega valida', () => {
    const r = parseUpstreamQuote({
      quote_id: 'q-1',
      computed_at: 'x',
      options: [{ ...OPCAO, delivery_date: '2026-02-28' }],
    });
    expect(r.status).toBe('ok');
  });
});

describe('classifyUpstreamFailure', () => {
  it('timeout vira 504 carrier_timeout', () => {
    const f = classifyUpstreamFailure({ status: null, timedOut: true });
    expect(f.status).toBe(504);
    expect(f.error).toBe('carrier_timeout');
    expect(f.message).toContain('manual');
  });

  it('429 da transportadora vira 429 rate_limited', () => {
    const f = classifyUpstreamFailure({ status: 429 });
    expect(f.status).toBe(429);
    expect(f.error).toBe('rate_limited');
  });

  it('erro e resposta fora do contrato viram 502 carrier_error', () => {
    expect(classifyUpstreamFailure({ status: 500 }).status).toBe(502);
    expect(classifyUpstreamFailure({ status: null }).error).toBe('carrier_error');
  });
});

describe('edge freight-quote', () => {
  it('esta registrada no manifest de autorizacao', () => {
    expect(EDGE_AUTHZ_MANIFEST['freight-quote']?.category).toBe('authenticated');
  });

  it('autentica antes de falar com a transportadora', () => {
    const fonte = codigo();
    const auth = fonte.indexOf('authenticateRequest(req)');
    const fetchLoggi = fonte.indexOf('fetchWithBreaker(');
    expect(auth).toBeGreaterThan(-1);
    expect(fetchLoggi).toBeGreaterThan(auth);
  });

  it('a chave do servico sai so do ambiente e nunca volta no corpo', () => {
    const fonte = codigo();
    expect(fonte).toContain('Deno.env.get("LOGGI_SERVICE_KEY")');
    expect(fonte).toContain('"x-service-key": serviceKey');
    // A chave nao pode entrar em nenhuma resposta JSON.
    expect(fonte).not.toMatch(/JSON\.stringify\([^)]*serviceKey/);
  });

  it('sem credencial responde 502 carrier_error em vez de derrubar a tela', () => {
    const fonte = codigo();
    const semCredencial = fonte.slice(fonte.indexOf('if (!url || !serviceKey)'));
    expect(semCredencial).toContain('carrier_error');
    expect(semCredencial).toContain('502');
  });

  it('a chamada tem timeout (senao upstream pendurado trava o vendedor)', () => {
    expect(codigo()).toContain('AbortSignal.timeout(TIMEOUT_MS)');
  });

  it('so aceita POST', () => {
    expect(codigo()).toContain('req.method !== "POST"');
  });
});