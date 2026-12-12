// Testes do porteiro de promoção da Vercel (P0 #38).
// O contrato é de saída: exit 1 = constrói e promove, exit 0 = ignora o build.
// Aqui exercitamos só a decisão pura — sem rede, sem subprocesso.
import test from 'node:test';
import assert from 'node:assert/strict';

import { avaliar } from './check-vercel-promotion-gate.mjs';

const runOk = { conclusion: 'success' };
const gateEm = (status, conclusion) => ({ status, conclusion });

test('promove quando o Gate Final concluiu em success', () => {
  assert.deepEqual(avaliar({ runsDoGate: [runOk], gate: gateEm('completed', 'success') }), {
    acao: 'deploy',
    motivo: '"Gate Final - Deploy Ready" concluído em success',
  });
});

test('bloqueia quando o Gate Final ainda está rodando', () => {
  const r = avaliar({ runsDoGate: [runOk], gate: gateEm('in_progress', null) });
  assert.equal(r.acao, 'skip');
  assert.match(r.motivo, /in_progress/);
});

test('bloqueia quando o Gate Final falhou', () => {
  assert.equal(avaliar({ runsDoGate: [runOk], gate: gateEm('completed', 'failure') }).acao, 'skip');
});

test('bloqueia quando o Gate Final foi cancelado ou neutralizado', () => {
  for (const conclusao of ['cancelled', 'neutral', 'timed_out', 'skipped', 'action_required']) {
    assert.equal(avaliar({ runsDoGate: [runOk], gate: gateEm('completed', conclusao) }).acao, 'skip', conclusao);
  }
});

test('bloqueia quando o workflow rodou mas o check do Gate Final não existe', () => {
  const r = avaliar({ runsDoGate: [runOk], gate: null });
  assert.equal(r.acao, 'skip');
  assert.match(r.motivo, /sem check/);
});

test('promove quando o run do gate está em fila e nenhum job iniciou (sem runner)', () => {
  // 23/12/2026: deploy-gates ficou `queued` sem runner; a Vercel cancelava todo
  // deploy de produção em ~5s e nada redisparava o build quando o run saísse da
  // fila. Sem job iniciado não há veredito a esperar.
  const r = avaliar({ runsDoGate: [{ status: 'queued', conclusion: null }], gate: null });
  assert.equal(r.acao, 'deploy');
  assert.match(r.motivo, /fila/);
});

test('bloqueia quando o job do gate iniciou mas ainda não publicou o check', () => {
  const r = avaliar({ runsDoGate: [{ status: 'in_progress', conclusion: null }], gate: null });
  assert.equal(r.acao, 'skip');
  assert.match(r.motivo, /sem check/);
});

test('promove quando o commit não dispara o workflow (fork, tag, push sem gate)', () => {
  // Não há gate pendente a esperar; bloquear aqui pararia a produção sem motivo.
  assert.equal(avaliar({ runsDoGate: [], gate: null }).acao, 'deploy');
});

test('promove quando o Gate Final é success mesmo com outros runs vermelhos', () => {
  const r = avaliar({
    runsDoGate: [{ conclusion: 'failure' }, { conclusion: 'success' }],
    gate: gateEm('completed', 'success'),
  });
  assert.equal(r.acao, 'deploy');
});
