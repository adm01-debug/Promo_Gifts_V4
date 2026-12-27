import { assert, assertEquals } from 'jsr:@std/assert@1';
import {
  b64urlDecode,
  b64urlEncode,
  encryptPayload,
  importEcdhKeyPair,
  isAllowedPushEndpoint,
  outcomeFromStatus,
  sendWebPush,
  vapidAuthorization,
} from './web-push.ts';

// Vetor oficial da RFC 8291, apêndice A (valores públicos de exemplo, não são chaves do projeto).
const UA_PUBLIC =
  'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4';
const AUTH = 'BTBZMqHH6r4Tts7J_aSIgg';
const AS_PUBLIC =
  'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8';
const AS_PRIVATE = 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw';
const SALT = 'DGv6ra1nlYgDCS1FRnbzlw';
const EXPECTED =
  'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN';

const target = {
  endpoint: 'https://fcm.googleapis.com/fcm/send/abc',
  p256dh: UA_PUBLIC,
  auth: AUTH,
};

async function testVapid() {
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, [
    'sign',
    'verify',
  ]);
  const jwk = await crypto.subtle.exportKey('jwk', pair.privateKey);
  const raw = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
  return {
    pair,
    keys: { publicKey: b64urlEncode(raw), privateKey: jwk.d!, subject: 'mailto:teste@example.com' },
  };
}

Deno.test('cifra aes128gcm igual ao vetor da RFC 8291', async () => {
  const body = await encryptPayload(
    new TextEncoder().encode('When I grow up, I want to be a watermelon'),
    target,
    { salt: b64urlDecode(SALT), serverKeys: await importEcdhKeyPair(AS_PUBLIC, AS_PRIVATE) },
  );
  assertEquals(b64urlEncode(body), EXPECTED);
});

Deno.test('identificação VAPID assina o destino e não vaza a chave privada', async () => {
  const { pair, keys } = await testVapid();
  const header = await vapidAuthorization(target.endpoint, keys, 1_000_000_000_000);
  const match = /^vapid t=([\w-]+)\.([\w-]+)\.([\w-]+), k=([\w-]+)$/.exec(header);
  assert(match);
  const [, head, claims, signature, publicKey] = match;
  assertEquals(publicKey, keys.publicKey);
  assertEquals(JSON.parse(new TextDecoder().decode(b64urlDecode(claims!))), {
    aud: 'https://fcm.googleapis.com',
    exp: 1_000_000_000 + 43_200,
    sub: keys.subject,
  });
  assert(
    await crypto.subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' },
      pair.publicKey,
      b64urlDecode(signature!),
      new TextEncoder().encode(`${head}.${claims}`),
    ),
  );
  assert(!header.includes(keys.privateKey));
});

Deno.test('só aceita os serviços de push conhecidos', () => {
  for (const ok of [
    target.endpoint,
    'https://updates.push.services.mozilla.com/wpush/v2/x',
    'https://web.push.apple.com/Qx',
    'https://db5p.notify.windows.com/w/?token=x',
  ])
    assert(isAllowedPushEndpoint(ok), ok);
  for (const bad of [
    'http://fcm.googleapis.com/x',
    'https://fcm.googleapis.com.evil.example/x',
    'https://user@fcm.googleapis.com/x',
    'https://fcm.googleapis.com:8443/x',
    'https://169.254.169.254/latest',
    'nada',
  ])
    assert(!isAllowedPushEndpoint(bad), bad);
});

Deno.test('resposta do serviço vira destino do aparelho', () => {
  assertEquals([201, 404, 410, 429, 503, 403].map(outcomeFromStatus), [
    'sent',
    'gone',
    'gone',
    'retry',
    'retry',
    'failed',
  ]);
});

Deno.test('envio manda o corpo cifrado sem seguir redirecionamento', async () => {
  const { keys } = await testVapid();
  const calls: { url: string; init: RequestInit }[] = [];
  const outcome = await sendWebPush(target, { title: 'Teste', url: '/' }, keys, {
    fetcher: (url, init) => {
      calls.push({ url, init });
      return Promise.resolve(new Response(null, { status: 410 }));
    },
  });
  assertEquals(outcome, 'gone');
  const [call] = calls;
  assert(call);
  assertEquals(call.url, target.endpoint);
  assertEquals(call.init.redirect, 'manual');
  assertEquals(new Headers(call.init.headers).get('Content-Encoding'), 'aes128gcm');
  assert(!new TextDecoder().decode(call.init.body as Uint8Array).includes('Teste'));
});

Deno.test('endereço fora da lista nem sai do servidor', async () => {
  const { keys } = await testVapid();
  const outcome = await sendWebPush({ ...target, endpoint: 'https://example.com/x' }, {}, keys, {
    fetcher: () => Promise.reject(new Error('não devia chamar')),
  });
  assertEquals(outcome, 'failed');
});
