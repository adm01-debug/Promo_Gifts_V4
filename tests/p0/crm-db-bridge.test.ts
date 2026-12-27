/**
 * P0 — `crm-db-bridge`: o que o usuário recebe quando o login, o papel ou o CRM falham.
 *
 * Roda o código de produção da edge (e o `query-policy`, o circuit breaker e o
 * `error-response` reais). Os imports `https://esm.sh/...` não carregam pelo loader
 * do Vitest, então cada módulo é transpilado e avaliado aqui; só as fronteiras
 * (Supabase, credenciais, kill switch, bot-protection, CORS, JWT) são simuladas.
 * Nada vai à rede.
 */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { runInThisContext } from 'node:vm';
import ts from 'typescript';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

type EdgeHandler = (req: Request) => Promise<Response>;
type CrmResult = {
  data: unknown;
  error: { code?: string; message: string } | null;
  count?: number;
  status: number;
};

const CRM_URL = 'https://crm.invalid';
const ENV: Record<string, string> = {
  SUPABASE_URL: 'https://app.invalid',
  SUPABASE_ANON_KEY: 'anon-p0',
  SUPABASE_SERVICE_ROLE_KEY: 'service-p0',
};

let handler: EdgeHandler;
let roles: string[] = [];
let crmConfigured = true;
let crmResult: CrmResult;
const crmCalls: string[] = [];

function crmQuery(table: string) {
  const chain: Record<string, unknown> = {
    then: (done: (value: CrmResult) => unknown) => Promise.resolve(crmResult).then(done),
  };
  for (const method of ['eq', 'ilike', 'limit', 'order', 'range', 'select', 'single']) {
    chain[method] = () => chain;
  }
  for (const method of ['delete', 'insert', 'update']) {
    chain[method] = () => {
      crmCalls.push(`${method}:${table}`);
      return chain;
    };
  }
  return chain;
}

function createClient(url: string, _key: string, options?: { global?: { headers?: object } }) {
  if (url === CRM_URL) {
    return {
      from: (table: string) => {
        crmCalls.push(`from:${table}`);
        return crmQuery(table);
      },
    };
  }
  const authorization = JSON.stringify(options?.global?.headers ?? {});
  return {
    auth: {
      getUser: async () =>
        authorization.includes('jwt-')
          ? { data: { user: { id: 'u-p0', email: 'p0@example.invalid' } }, error: null }
          : { data: { user: null }, error: { message: 'invalid token' } },
    },
    from: () => ({
      select: () => ({
        eq: async () => ({ data: roles.map((role) => ({ role })), error: null }),
      }),
    }),
  };
}

const boundaries: Record<string, object> = {
  '_shared/authorize.ts': {
    readJwtAal: (token: string) => (token.endsWith('aal2') ? 'aal2' : 'aal1'),
  },
  '_shared/bot-protection.ts': { runBotProtection: async () => ({ allowed: true }) },
  '_shared/cors.ts': { getCorsHeaders: () => ({ 'Access-Control-Allow-Origin': '*' }) },
  '_shared/credentials.ts': {
    buildCredentialsHealth: async () => ({}),
    resolveCredentials: async () =>
      crmConfigured
        ? {
            EXTERNAL_CRM_URL: { value: CRM_URL, source: 'env' },
            EXTERNAL_CRM_SERVICE_ROLE_KEY: { value: 'crm-key-p0', source: 'env' },
          }
        : {},
    warmupCredentials: async () => {},
  },
  '_shared/kill_switch.ts': { assertSwitchEnabled: async () => null },
};

const functionsDir = resolve('supabase/functions');
const nodeRequire = createRequire(resolve('package.json'));
const loaded = new Map<string, object>();

function loadModule(path: string): object {
  const cached = loaded.get(path);
  if (cached) return cached;
  const exports: object = {};
  loaded.set(path, exports);
  const { outputText } = ts.transpileModule(readFileSync(path, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    fileName: path,
  });
  const requireEdge = (specifier: string): unknown => {
    if (specifier.includes('supabase-js@')) return { createClient };
    if (specifier.includes('zod@')) return nodeRequire('zod/v3');
    if (specifier.startsWith('node:')) return nodeRequire(specifier);
    if (!specifier.startsWith('.')) throw new Error(`Dependência não simulada: ${specifier}`);
    const target = resolve(dirname(path), specifier);
    return boundaries[target.slice(functionsDir.length + 1)] ?? loadModule(target);
  };
  runInThisContext(`(function (exports, require, Deno) {${outputText}\n})`, { filename: path })(
    exports,
    requireEdge,
    {
      env: { get: (name: string) => ENV[name] },
      serve: (registered: EdgeHandler) => {
        handler = registered;
      },
    },
  );
  return exports;
}

function call(body: object, token?: string): Promise<Response> {
  return handler(
    new Request('https://app.invalid/functions/v1/crm-db-bridge', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(body),
    }),
  );
}

const selectCompanies = { operation: 'select', table: 'companies' };

beforeAll(() => {
  for (const method of ['error', 'log', 'warn'] as const) {
    vi.spyOn(console, method).mockImplementation(() => {});
  }
  loadModule(resolve(functionsDir, 'crm-db-bridge/index.ts'));
});

beforeEach(() => {
  roles = ['admin'];
  crmConfigured = true;
  crmResult = { data: [{ id: 'c-1' }], error: null, count: 1, status: 200 };
  crmCalls.length = 0;
});

afterAll(() => vi.restoreAllMocks());

describe('P0 — crm-db-bridge (handler real)', () => {
  it('sem JWT responde 401 sem consultar o CRM', async () => {
    const res = await call(selectCompanies);

    expect(res.status).toBe(401);
    expect(crmCalls).toEqual([]);
  });

  it('ping também exige login', async () => {
    const res = await call({ operation: 'ping' });

    expect(res.status).toBe(401);
  });

  it('token recusado responde 401', async () => {
    const res = await call(selectCompanies, 'expirado');

    expect(res.status).toBe(401);
    expect(crmCalls).toEqual([]);
  });

  it('usuário sem papel responde 403 (não cai em vendedor)', async () => {
    roles = [];

    const res = await call(selectCompanies, 'jwt-aal2');

    expect(res.status).toBe(403);
    expect(crmCalls).toEqual([]);
  });

  it('leitura autorizada devolve dados e contagem', async () => {
    const res = await call(selectCompanies, 'jwt-aal2');

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ data: [{ id: 'c-1' }], count: 1 });
  });

  it('tabela fora da lista é recusada com 400', async () => {
    const res = await call({ operation: 'select', table: 'user_roles' }, 'jwt-aal2');

    expect(res.status).toBe(400);
    expect(crmCalls).not.toContain('from:user_roles');
  });

  it('vendedor não grava no CRM', async () => {
    roles = ['vendedor'];

    const res = await call(
      { operation: 'insert', table: 'companies', data: { nome_crm: 'x' } },
      'jwt-aal2',
    );

    expect(res.status).toBe(403);
    expect(crmCalls).not.toContain('insert:companies');
  });

  it('gravação sem segundo fator responde 403 aal2_required', async () => {
    const res = await call(
      { operation: 'insert', table: 'companies', data: { nome_crm: 'x' } },
      'jwt-aal1',
    );

    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ error: 'aal2_required' });
    expect(crmCalls).not.toContain('insert:companies');
  });

  // Não há mais tabela opcional: tabela ausente é erro, nunca lista vazia com `unavailable`.
  it('tabela ausente no CRM é erro, sem vazar a mensagem do banco', async () => {
    crmResult = {
      data: null,
      error: { code: 'PGRST205', message: "Could not find the table 'public.companies'" },
      status: 404,
    };

    const res = await call(selectCompanies, 'jwt-aal2');
    const text = await res.text();

    expect(res.status).toBe(404);
    expect(text).toContain('db_error');
    expect(text).not.toContain('unavailable');
    expect(text).not.toContain('Could not find');
  });

  it('CRM sem credencial responde erro explícito', async () => {
    crmConfigured = false;

    const res = await call(selectCompanies, 'jwt-aal2');

    expect(res.status).toBe(500);
    expect(await res.json()).toMatchObject({ error: 'CRM database credentials not configured' });
  });
});
