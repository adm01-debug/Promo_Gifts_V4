import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { buildKitAiResponse } from './response.ts';
import fixture from './fixtures/response.v2.json' with { type: 'json' };

Deno.test('a resposta segue o exemplo registrado do contrato', () => {
  assertEquals(buildKitAiResponse(fixture.suggestion), fixture);
});
