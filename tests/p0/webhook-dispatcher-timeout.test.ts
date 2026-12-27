/**
 * P0 — webhook-dispatcher: entrega externa nunca fica pendurada sem timeout.
 *
 * Item 229 do catalogo ("fetches externos sem timeout"). O handler roda em Deno
 * e importa `https://deno.land/std`, então não é importável pelo vitest; o que
 * este teste protege é a chamada de `fetch` do arquivo: toda entrega de webhook
 * precisa de `AbortSignal.timeout`, senão um destino pendurado segura a função
 * até o runtime matar e o circuit breaker nunca registra a falha.
 */
import { describe, expect, it } from 'vitest';
import fs from 'fs';
import path from 'path';

const DISPATCHER = path.join(
  process.cwd(),
  'supabase/functions/webhook-dispatcher/index.ts',
);

function fetchCalls(source: string): string[] {
  const withoutBlockComments = source.replace(/\/\*[\s\S]*?\*\//g, '');
  const lines = withoutBlockComments
    .split('\n')
    .filter((line) => !line.trim().startsWith('//'))
    .join('\n');
  return lines.match(/await fetch\([^;]*?\);/g) ?? [];
}

describe('webhook-dispatcher: fetch externo', () => {
  const source = fs.readFileSync(DISPATCHER, 'utf8');

  it('toda chamada de fetch de webhook tem AbortSignal.timeout', () => {
    const calls = fetchCalls(source);
    expect(calls.length).toBeGreaterThan(0);
    for (const call of calls) {
      expect(call).toContain('AbortSignal.timeout(');
    }
  });

  it('o timeout de webhook é de 10s, alinhado ao default de _shared/external-fetch', () => {
    expect(source).toMatch(/const WEBHOOK_FETCH_TIMEOUT_MS = 10_000;/);
  });
});