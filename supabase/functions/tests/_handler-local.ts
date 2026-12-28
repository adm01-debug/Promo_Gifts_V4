/**
 * Carrega o handler REAL de uma edge sem rede nem banco: intercepta Deno.serve e o fetch.
 * O fetch responde como GoTrue/PostgREST; cada teste diz quem é o usuário e o que o banco devolve.
 */
export const BASE = 'https://projeto-de-teste.invalid';

export type Handler = (req: Request) => Response | Promise<Response>;

export interface Chamada {
  metodo: string;
  caminho: string;
  busca: URLSearchParams;
  corpo: unknown;
  autorizacao: string;
}

export interface Usuario {
  id: string;
  papeis: string[];
}

export interface Mundo {
  usuarios: Record<string, Usuario>;
  /** Resposta para qualquer outra chamada; `undefined` vira lista vazia. */
  responder: (c: Chamada) => Response | undefined;
  chamadas: Chamada[];
}

export const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json' } });

const b64 = (o: unknown) =>
  btoa(JSON.stringify(o)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/** Token no formato JWT; `aal2` marca a sessão com segundo fator. */
export function token(nome: string, aal: 'aal1' | 'aal2' = 'aal1'): string {
  return `${b64({ alg: 'none' })}.${b64({ sub: nome, aal, iat: Math.floor(Date.now() / 1000) })}.x`;
}

export function pedido(corpo: unknown, bearer?: string): Request {
  return new Request(`${BASE}/functions/v1/teste`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(bearer ? { authorization: `Bearer ${bearer}` } : {}),
    },
    body: JSON.stringify(corpo),
  });
}

function donoDoToken(mundo: Mundo, autorizacao: string): Usuario | undefined {
  const [, payload] = autorizacao.replace(/^Bearer\s+/i, '').split('.');
  if (!payload) return undefined;
  const { sub } = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')));
  return mundo.usuarios[sub];
}

export async function carregarHandler(
  modulo: string,
  usuarios: Record<string, Usuario>,
  env: Record<string, string> = {},
): Promise<{ handler: Handler; mundo: Mundo }> {
  const mundo: Mundo = { usuarios, responder: () => undefined, chamadas: [] };

  Deno.env.set('SUPABASE_URL', BASE);
  Deno.env.set('SUPABASE_ANON_KEY', 'anon-de-teste');
  Deno.env.set('SUPABASE_SERVICE_ROLE_KEY', 'service-role-de-teste');
  for (const [k, v] of Object.entries(env)) Deno.env.set(k, v);

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const req = new Request(input, init);
    const url = new URL(req.url);
    const texto = req.method === 'GET' || req.method === 'HEAD' ? '' : await req.text();
    const chamada: Chamada = {
      metodo: req.method,
      caminho: url.pathname,
      busca: url.searchParams,
      corpo: texto ? JSON.parse(texto) : null,
      autorizacao: req.headers.get('authorization') ?? '',
    };
    mundo.chamadas.push(chamada);

    if (chamada.caminho === '/auth/v1/user') {
      const u = donoDoToken(mundo, chamada.autorizacao);
      return u
        ? json({ id: u.id, aud: 'authenticated', email: `${u.id}@teste.invalid` })
        : json({ message: 'invalid token' }, 401);
    }
    if (chamada.caminho === '/rest/v1/user_roles') {
      const id = url.searchParams.get('user_id')?.replace('eq.', '');
      const u = Object.values(mundo.usuarios).find((x) => x.id === id);
      return json((u?.papeis ?? []).map((role) => ({ role })));
    }
    const resposta = mundo.responder(chamada);
    if (resposta) return resposta;
    if (chamada.caminho === '/rest/v1/rpc/check_edge_rate_limit') {
      return json([{ allowed: true, remaining: 50, reset_at: new Date(Date.now() + 60_000) }]);
    }
    return json([]);
  }) as typeof fetch;

  let handler: Handler | undefined;
  const original = Object.getOwnPropertyDescriptor(Deno, 'serve')!;
  Object.defineProperty(Deno, 'serve', {
    configurable: true,
    writable: true,
    value: (h: Handler) => {
      handler = h;
      return {};
    },
  });
  try {
    await import(modulo);
  } finally {
    Object.defineProperty(Deno, 'serve', original);
  }
  if (!handler) throw new Error(`${modulo} não registrou handler em Deno.serve`);
  return { handler, mundo };
}

export const PESSOAS: Record<string, Usuario> = {
  dev: { id: '00000000-0000-4000-a000-000000000001', papeis: ['dev'] },
  admin: { id: '00000000-0000-4000-a000-000000000002', papeis: ['admin'] },
  supervisor: { id: '00000000-0000-4000-a000-000000000003', papeis: ['supervisor'] },
  vendedor: { id: '00000000-0000-4000-a000-00000000000a', papeis: ['vendedor'] },
};
