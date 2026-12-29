import { assert, assertEquals } from 'jsr:@std/assert@1';
import { type AccessDeps, type EmailRequest, isInternalCall, scopeToRecord } from './access.ts';

const QUOTE = {
  id: 'q-1',
  quote_number: 'ORC-1',
  client_name: 'Maria',
  client_email: 'maria@empresa.com',
  total: 1500,
  valid_until: '2027-01-05',
};

const deps = (over: Partial<AccessDeps> = {}): AccessDeps => ({
  findQuote: () => Promise.resolve(QUOTE),
  findOrder: () => Promise.resolve(null),
  ...over,
});

const request = (over: Partial<EmailRequest> = {}): EmailRequest => ({
  event_type: 'quote_approved',
  recipient_email: 'Maria@Empresa.com',
  recipient_name: 'Qualquer texto',
  data: { quote_number: 'ORC-1', total: 1 },
  ...over,
});

Deno.test('cliente do orçamento: passa, com nome e valores do cadastro', async () => {
  const result = await scopeToRecord(request(), deps());
  assert(result.ok);
  assertEquals(result.request.recipient_name, 'Maria');
  assertEquals(result.request.data?.total, 1500);
});

Deno.test('outro destinatário: recusa', async () => {
  const result = await scopeToRecord(request({ recipient_email: 'x@outro.com' }), deps());
  assertEquals(result.ok ? 200 : result.status, 403);
});

Deno.test('orçamento que quem pede não enxerga: recusa', async () => {
  const result = await scopeToRecord(request(), deps({ findQuote: () => Promise.resolve(null) }));
  assertEquals(result.ok ? 200 : result.status, 404);
});

Deno.test('sem orçamento citado, pedido inexistente e código interno: recusa', async () => {
  const semRegistro = await scopeToRecord(request({ data: {} }), deps());
  const pedido = await scopeToRecord(
    request({ event_type: 'order_created', data: { order_number: 'PED-1' } }),
    deps(),
  );
  const otp = await scopeToRecord(request({ event_type: 'step_up_otp' }), deps());
  assertEquals(
    [semRegistro, pedido, otp].map((r) => (r.ok ? 200 : r.status)),
    [422, 404, 403],
  );
});

Deno.test('chamada interna: só com a chave de serviço exata', () => {
  assert(isInternalCall('Bearer chave', 'chave'));
  assert(!isInternalCall('Bearer outra', 'chave'));
  assert(!isInternalCall('Bearer chave', undefined));
  assert(!isInternalCall(null, 'chave'));
});
