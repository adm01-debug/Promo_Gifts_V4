/**
 * P0 — webhook-dispatcher: destino é qualquer https público; rede interna não entra.
 *
 * Duas camadas:
 *   - comportamental: `assertSafeFetchTarget` roda no vitest com DNS injetado;
 *   - contrato: o handler roda em Deno e não é importável aqui, então o teste lê o arquivo e
 *     prova que a checagem acontece ANTES do fetch, que o redirect não é seguido e que o
 *     bloqueio não entra em retry.
 */
import { describe, expect, it } from 'vitest';
import fs from 'fs';
import path from 'path';
import { assertSafeFetchTarget } from '../../supabase/functions/_shared/ssrf-guard';

const DISPATCHER = path.join(process.cwd(), 'supabase/functions/webhook-dispatcher/index.ts');
const publico = () => Promise.resolve(['93.184.216.34']);

/** Remove comentários para não casar com código citado em documentação. */
function code(): string {
  return fs
    .readFileSync(DISPATCHER, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .filter((line) => !line.trim().startsWith('//'))
    .join('\n');
}

describe('destino do webhook-dispatcher', () => {
  it('aceita destino https público que não é CDN de catálogo', async () => {
    const r = await assertSafeFetchTarget('https://hooks.empresa.com.br/x', { resolve: publico });

    expect(r.ok).toBe(true);
  });

  it.each([
    'http://hooks.empresa.com.br/x',
    'https://localhost/hook',
    'https://127.0.0.1/hook',
    'https://169.254.169.254/latest/meta-data/',
    'https://[::ffff:169.254.169.254]/x',
    'https://10.0.0.5/hook',
  ])('recusa %s', async (url) => {
    expect((await assertSafeFetchTarget(url, { resolve: publico })).ok).toBe(false);
  });

  it('recusa nome público que resolve para endereço interno', async () => {
    const r = await assertSafeFetchTarget('https://rebind.exemplo.com/x', {
      resolve: () => Promise.resolve(['192.168.0.10']),
    });

    expect(r.ok).toBe(false);
  });
});

describe('contrato do handler: checagem antes do fetch, sem redirect e sem retry', () => {
  it('valida a URL do webhook antes de cada fetch', () => {
    const body = code();
    const checks = [...body.matchAll(/assertSafeFetchTarget\(hook\.url\)/g)].map((m) => m.index);
    const fetches = [...body.matchAll(/await fetch\(hook\.url/g)].map((m) => m.index);

    expect(fetches).toHaveLength(2);
    expect(checks).toHaveLength(2);
    fetches.forEach((fetchAt, i) => expect(checks[i]).toBeLessThan(fetchAt ?? -1));
  });

  it('nenhuma entrega segue redirect', () => {
    const calls = code().match(/await fetch\(hook\.url[^;]*?\);/g) ?? [];

    expect(calls).toHaveLength(2);
    for (const call of calls) expect(call).toContain('redirect: "manual"');
  });

  it('bloqueio registra destination_blocked e sai do loop sem retry', () => {
    const body = code();
    const blockAt = body.lastIndexOf('if (!destino.ok)');
    const block = body.slice(blockAt, body.indexOf('const fetchStartedAt', blockAt));

    expect(block).toContain('destination_blocked');
    expect(block).toContain('webhook_deliveries');
    expect(block).toContain('break;');
  });
});
