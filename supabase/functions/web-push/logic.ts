/**
 * Regras do envio: preferência por categoria, horário de silêncio, o que vai no aviso
 * (só título genérico e rota — nunca o texto da notificação) e o que fazer com cada resposta.
 */
import type { PushOutcome, PushTarget } from '../_shared/web-push.ts';

export type PreferenceCategory = 'marketing' | 'security' | 'system';

export interface PendingRow {
  notification_id: string;
  device_id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  category: string | null;
  type: string | null;
  action_url: string | null;
  /** Já saiu aviso desta categoria para este aparelho há pouco. */
  recent: boolean;
}

export interface PushPayload {
  title: string;
  url: string;
  tag: string;
}

export interface QuietHours {
  enabled: boolean;
  start: string;
  end: string;
}

export type DeliveryStatus = 'coalesced' | 'failed' | 'gone' | 'sent' | 'skipped';

export interface DispatchDeps {
  claim: () => Promise<PendingRow[]>;
  /** Chaves `usuario:categoria` com push desligado. */
  pushDisabled: (userIds: string[]) => Promise<Set<string>>;
  quietHours: (userIds: string[]) => Promise<Map<string, QuietHours>>;
  send: (target: PushTarget, payload: PushPayload, urgent: boolean) => Promise<PushOutcome>;
  record: (deviceId: string, notificationIds: string[], status: DeliveryStatus) => Promise<void>;
  /** Devolve à fila o que com certeza não saiu. */
  release: (deviceId: string, notificationIds: string[]) => Promise<void>;
  deactivate: (deviceId: string) => Promise<void>;
  markDevice: (deviceId: string, ok: boolean) => Promise<void>;
}

export interface DispatchSummary {
  claimed: number;
  sent: number;
  skipped: number;
  gone: number;
  failed: number;
  retry: number;
}

export function preferenceCategory(category: string | null): PreferenceCategory {
  if (category === 'security' || category === 'access_denied') return 'security';
  if (category === 'marketing') return 'marketing';
  return 'system';
}

export function readQuietHours(preferences: unknown): QuietHours {
  const value = typeof preferences === 'object' && preferences !== null ? preferences : {};
  const text = (key: string): string => {
    const found: unknown = Reflect.get(value, key);
    return typeof found === 'string' && /^\d{2}:\d{2}/.test(found) ? found.slice(0, 5) : '';
  };
  return {
    enabled: Reflect.get(value, 'dnd_enabled') === true,
    start: text('dnd_start'),
    end: text('dnd_end'),
  };
}

/** O usuário digita a hora de Brasília; o servidor roda em UTC. */
export function isQuietNow(quiet: QuietHours | undefined, now: Date): boolean {
  if (!quiet?.enabled || !quiet.start || !quiet.end) return false;
  const current = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'America/Sao_Paulo',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(now);
  return quiet.start <= quiet.end
    ? current >= quiet.start && current < quiet.end
    : current >= quiet.start || current < quiet.end;
}

/** Só caminho interno, sem busca nem âncora: podem carregar nome de cliente. */
export function safeRoute(actionUrl: string | null): string {
  if (!actionUrl || !actionUrl.startsWith('/') || actionUrl.startsWith('//')) return '/';
  const path = actionUrl.split(/[?#]/)[0];
  return path && /^[A-Za-z0-9/_-]+$/.test(path) ? path : '/';
}

const TITLES: Record<string, string> = {
  access_denied: 'Aviso de segurança',
  integrations: 'Aviso de integração',
  orders: 'Novidade em um pedido',
  quotes: 'Novidade em um orçamento',
  security: 'Aviso de segurança',
};

export function buildPayload(rows: PendingRow[]): PushPayload {
  const [first, ...rest] = rows;
  if (!first || rest.length > 0) {
    return { title: `${rows.length} avisos novos no Promo Gifts`, url: '/', tag: 'avisos' };
  }
  return {
    title: TITLES[first.category ?? ''] ?? 'Novo aviso no Promo Gifts',
    url: safeRoute(first.action_url),
    tag: `aviso-${preferenceCategory(first.category)}`,
  };
}

export async function dispatchPending(deps: DispatchDeps, now: Date): Promise<DispatchSummary> {
  const rows = await deps.claim();
  const summary: DispatchSummary = {
    claimed: rows.length,
    sent: 0,
    skipped: 0,
    gone: 0,
    failed: 0,
    retry: 0,
  };
  if (rows.length === 0) return summary;

  const userIds = [...new Set(rows.map((row) => row.user_id))];
  const [disabled, quiet] = await Promise.all([
    deps.pushDisabled(userIds),
    deps.quietHours(userIds),
  ]);

  const byDevice = new Map<string, PendingRow[]>();
  for (const row of rows) {
    byDevice.set(row.device_id, [...(byDevice.get(row.device_id) ?? []), row]);
  }

  for (const [deviceId, deviceRows] of byDevice) {
    const wanted: PendingRow[] = [];
    const skipped: PendingRow[] = [];
    const coalesced: PendingRow[] = [];
    for (const row of deviceRows) {
      const urgent = row.type === 'urgent';
      // `emails` é o registro de um e-mail que o próprio usuário mandou.
      const muted =
        row.category === 'emails' ||
        disabled.has(`${row.user_id}:${preferenceCategory(row.category)}`) ||
        (!urgent && isQuietNow(quiet.get(row.user_id), now));
      if (muted) skipped.push(row);
      else if (row.recent && !urgent) coalesced.push(row);
      else wanted.push(row);
    }

    const ids = (list: PendingRow[]) => list.map((row) => row.notification_id);
    if (skipped.length) await deps.record(deviceId, ids(skipped), 'skipped');
    if (coalesced.length) await deps.record(deviceId, ids(coalesced), 'coalesced');
    summary.skipped += skipped.length + coalesced.length;

    const [first] = wanted;
    if (!first) continue;
    const outcome = await deps.send(
      { endpoint: first.endpoint, p256dh: first.p256dh, auth: first.auth },
      buildPayload(wanted),
      wanted.some((row) => row.type === 'urgent'),
    );
    summary[outcome] += 1;
    if (outcome === 'retry') {
      await deps.release(deviceId, ids(wanted));
      continue;
    }
    await deps.record(deviceId, ids(wanted), outcome);
    if (outcome === 'gone') await deps.deactivate(deviceId);
    else await deps.markDevice(deviceId, outcome === 'sent');
  }
  return summary;
}
