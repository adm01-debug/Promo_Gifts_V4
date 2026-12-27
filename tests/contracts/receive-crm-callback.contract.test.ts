/**
 * Contrato v1/v2 do retorno de status de orçamento do CRM Champions, com os
 * schemas de produção (sem espelho).
 */
import { describe, expect, it } from 'vitest';
import { parseContract } from '../../supabase/functions/_shared/contracts/parse';
import {
  ALLOWED_EVENT_TYPES,
  ReceiveCrmCallbackSchemas,
} from '../../supabase/functions/_shared/contracts/schemas/receive-crm-callback';
import { expectContractError, makeRequest } from './_helpers';

const ID = '11111111-1111-4111-8111-111111111111';

/** Formato que o trigger `enqueue_v4_callback()` do Champions envia hoje. */
const corpoDoChampions = {
  quote_id: ID,
  updated_at: '2026-12-13T15:55:23.197631-03:00',
  crm_quote_id: ID,
  quote_number: 'ORC-1',
  external_quote_id: ID,
  total: 1500.5,
  status: 'approved',
  new_status: 'approved',
  event_type: 'approved',
  occurred_at: '2026-12-13T18:55:23.204688Z',
  payload: { total_value: 1500.5, quote_number: 'ORC-1' },
};

const v2 = {
  external_quote_id: ID,
  crm_quote_id: ID,
  event_type: 'approved',
  occurred_at: '2026-12-13T18:55:23.204688Z',
  payload: { total_value: 1500.5, quote_number: 'ORC-1' } as Record<string, unknown>,
};

const parse = (body: unknown, versao?: string) =>
  parseContract(
    makeRequest({ body, headers: versao ? { 'accept-version': versao } : {} }),
    ReceiveCrmCallbackSchemas
  );

async function recusa(body: unknown, fieldPaths: string[], versao?: string) {
  const r = await parse(body, versao);
  expect(r.ok).toBe(false);
  if (!r.ok) {
    await expectContractError(r.response, { status: 422, code: 'validation_failed', fieldPaths });
  }
}

const mudancaPedida = {
  champions_mudanca_id: '33333333-3333-4333-8333-333333333333',
  change_text: 'Trocar a cor da caneta',
  change_channel: 'whatsapp',
};

describe('receive-crm-callback v1 — compatibilidade com o Champions', () => {
  it.each(ALLOWED_EVENT_TYPES)('aceita %s sem pedir versão e avisa a descontinuação', async (event_type) => {
    const extra = event_type === 'change_requested' ? { payload: mudancaPedida } : {};
    const r = await parse({ ...corpoDoChampions, event_type, ...extra });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.version).toBe('1');
    expect(r.responseHeaders).toMatchObject({ Deprecation: expect.any(String), Sunset: expect.any(String) });
    expect(new Date(r.responseHeaders.Sunset).toISOString()).toContain('2027-06-30');
  });

  it('mudança pedida exige chave, texto e canal', async () => {
    const corpo = { ...corpoDoChampions, event_type: 'change_requested' };
    await recusa({ ...corpo, payload: {} }, [
      'payload.champions_mudanca_id',
      'payload.change_text',
      'payload.change_channel',
    ]);
    await recusa({ ...corpo, payload: { ...mudancaPedida, change_channel: 'sinal' } }, [
      'payload.change_channel',
    ]);
  });

  it('mantém chaves extras de payload e usa {} quando payload falta', async () => {
    const extra = await parse({ ...corpoDoChampions, payload: { novo_campo: 1 } });
    expect(extra.ok && extra.data.payload).toEqual({ novo_campo: 1 });

    const { payload: _payload, ...semPayload } = corpoDoChampions;
    const vazio = await parse(semPayload);
    expect(vazio.ok && vazio.data.payload).toEqual({});
  });

  it('aponta campo ausente, tipo errado e valor vazio', async () => {
    await recusa({}, ['external_quote_id', 'event_type', 'occurred_at']);
    await recusa({ ...corpoDoChampions, payload: { total_value: '10' } }, ['payload.total_value']);
    await recusa({ ...corpoDoChampions, external_quote_id: '' }, ['external_quote_id']);
    await recusa({ ...corpoDoChampions, occurred_at: '2026-12-13' }, ['occurred_at']);
  });
});

describe('receive-crm-callback v2 — contrato estrito', () => {
  it('aceita o corpo enxuto, sem aviso de descontinuação', async () => {
    const r = await parse(v2, '2');
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.responseHeaders).not.toHaveProperty('Deprecation');
  });

  it('todo corpo v2 também é aceito em v1', async () => {
    expect((await parse(v2)).ok).toBe(true);
  });

  it('recusa chave desconhecida na raiz e no payload', async () => {
    await recusa(corpoDoChampions, ['$'], '2');
    await recusa({ ...v2, payload: { extra: 1 } }, ['payload'], '2');
  });

  it('exige crm_quote_id e payload', async () => {
    await recusa({ ...v2, crm_quote_id: undefined, payload: undefined }, ['crm_quote_id', 'payload'], '2');
  });

  it('exige motivo na recusa e identificação no pedido criado', async () => {
    await recusa({ ...v2, event_type: 'rejected' }, ['payload.rejection_reason'], '2');
    await recusa({ ...v2, event_type: 'rejected', payload: { rejection_reason: '  ' } }, ['payload.rejection_reason'], '2');
    await recusa({ ...v2, event_type: 'order_created' }, ['payload.order_number'], '2');

    const pedido = { ...v2, event_type: 'order_created' };
    expect((await parse({ ...pedido, payload: { order_id: ID } }, '2')).ok).toBe(true);
    expect((await parse({ ...pedido, payload: { order_number: 'P-1' } }, '2')).ok).toBe(true);
  });

  it('recusa valor negativo', async () => {
    await recusa({ ...v2, payload: { total_value: -1 } }, ['payload.total_value'], '2');
  });

  it('versão desconhecida responde 406', async () => {
    const r = await parse(v2, '3');
    expect(r.ok).toBe(false);
    if (!r.ok) await expectContractError(r.response, { status: 406, code: 'unsupported_version' });
  });
});
