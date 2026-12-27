import { assertEquals } from 'jsr:@std/assert@1';
import {
  buildPayload,
  type DispatchDeps,
  dispatchPending,
  isQuietNow,
  type PendingRow,
  preferenceCategory,
  readQuietHours,
  safeRoute,
} from './logic.ts';
import type { PushOutcome } from '../_shared/web-push.ts';

const row = (extra: Partial<PendingRow> = {}): PendingRow => ({
  notification_id: 'n1',
  device_id: 'd1',
  user_id: 'u1',
  endpoint: 'https://fcm.googleapis.com/x',
  p256dh: 'p',
  auth: 'a',
  category: 'quotes',
  type: 'info',
  action_url: '/orcamentos/123',
  recent: false,
  ...extra,
});

function fakeDeps(
  rows: PendingRow[],
  outcome: PushOutcome = 'sent',
  extra: Partial<DispatchDeps> = {},
) {
  const log: string[] = [];
  const sent: unknown[] = [];
  const deps: DispatchDeps = {
    claim: () => Promise.resolve(rows),
    pushDisabled: () => Promise.resolve(new Set()),
    quietHours: () => Promise.resolve(new Map()),
    send: (_target, payload) => {
      sent.push(payload);
      return Promise.resolve(outcome);
    },
    record: (device, ids, status) => {
      log.push(`record ${device} ${ids.join(',')} ${status}`);
      return Promise.resolve();
    },
    release: (device, ids) => {
      log.push(`release ${device} ${ids.join(',')}`);
      return Promise.resolve();
    },
    deactivate: (device) => {
      log.push(`deactivate ${device}`);
      return Promise.resolve();
    },
    markDevice: (device, ok) => {
      log.push(`mark ${device} ${ok}`);
      return Promise.resolve();
    },
    ...extra,
  };
  return { deps, log, sent };
}

const noon = new Date('2026-12-27T15:00:00Z'); // 12h em Brasília

Deno.test('o aviso leva só título genérico e rota, sem o texto da notificação', () => {
  assertEquals(buildPayload([row({ action_url: '/orcamentos/123?cliente=Fulano#x' })]), {
    title: 'Novidade em um orçamento',
    url: '/orcamentos/123',
    tag: 'aviso-system',
  });
  assertEquals(buildPayload([row(), row({ notification_id: 'n2' })]), {
    title: '2 avisos novos no Promo Gifts',
    url: '/',
    tag: 'avisos',
  });
  assertEquals(['https://evil.example', '//evil.example', null, '/a b'].map(safeRoute), [
    '/',
    '/',
    '/',
    '/',
  ]);
  assertEquals(['access_denied', 'marketing', 'favorites'].map(preferenceCategory), [
    'security',
    'marketing',
    'system',
  ]);
});

Deno.test('horário de silêncio usa a hora de Brasília e atravessa a meia-noite', () => {
  const quiet = readQuietHours({ dnd_enabled: true, dnd_start: '22:00', dnd_end: '07:00' });
  assertEquals(isQuietNow(quiet, new Date('2026-12-28T02:00:00Z')), true); // 23h
  assertEquals(isQuietNow(quiet, new Date('2026-12-27T09:30:00Z')), true); // 06h30
  assertEquals(isQuietNow(quiet, noon), false);
  assertEquals(isQuietNow(readQuietHours(null), noon), false);
});

Deno.test('envia uma vez, registra e marca o aparelho', async () => {
  const { deps, log, sent } = fakeDeps([row()]);
  const summary = await dispatchPending(deps, noon);
  assertEquals(summary.sent, 1);
  assertEquals(sent.length, 1);
  assertEquals(log, ['record d1 n1 sent', 'mark d1 true']);
});

Deno.test('preferência desligada, silêncio, log de e-mail e rajada não enviam', async () => {
  const quiet = new Map([['u3', { enabled: true, start: '11:00', end: '13:00' }]]);
  const { deps, sent, log } = fakeDeps(
    [
      row({ device_id: 'd1', category: 'security' }),
      row({ device_id: 'd2', user_id: 'u2', category: 'emails' }),
      row({ device_id: 'd3', user_id: 'u3' }),
      row({ device_id: 'd4', user_id: 'u4', recent: true }),
    ],
    'sent',
    {
      pushDisabled: () => Promise.resolve(new Set(['u1:security'])),
      quietHours: () => Promise.resolve(quiet),
    },
  );
  const summary = await dispatchPending(deps, noon);
  assertEquals(summary.skipped, 4);
  assertEquals(sent.length, 0);
  assertEquals(log, [
    'record d1 n1 skipped',
    'record d2 n1 skipped',
    'record d3 n1 skipped',
    'record d4 n1 coalesced',
  ]);
});

Deno.test('urgente passa pelo silêncio', async () => {
  const { deps, sent } = fakeDeps([row({ type: 'urgent', recent: true })], 'sent', {
    quietHours: () =>
      Promise.resolve(new Map([['u1', { enabled: true, start: '00:00', end: '23:59' }]])),
  });
  await dispatchPending(deps, noon);
  assertEquals(sent.length, 1);
});

Deno.test('404/410 desativa o aparelho; falha passageira devolve à fila', async () => {
  const gone = fakeDeps([row()], 'gone');
  await dispatchPending(gone.deps, noon);
  assertEquals(gone.log, ['record d1 n1 gone', 'deactivate d1']);

  const retry = fakeDeps([row()], 'retry');
  await dispatchPending(retry.deps, noon);
  assertEquals(retry.log, ['release d1 n1']);
});
