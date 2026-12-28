import { assert, assertEquals } from 'jsr:@std/assert@1';
import { type AlertChannel, emailChannel } from './channels.ts';
import {
  buildAlert,
  evaluate,
  probeDeployment,
  probeSite,
  type ProbeResult,
  runWatch,
  type TargetState,
  type WatchDeps,
} from './logic.ts';

const at = (minutes: number) => new Date(Date.parse('2026-12-27T12:00:00Z') + minutes * 60_000);
const down: ProbeResult = { ok: false, detail: 'HTTP 500' };
const up: ProbeResult = { ok: true, detail: 'HTTP 200' };

function history(results: [number, ProbeResult][]) {
  let state: TargetState | undefined;
  return results.map(([minute, result]) => {
    const next = evaluate(state, 'site', result, at(minute));
    state = next.state;
    return next.event?.kind ?? null;
  });
}

Deno.test('avisa na segunda falha, lembra de hora em hora e avisa a volta', () => {
  const minutes = [0, 5, 10, 60, 65, 70, 125];
  const events = history(minutes.map((m): [number, ProbeResult] => [m, down]));
  assertEquals(events, [null, 'queda', null, null, 'lembrete', null, 'lembrete']);
  assertEquals(
    history([
      [0, down],
      [5, down],
      [10, up],
      [15, up],
    ]),
    [null, 'queda', 'volta', null],
  );
});

Deno.test('uma falha isolada não vira queda', () => {
  assertEquals(
    history([
      [0, down],
      [5, up],
      [10, down],
      [15, up],
    ]),
    [null, null, null, null],
  );
});

Deno.test('resultado desconhecido não muda a situação', () => {
  const unknown: ProbeResult = { ok: null, detail: 'em andamento' };
  assertEquals(
    history([
      [0, down],
      [5, unknown],
      [10, down],
    ]),
    [null, null, 'queda'],
  );
});

Deno.test('site sem a raiz da aplicação conta como falha', async () => {
  const fetcher = () => Promise.resolve(new Response('<html>manutenção</html>'));
  assertEquals((await probeSite(fetcher, 'https://example.com')).ok, false);
  const offline = () => Promise.reject(new Error('dns'));
  assertEquals(await probeSite(offline, 'https://example.com'), {
    ok: false,
    detail: 'sem resposta',
  });
});

Deno.test('publicação: falha, sucesso, andamento e GitHub indisponível', async () => {
  const github = (state: string) => (url: string) =>
    Promise.resolve(
      Response.json(url.includes('/statuses') ? [{ state }] : [{ id: 1, sha: 'abcdef123456' }]),
    );
  const run = (state: string) => probeDeployment(github(state), 'o/r', null);
  assertEquals(await run('failure'), { ok: false, detail: 'publicação da versão abcdef1 falhou' });
  assertEquals((await run('success')).ok, true);
  assertEquals((await run('in_progress')).ok, null);
  const limited = () => Promise.resolve(new Response('', { status: 403 }));
  assertEquals(await probeDeployment(limited, 'o/r', null), {
    ok: null,
    detail: 'GitHub HTTP 403',
  });
});

Deno.test('sem chave da Resend o e-mail não é dado como enviado', async () => {
  let called = false;
  const channel = emailChannel({
    to: 'destino@example.com',
    resendKey: () => Promise.resolve(null),
    fetcher: () => {
      called = true;
      return Promise.resolve(new Response('{}'));
    },
  });
  assertEquals(await channel.send({ subject: 's', lines: [] }), 'sem_chave');
  assertEquals(called, false);
});

Deno.test('e-mail vai para o destino configurado', async () => {
  const bodies: string[] = [];
  const channel = emailChannel({
    to: 'destino@example.com',
    resendKey: () => Promise.resolve('chave-de-teste'),
    fetcher: (_url, init) => {
      bodies.push(String(init.body));
      return Promise.resolve(new Response('{}'));
    },
  });
  assertEquals(await channel.send({ subject: 'Alerta', lines: ['<x>'] }), 'enviado');
  assertEquals(JSON.parse(bodies[0]!).to, ['destino@example.com']);
  assert(JSON.parse(bodies[0]!).html.includes('&lt;x&gt;'));
});

Deno.test('uma rodada grava o estado, manda um aviso só e registra o resultado', async () => {
  const previous: TargetState[] = (['site', 'api'] as const).map((target) => ({
    target,
    status: 'up',
    failures: 1,
    failing_since: at(-5).toISOString(),
    last_alert_at: null,
    last_check_at: at(-5).toISOString(),
    last_detail: 'HTTP 500',
  }));
  const order: string[] = [];
  const subjects: string[] = [];
  const channel: AlertChannel = {
    name: 'email',
    send: (alert) => {
      order.push('envio');
      subjects.push(alert.subject);
      return Promise.reject(new Error('rede'));
    },
  };
  const deps: WatchDeps = {
    probes: {
      site: () => Promise.resolve(down),
      api: () => Promise.resolve(down),
      publicacao: () => Promise.resolve(up),
    },
    loadStates: () => Promise.resolve(previous),
    saveStates: () => {
      order.push('estado');
      return Promise.resolve();
    },
    channels: [channel],
    addEvents: (events, delivery) => {
      order.push(`eventos ${events.length} ${delivery.email}`);
      return Promise.resolve();
    },
    statusUrl: 'https://example.com/admin/status',
  };
  const result = await runWatch(deps, at(0));
  assertEquals(order, ['estado', 'envio', 'eventos 2 falhou']);
  assertEquals(subjects.length, 1);
  assertEquals(
    result.states.map((state) => state.status),
    ['down', 'down', 'up'],
  );
});

Deno.test('aviso de volta não se apresenta como alerta', () => {
  const alert = buildAlert([{ target: 'site', kind: 'volta', detail: 'HTTP 200' }], 'u');
  assert(alert.subject.startsWith('Recuperado:'));
});
