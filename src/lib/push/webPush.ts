/**
 * Lado do navegador do Web Push: o que este aparelho suporta e a inscrição no serviço de push.
 * A permissão só é pedida dentro de `subscribeThisDevice`, que roda no clique do usuário.
 */
export type PushSupport = 'ios-needs-install' | 'supported' | 'unsupported';

export interface DeviceSubscription {
  endpoint: string;
  p256dh: string;
  auth: string;
}

export class PushPermissionError extends Error {
  constructor() {
    super('permissao_negada');
    this.name = 'PushPermissionError';
  }
}

function isIos(): boolean {
  // iPadOS se apresenta como Mac; só ele tem toque.
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1)
  );
}

function isInstalled(): boolean {
  return (
    window.matchMedia?.('(display-mode: standalone)').matches === true ||
    Reflect.get(navigator, 'standalone') === true
  );
}

export function detectPushSupport(): PushSupport {
  // No iPhone o PushManager só existe com o app aberto pela tela de início.
  if (isIos() && !isInstalled()) return 'ios-needs-install';
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
    ? 'supported'
    : 'unsupported';
}

export function urlBase64ToBytes(value: string): Uint8Array<ArrayBuffer> {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '='));
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

export function deviceLabel(userAgent: string): string {
  const system = /iPhone/.test(userAgent)
    ? 'iPhone'
    : /iPad/.test(userAgent)
      ? 'iPad'
      : /Android/.test(userAgent)
        ? 'Android'
        : /Windows/.test(userAgent)
          ? 'Windows'
          : /Mac OS/.test(userAgent)
            ? 'Mac'
            : /Linux/.test(userAgent)
              ? 'Linux'
              : 'Aparelho';
  const browser = /Edg\//.test(userAgent)
    ? 'Edge'
    : /Firefox|FxiOS/.test(userAgent)
      ? 'Firefox'
      : /Chrome|CriOS/.test(userAgent)
        ? 'Chrome'
        : /Safari/.test(userAgent)
          ? 'Safari'
          : 'Navegador';
  return `${browser} em ${system}`;
}

async function registration(): Promise<ServiceWorkerRegistration> {
  // Em desenvolvimento o app não registra o worker; aqui é o mesmo `/sw.js`, nunca um segundo.
  if (!(await navigator.serviceWorker.getRegistration())) {
    await navigator.serviceWorker.register('/sw.js', { scope: '/' });
  }
  return navigator.serviceWorker.ready;
}

export async function currentEndpoint(): Promise<string | null> {
  const found = await navigator.serviceWorker.getRegistration();
  const subscription = await found?.pushManager.getSubscription();
  return subscription?.endpoint ?? null;
}

export async function subscribeThisDevice(publicKey: string): Promise<DeviceSubscription> {
  if ((await Notification.requestPermission()) !== 'granted') throw new PushPermissionError();
  const worker = await registration();
  const key = urlBase64ToBytes(publicKey);

  let subscription = await worker.pushManager.getSubscription();
  const currentKey = subscription?.options.applicationServerKey;
  if (subscription && currentKey && new Uint8Array(currentKey).toString() !== key.toString()) {
    // Chave do servidor trocada: a inscrição antiga nunca mais receberia nada.
    await subscription.unsubscribe();
    subscription = null;
  }
  subscription ??= await worker.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: key,
  });

  const { endpoint, keys } = subscription.toJSON();
  if (!endpoint || !keys?.p256dh || !keys.auth) throw new Error('inscricao_incompleta');
  return { endpoint, p256dh: keys.p256dh, auth: keys.auth };
}

export async function unsubscribeThisDevice(): Promise<void> {
  const found = await navigator.serviceWorker.getRegistration();
  const subscription = await found?.pushManager.getSubscription();
  await subscription?.unsubscribe();
}
