/**
 * Carrega o `index.ts` real de uma edge com `Deno.serve` e `fetch` substituídos:
 * nenhuma rede, nenhum banco. Só para testes, um processo por arquivo.
 */
export type Handler = (req: Request) => Response | Promise<Response>;

export interface Call {
  method: string;
  url: URL;
  body: string;
}

/** `route` devolve o corpo JSON da resposta, ou uma `Response` quando o status importa. */
export async function loadHandler(
  modulePath: string,
  env: Record<string, string>,
  route: (call: Call) => unknown,
): Promise<{ handler: Handler; calls: Call[] }> {
  for (const [name, value] of Object.entries(env)) Deno.env.set(name, value);
  // Mesmo escape do `fetch`: o SSRF guard resolve DNS com `Deno.resolveDns`, que
  // também sai pela rede. Sem isto qualquer chamada externa mockada morre em
  // "Host nao resolve" e o handler cai no 500 genérico.
  Object.defineProperty(Deno, 'resolveDns', {
    configurable: true,
    writable: true,
    value: () => Promise.resolve(['93.184.216.34']),
  });
  const calls: Call[] = [];
  let handler: Handler | undefined;
  Object.defineProperty(Deno, 'serve', {
    configurable: true,
    value: (h: Handler) => {
      handler = h;
      return { finished: Promise.resolve(), shutdown: () => Promise.resolve() };
    },
  });
  globalThis.fetch = async (input: Request | URL | string, init?: RequestInit) => {
    const req = new Request(input, init);
    const call = { method: req.method, url: new URL(req.url), body: await req.text() };
    calls.push(call);
    const out = route(call);
    if (out instanceof Response) return out;
    return new Response(JSON.stringify(out === undefined ? [] : out), {
      headers: { 'Content-Type': 'application/json' },
    });
  };
  await import(modulePath);
  if (!handler) throw new Error(`${modulePath} não registrou Deno.serve`);
  return { handler, calls };
}
