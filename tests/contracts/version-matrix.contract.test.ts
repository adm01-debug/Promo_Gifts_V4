/**
 * Matriz de contrato sobre os schemas REAIS versionados (não sobre espelhos):
 * campo ausente, tipo incorreto, valor vazio, versão desconhecida e
 * compatibilidade v1/v2 enquanto a v1 está em descontinuação.
 *
 * O alias do vitest resolve `npm:zod@3.23.8` para o zod 4 do front. As edges
 * rodam Zod 3 em produção, então este arquivo força a API v3.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

vi.mock('zod', async () => await import('zod/v3'));

import { parseContract } from '../../supabase/functions/_shared/contracts/parse';
import { BiCopilotSchemas } from '../../supabase/functions/_shared/contracts/schemas/bi-copilot';
import { BlockIpTemporarilySchemas } from '../../supabase/functions/_shared/contracts/schemas/block-ip-temporarily';
import { E2eCleanupSchemas } from '../../supabase/functions/_shared/contracts/schemas/e2e-cleanup';
import { ForceGlobalLogoutSchemas } from '../../supabase/functions/_shared/contracts/schemas/force-global-logout';
import { KitAiBuilderSchemas } from '../../supabase/functions/_shared/contracts/schemas/kit-ai-builder';
import { MarketIntelligenceInsightsSchemas } from '../../supabase/functions/_shared/contracts/schemas/market-intelligence-insights';
import { OwnershipAuditSchemas } from '../../supabase/functions/_shared/contracts/schemas/ownership-audit';
import { OwnershipRepairSchemas } from '../../supabase/functions/_shared/contracts/schemas/ownership-repair';
import { ProductWebhookSchemas } from '../../supabase/functions/_shared/contracts/schemas/product-webhook';
import { SendTransactionalEmailSchemas } from '../../supabase/functions/_shared/contracts/schemas/send-transactional-email';
import { SimulationOrchestratorSchemas } from '../../supabase/functions/_shared/contracts/schemas/simulation-orchestrator';
import { StepUpVerifySchemas } from '../../supabase/functions/_shared/contracts/schemas/step-up-verify';
import { SyncExternalDbSchemas } from '../../supabase/functions/_shared/contracts/schemas/sync-external-db';
import { TrendsInsightsSchemas } from '../../supabase/functions/_shared/contracts/schemas/trends-insights';
import { WebhookDispatcherSchemas } from '../../supabase/functions/_shared/contracts/schemas/webhook-dispatcher';
import { WebhookInboundSchemas } from '../../supabase/functions/_shared/contracts/schemas/webhook-inbound';
import { expectContractError, makeRequest } from './_helpers';

const UUID = '11111111-1111-4111-8111-111111111111';
type Body = Record<string, unknown>;

interface Version {
  valid: Body;
  /** Caminhos cuja ausência precisa dar 422. */
  required: string[];
  /** Caminhos de texto em que "" precisa dar 422. */
  rejectsEmpty?: string[];
}

interface Contract {
  schemas: unknown;
  '1': Version;
  '2': Version;
}

const product = { sku: 'S1', name: 'Caneca', price: 10 };
const dispatcherV1 = { event: 'quote.sent' };

const CONTRACTS: Record<string, Contract> = {
  'bi-copilot': {
    schemas: BiCopilotSchemas,
    '1': { valid: { question: 'Qual o total?' }, required: ['question'], rejectsEmpty: ['question'] },
    '2': { valid: { question: 'Qual o total?', context: {} }, required: ['question', 'context'], rejectsEmpty: ['question'] },
  },
  'block-ip-temporarily': {
    schemas: BlockIpTemporarilySchemas,
    '1': { valid: { ip: '10.0.0.1' }, required: ['ip'], rejectsEmpty: ['ip'] },
    '2': { valid: { ip: '10.0.0.1', reason: 'abuso', hours: 1 }, required: ['ip', 'reason', 'hours'], rejectsEmpty: ['ip', 'reason'] },
  },
  'e2e-cleanup': {
    schemas: E2eCleanupSchemas,
    '1': { valid: { email: 'a@b.co', dryRun: true }, required: [], rejectsEmpty: ['email'] },
    '2': { valid: { email: 'a@b.co', dryRun: true, confirm: true, idempotency_key: UUID }, required: ['email', 'dryRun', 'confirm', 'idempotency_key'], rejectsEmpty: ['email', 'idempotency_key'] },
  },
  'force-global-logout': {
    schemas: ForceGlobalLogoutSchemas,
    '1': { valid: { confirm: 'FORCE_LOGOUT_ALL' }, required: ['confirm'], rejectsEmpty: ['confirm'] },
    '2': { valid: { confirm: 'FORCE_LOGOUT_ALL', idempotency_key: UUID }, required: ['confirm', 'idempotency_key'], rejectsEmpty: ['confirm'] },
  },
  'kit-ai-builder': {
    schemas: KitAiBuilderSchemas,
    '1': { valid: { prompt: 'kit de onboarding' }, required: ['prompt'], rejectsEmpty: ['prompt'] },
    '2': { valid: { prompt: 'kit de onboarding', idempotency_key: UUID }, required: ['prompt', 'idempotency_key'], rejectsEmpty: ['prompt'] },
  },
  'market-intelligence-insights': {
    schemas: MarketIntelligenceInsightsSchemas,
    '1': { valid: { days: 30, forceRefresh: false, focus: 'auto' }, required: [] },
    '2': { valid: { days: 30, forceRefresh: false, focus: 'auto' }, required: [] },
  },
  'ownership-audit': {
    schemas: OwnershipAuditSchemas,
    '1': { valid: { triggered_by: 'cron' }, required: [] },
    '2': { valid: { triggered_by: 'cron' }, required: ['triggered_by'], rejectsEmpty: ['triggered_by'] },
  },
  'ownership-repair': {
    schemas: OwnershipRepairSchemas,
    '1': { valid: { dry_run: true, triggered_by: 'cron' }, required: [] },
    '2': { valid: { dry_run: true, triggered_by: 'cron', idempotency_key: UUID }, required: ['dry_run', 'triggered_by', 'idempotency_key'], rejectsEmpty: ['triggered_by'] },
  },
  'product-webhook': {
    schemas: ProductWebhookSchemas,
    '1': { valid: { action: 'upsert', product }, required: ['action', 'product.sku', 'product.name', 'product.price'], rejectsEmpty: ['product.sku', 'product.name'] },
    '2': { valid: { action: 'upsert', idempotency_key: UUID, product: { ...product, external_id: 'E1' } }, required: ['action', 'idempotency_key', 'product', 'product.external_id', 'product.sku', 'product.name', 'product.price'], rejectsEmpty: ['product.sku', 'product.external_id'] },
  },
  'send-transactional-email': {
    schemas: SendTransactionalEmailSchemas,
    '1': { valid: { event_type: 'quote_sent', recipient_email: 'a@b.co' }, required: ['event_type', 'recipient_email'], rejectsEmpty: ['event_type', 'recipient_email'] },
    '2': { valid: { event_type: 'quote_sent', recipient_email: 'a@b.co', data: {}, idempotency_key: UUID }, required: ['event_type', 'recipient_email', 'data', 'idempotency_key'], rejectsEmpty: ['recipient_email'] },
  },
  'simulation-orchestrator': {
    schemas: SimulationOrchestratorSchemas,
    '1': { valid: { count: 10, mode: 'load' }, required: [] },
    '2': { valid: { count: 10, targetFunctions: ['webhook-inbound'], mode: 'load', idempotency_key: UUID }, required: ['targetFunctions', 'mode', 'idempotency_key'], rejectsEmpty: ['mode'] },
  },
  'step-up-verify': {
    schemas: StepUpVerifySchemas,
    '1': { valid: { step: 'request' }, required: ['step'], rejectsEmpty: ['step'] },
    '2': { valid: { step: 'request', action: 'promote_dev' }, required: ['step', 'action'], rejectsEmpty: ['action'] },
  },
  'sync-external-db': {
    schemas: SyncExternalDbSchemas,
    '1': { valid: { table: 'products' }, required: ['table'], rejectsEmpty: ['table'] },
    '2': { valid: { table: 'products', direction: 'to-external', idempotency_key: UUID }, required: ['table', 'direction', 'idempotency_key'], rejectsEmpty: ['table'] },
  },
  'trends-insights': {
    schemas: TrendsInsightsSchemas,
    '1': { valid: { days: 30 }, required: [] },
    '2': { valid: { days: 30 }, required: ['days'] },
  },
  'webhook-dispatcher': {
    schemas: WebhookDispatcherSchemas,
    '1': { valid: dispatcherV1, required: ['event'], rejectsEmpty: ['event'] },
    '2': { valid: { mode: 'dispatch', event: 'quote.sent', payload: {} }, required: ['mode', 'event', 'payload'], rejectsEmpty: ['event'] },
  },
  'webhook-inbound': {
    schemas: WebhookInboundSchemas,
    // v1 é `z.any()`: aceita qualquer JSON, de propósito, até ser removida.
    '1': { valid: { qualquer: 'coisa' }, required: [] },
    '2': { valid: { event: 'quote.sent', occurred_at: '2026-01-01T00:00:00Z', data: {} }, required: ['event', 'occurred_at', 'data'], rejectsEmpty: ['event', 'occurred_at'] },
  },
};

function withPath(body: Body, path: string, value: unknown, remove = false): Body {
  const copy = structuredClone(body);
  const segments = path.split('.');
  const last = segments.pop()!;
  const parent = segments.reduce((node, key) => node[key] as Body, copy);
  if (remove) delete parent[last];
  else parent[last] = value;
  return copy;
}

/** Um valor de tipo JSON diferente do original. */
function wrongType(value: unknown): unknown {
  return typeof value === 'string' ? 12345 : 'texto';
}

const parse = (contract: Contract, version: string | null, body: unknown) =>
  parseContract(
    makeRequest({
      body: typeof body === 'string' ? body : JSON.stringify(body),
      headers: version ? { 'accept-version': version } : {},
    }),
    contract.schemas as Parameters<typeof parseContract>[1],
  );

async function expectRejected(contract: Contract, version: string, body: unknown, path?: string) {
  const result = await parse(contract, version, body);
  expect(result.ok, JSON.stringify(body)).toBe(false);
  if (result.ok) return;
  await expectContractError(result.response, {
    status: 422,
    code: 'validation_failed',
    fieldPaths: path ? [path] : undefined,
  });
}

describe.each(Object.entries(CONTRACTS))('contrato %s', (_name, contract) => {
  describe.each(['1', '2'] as const)('v%s', (version) => {
    const spec = contract[version];
    const untyped = _name === 'webhook-inbound' && version === '1';

    it('aceita o payload válido e anuncia a versão', async () => {
      const result = await parse(contract, version, spec.valid);
      expect(result.ok).toBe(true);
      if (!result.ok) return;
      expect(result.responseHeaders['x-contract-version']).toBe(version);
      if (version === '1') {
        expect(result.responseHeaders.Deprecation).toBe('true');
        expect(Number.isNaN(Date.parse(result.responseHeaders.Sunset))).toBe(false);
      } else {
        expect(result.responseHeaders.Deprecation).toBeUndefined();
      }
    });

    it.skipIf(!spec.required.length)('campo obrigatório ausente → 422 apontando o campo', async () => {
      for (const path of spec.required) {
        await expectRejected(contract, version, withPath(spec.valid, path, undefined, true), path);
      }
    });

    it.skipIf(untyped)('tipo incorreto em qualquer campo de topo → 422 apontando o campo', async () => {
      for (const [key, value] of Object.entries(spec.valid)) {
        await expectRejected(contract, version, withPath(spec.valid, key, wrongType(value)), key);
      }
    });

    it.skipIf(!spec.rejectsEmpty)('valor vazio em texto obrigatório → 422', async () => {
      for (const path of spec.rejectsEmpty ?? []) {
        await expectRejected(contract, version, withPath(spec.valid, path, ''), path);
      }
    });

    it.skipIf(untyped)('raiz que não é objeto → 422', async () => {
      for (const root of ['[]', '"texto"', '1', 'null']) {
        await expectRejected(contract, version, root);
      }
    });

    it('corpo vazio → 400 missing_body; JSON quebrado → 400 invalid_json', async () => {
      for (const [raw, code] of [['', 'missing_body'], ['{', 'invalid_json']] as const) {
        const result = await parse(contract, version, raw);
        expect(result.ok).toBe(false);
        if (!result.ok) await expectContractError(result.response, { status: 400, code });
      }
    });
  });

  it('v2 recusa campo desconhecido', async () => {
    await expectRejected(contract, '2', { ...contract['2'].valid, campo_novo: 1 });
  });

  it('versão desconhecida → 406 unsupported_version', async () => {
    const result = await parse(contract, '9', contract['1'].valid);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      await expectContractError(result.response, { status: 406, code: 'unsupported_version' });
    }
  });

  it('quem não informa versão continua atendido pela padrão', async () => {
    const fallback = (contract.schemas as { defaultVersion: '1' | '2' }).defaultVersion;
    const result = await parse(contract, null, contract[fallback].valid);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.version).toBe(fallback);
  });
});

it('a matriz roda com a semântica do Zod 3, a mesma da produção', async () => {
  const result = await parse(CONTRACTS['force-global-logout'], '1', { confirm: 'outro' });
  expect(result.ok).toBe(false);
  if (result.ok) return;
  const body = (await result.response.json()) as { fields: Array<{ code: string }> };
  // O Zod 4 devolve `invalid_value` aqui; o Zod 3 devolve `invalid_literal`/`invalid_enum_value`.
  expect(body.fields[0].code).toMatch(/^invalid_(literal|enum_value)$/);
});

describe('cobertura da matriz', () => {
  // Coberto por `receive-crm-callback.contract.test.ts`.
  const COVERED_ELSEWHERE = ['receive-crm-callback'];
  const dir = join(process.cwd(), 'supabase/functions/_shared/contracts/schemas');

  it('todo schema versionado está na matriz', () => {
    const versioned = readdirSync(dir)
      .filter((file) => file.endsWith('.ts') && !file.endsWith('.test.ts'))
      .filter((file) => /\bversions\s*:/.test(readFileSync(join(dir, file), 'utf8')))
      .map((file) => file.replace(/\.ts$/, ''))
      .filter((name) => !COVERED_ELSEWHERE.includes(name));
    expect(versioned.sort()).toEqual(Object.keys(CONTRACTS).sort());
  });
});
