import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { loadHandler } from '../_shared/handler-harness.ts';

let origin: (url: URL) => Response = () => new Response(null, { status: 404 });

const { handler, calls } = await loadHandler(
  new URL('./index.ts', import.meta.url).href,
  {
    SUPABASE_URL: 'http://supabase.stub',
    SUPABASE_SERVICE_ROLE_KEY: 'service-stub',
    IMAGE_PROXY_MAX_BYTES: '1000',
  },
  ({ url }) => {
    if (url.hostname !== 'supabase.stub') return origin(url);
    return url.pathname.endsWith('/check_rate_limit') ? { allowed: true } : new Response('null');
  },
);

const ask = (target: string) =>
  handler(new Request(`https://edge.local/image-proxy?url=${encodeURIComponent(target)}`, {
    headers: {
      'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140.0 Safari/537.36',
      accept: 'image/*',
      'accept-language': 'pt-BR',
      'cf-connecting-ip': '203.0.113.9',
    },
  }));

const image = (bytes: number) => {
  // Em pedaços e sem content-length: o tamanho só aparece lendo.
  let sent = 0;
  return new Response(
    new ReadableStream({
      pull(controller) {
        if (sent >= bytes) return controller.close();
        const size = Math.min(300, bytes - sent);
        controller.enqueue(new Uint8Array(size));
        sent += size;
      },
    }),
    { headers: { 'content-type': 'image/png' } },
  );
};

const redirect = (to: string) => new Response(null, { status: 302, headers: { location: to } });
const opts = { sanitizeOps: false, sanitizeResources: false };
const START = 'https://cdn.xbzbrindes.com.br/a.png';

Deno.test({ name: 'imagem dentro do limite passa inteira', ...opts, fn: async () => {
  origin = () => image(900);
  const res = await ask(START);
  assertEquals([res.status, (await res.arrayBuffer()).byteLength], [200, 900]);
}});

Deno.test({ name: 'imagem maior que o limite é cortada durante a leitura', ...opts, fn: async () => {
  origin = () => image(5000);
  const res = await ask(START);
  await res.body?.cancel();
  assertEquals(res.status, 413);
}});

Deno.test({ name: 'redirecionamento dentro da lista é seguido', ...opts, fn: async () => {
  origin = (url) => (url.pathname === '/a.png' ? redirect('https://www.xbzbrindes.com.br/b.png') : image(10));
  const res = await ask(START);
  assertEquals([res.status, (await res.arrayBuffer()).byteLength], [200, 10]);
}});

Deno.test({ name: 'redirecionamento para fora da lista é recusado sem chamar o destino', ...opts, fn: async () => {
  for (const destino of ['https://exemplo.com/x.png', 'http://169.254.169.254/latest']) {
    origin = () => redirect(destino);
    const res = await ask(START);
    await res.body?.cancel();
    assertEquals(res.status, 403, destino);
    assertEquals(calls.some((c) => c.url.hostname === new URL(destino).hostname), false, destino);
  }
}});
