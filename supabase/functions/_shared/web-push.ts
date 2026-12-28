/**
 * Web Push só com WebCrypto: corpo aes128gcm (RFC 8291/8188) e identificação VAPID (RFC 8292).
 * O destino vem do navegador do usuário, então só os serviços de push conhecidos são aceitos.
 */
import { fetchWithBreaker } from './external-fetch.ts';

export interface PushTarget {
  endpoint: string;
  p256dh: string;
  auth: string;
}

export interface VapidKeys {
  publicKey: string;
  privateKey: string;
  subject: string;
}

export type PushOutcome = 'failed' | 'gone' | 'retry' | 'sent';

export type PushFetcher = (url: string, init: RequestInit) => Promise<Response>;

const PUSH_HOSTS = [
  /^fcm\.googleapis\.com$/,
  /^([a-z0-9-]+\.)*push\.services\.mozilla\.com$/,
  /^([a-z0-9-]+\.)*notify\.windows\.com$/,
  /^([a-z0-9-]+\.)*push\.apple\.com$/,
];

const RECORD_SIZE = 4096;
const encoder = new TextEncoder();

export function isAllowedPushEndpoint(endpoint: string): boolean {
  if (!URL.canParse(endpoint)) return false;
  const url = new URL(endpoint);
  if (url.protocol !== 'https:' || url.port || url.username || url.password) return false;
  return PUSH_HOSTS.some((host) => host.test(url.hostname));
}

export function b64urlDecode(value: string): Uint8Array<ArrayBuffer> {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '='));
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

export function b64urlEncode(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function concat(...parts: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

async function hkdf(
  ikm: Uint8Array<ArrayBuffer>,
  salt: Uint8Array<ArrayBuffer>,
  info: Uint8Array<ArrayBuffer>,
  length: number,
): Promise<Uint8Array<ArrayBuffer>> {
  const key = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'HKDF', hash: 'SHA-256', salt, info },
    key,
    length * 8,
  );
  return new Uint8Array(bits);
}

/** Par de chaves P-256 no formato bruto do Web Push (ponto de 65 bytes + escalar de 32). */
function privateJwk(publicKey: Uint8Array, privateKey: string): JsonWebKey {
  return {
    kty: 'EC',
    crv: 'P-256',
    d: privateKey,
    x: b64urlEncode(publicKey.slice(1, 33)),
    y: b64urlEncode(publicKey.slice(33, 65)),
    ext: true,
  };
}

export async function importEcdhKeyPair(publicKey: string, privateKey: string) {
  const raw = b64urlDecode(publicKey);
  const algorithm = { name: 'ECDH', namedCurve: 'P-256' };
  return {
    publicKey: await crypto.subtle.importKey('raw', raw, algorithm, true, []),
    privateKey: await crypto.subtle.importKey(
      'jwk',
      privateJwk(raw, privateKey),
      algorithm,
      false,
      ['deriveBits'],
    ),
  };
}

export async function encryptPayload(
  plaintext: Uint8Array,
  target: Pick<PushTarget, 'auth' | 'p256dh'>,
  fixed?: { salt: Uint8Array<ArrayBuffer>; serverKeys: CryptoKeyPair },
): Promise<Uint8Array<ArrayBuffer>> {
  const uaPublic = b64urlDecode(target.p256dh);
  const authSecret = b64urlDecode(target.auth);
  if (uaPublic.length !== 65 || authSecret.length !== 16) throw new Error('chave_invalida');

  const algorithm = { name: 'ECDH', namedCurve: 'P-256' };
  const serverKeys =
    fixed?.serverKeys ?? (await crypto.subtle.generateKey(algorithm, true, ['deriveBits']));
  const salt = fixed?.salt ?? crypto.getRandomValues(new Uint8Array(16));
  const asPublic = new Uint8Array(await crypto.subtle.exportKey('raw', serverKeys.publicKey));

  const uaKey = await crypto.subtle.importKey('raw', uaPublic, algorithm, false, []);
  const shared = new Uint8Array(
    await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, serverKeys.privateKey, 256),
  );
  const ikm = await hkdf(
    shared,
    authSecret,
    concat(encoder.encode('WebPush: info\0'), uaPublic, asPublic),
    32,
  );
  const cek = await hkdf(ikm, salt, encoder.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(ikm, salt, encoder.encode('Content-Encoding: nonce\0'), 12);

  const aesKey = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const ciphertext = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv: nonce },
      aesKey,
      concat(plaintext, new Uint8Array([2])),
    ),
  );

  const header = new Uint8Array(21);
  header.set(salt, 0);
  new DataView(header.buffer).setUint32(16, RECORD_SIZE);
  header[20] = asPublic.length;
  return concat(header, asPublic, ciphertext);
}

export async function vapidAuthorization(
  endpoint: string,
  vapid: VapidKeys,
  nowMs = Date.now(),
): Promise<string> {
  const header = { typ: 'JWT', alg: 'ES256' };
  const claims = {
    aud: new URL(endpoint).origin,
    exp: Math.floor(nowMs / 1000) + 12 * 60 * 60,
    sub: vapid.subject,
  };
  const part = (value: unknown) => b64urlEncode(encoder.encode(JSON.stringify(value)));
  const unsigned = `${part(header)}.${part(claims)}`;
  const key = await crypto.subtle.importKey(
    'jwk',
    privateJwk(b64urlDecode(vapid.publicKey), vapid.privateKey),
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign'],
  );
  const signature = new Uint8Array(
    await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, encoder.encode(unsigned)),
  );
  return `vapid t=${unsigned}.${b64urlEncode(signature)}, k=${vapid.publicKey}`;
}

export function outcomeFromStatus(status: number): PushOutcome {
  if (status >= 200 && status < 300) return 'sent';
  if (status === 404 || status === 410) return 'gone';
  if (status === 429 || status >= 500) return 'retry';
  return 'failed';
}

export async function sendWebPush(
  target: PushTarget,
  payload: unknown,
  vapid: VapidKeys,
  options: { urgent?: boolean; fetcher?: PushFetcher } = {},
): Promise<PushOutcome> {
  if (!isAllowedPushEndpoint(target.endpoint)) return 'failed';
  const fetcher =
    options.fetcher ??
    ((url: string, init: RequestInit) => fetchWithBreaker('web-push', url, init));
  try {
    const body = await encryptPayload(encoder.encode(JSON.stringify(payload)), target);
    const response = await fetcher(target.endpoint, {
      method: 'POST',
      redirect: 'manual',
      headers: {
        Authorization: await vapidAuthorization(target.endpoint, vapid),
        'Content-Encoding': 'aes128gcm',
        'Content-Type': 'application/octet-stream',
        TTL: '3600',
        Urgency: options.urgent ? 'high' : 'normal',
      },
      body,
    });
    await response.body?.cancel();
    return outcomeFromStatus(response.status);
  } catch (error) {
    // Disjuntor aberto garante que nada saiu; nos demais erros não dá para saber.
    return error instanceof Error && error.name === 'CircuitOpenError' ? 'retry' : 'failed';
  }
}
