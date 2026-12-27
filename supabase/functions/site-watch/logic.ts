/**
 * Vigia de disponibilidade: o que é queda, quando avisar e como conferir cada alvo.
 * Queda = 2 falhas seguidas; lembrete no máximo a cada hora; um aviso na volta.
 */
import type { Alert, AlertChannel, ChannelStatus } from './channels.ts';

export type Target = 'api' | 'publicacao' | 'site';
export type EventKind = 'lembrete' | 'queda' | 'volta';

export interface ProbeResult {
  /** `null` = não deu para saber; não conta como queda nem como volta. */
  ok: boolean | null;
  detail: string;
}

export interface TargetState {
  target: Target;
  status: 'down' | 'up';
  failures: number;
  failing_since: string | null;
  last_alert_at: string | null;
  last_check_at: string;
  last_detail: string;
}

export interface WatchEvent {
  target: Target;
  kind: EventKind;
  detail: string;
}

export type Fetcher = (url: string, init?: RequestInit) => Promise<Response>;

const FAILURES_TO_ALERT = 2;
const REMINDER_MS = 60 * 60 * 1000;

export const TARGET_LABEL: Record<Target, string> = {
  api: 'Porta de saúde (login e banco)',
  publicacao: 'Última publicação',
  site: 'Site',
};

export function evaluate(
  previous: TargetState | undefined,
  target: Target,
  result: ProbeResult,
  now: Date,
): { state: TargetState; event: WatchEvent | null } {
  const at = now.toISOString();
  const state: TargetState = previous
    ? { ...previous, last_check_at: at, last_detail: result.detail }
    : {
        target,
        status: 'up',
        failures: 0,
        failing_since: null,
        last_alert_at: null,
        last_check_at: at,
        last_detail: result.detail,
      };
  const event = (kind: EventKind) => ({ target, kind, detail: result.detail });

  if (result.ok === null) return { state, event: null };
  if (result.ok) {
    const recovered = state.status === 'down';
    state.status = 'up';
    state.failures = 0;
    state.failing_since = null;
    state.last_alert_at = null;
    return { state, event: recovered ? event('volta') : null };
  }

  state.failures += 1;
  state.failing_since ??= at;
  if (state.status === 'up') {
    if (state.failures < FAILURES_TO_ALERT) return { state, event: null };
    state.status = 'down';
    state.last_alert_at = at;
    return { state, event: event('queda') };
  }
  if (now.getTime() - Date.parse(state.last_alert_at ?? at) < REMINDER_MS) {
    return { state, event: null };
  }
  state.last_alert_at = at;
  return { state, event: event('lembrete') };
}

async function probeUrl(fetcher: Fetcher, url: string, expected?: string): Promise<ProbeResult> {
  try {
    const response = await fetcher(url, { headers: { 'Cache-Control': 'no-cache' } });
    const text = await response.text();
    if (!response.ok) return { ok: false, detail: `HTTP ${response.status}` };
    if (expected && !text.includes(expected)) {
      return { ok: false, detail: 'página sem o conteúdo esperado' };
    }
    return { ok: true, detail: `HTTP ${response.status}` };
  } catch {
    return { ok: false, detail: 'sem resposta' };
  }
}

export const probeSite = (fetcher: Fetcher, siteUrl: string) =>
  probeUrl(fetcher, new URL('/', siteUrl).href, 'id="root"');

export const probeApi = (fetcher: Fetcher, siteUrl: string) =>
  probeUrl(fetcher, new URL('/api/ready', siteUrl).href);

/** A Vercel registra cada publicação de produção como "deployment" no GitHub. */
export async function probeDeployment(
  fetcher: Fetcher,
  repo: string,
  token: string | null,
): Promise<ProbeResult> {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'promo-gifts-site-watch',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
  const first = async (path: string): Promise<Record<string, unknown> | null> => {
    const response = await fetcher(`https://api.github.com/repos/${repo}/${path}`, { headers });
    if (!response.ok) {
      await response.body?.cancel();
      throw new Error(`GitHub HTTP ${response.status}`);
    }
    const list: unknown = await response.json();
    const item: unknown = Array.isArray(list) ? list[0] : null;
    return typeof item === 'object' && item !== null ? { ...item } : null;
  };
  try {
    const deployment = await first('deployments?environment=Production&per_page=1');
    if (!deployment) return { ok: null, detail: 'nenhuma publicação encontrada' };
    const status = await first(`deployments/${deployment.id}/statuses?per_page=1`);
    const version = String(deployment.sha ?? '').slice(0, 7);
    if (status?.state === 'success') return { ok: true, detail: `versão ${version} publicada` };
    if (status?.state === 'failure' || status?.state === 'error') {
      return { ok: false, detail: `publicação da versão ${version} falhou` };
    }
    return { ok: null, detail: `publicação da versão ${version} em andamento` };
  } catch (error) {
    return { ok: null, detail: error instanceof Error ? error.message : 'GitHub sem resposta' };
  }
}

export function buildAlert(events: WatchEvent[], statusUrl: string): Alert {
  const verb: Record<EventKind, string> = {
    lembrete: 'continua fora',
    queda: 'fora do ar',
    volta: 'voltou',
  };
  const failed = events.some((event) => event.kind !== 'volta');
  return {
    subject: `${failed ? 'Alerta' : 'Recuperado'}: Promo Gifts — ${events
      .map((event) => `${TARGET_LABEL[event.target]} ${verb[event.kind]}`)
      .join('; ')}`,
    lines: [
      ...events.map(
        (event) => `${TARGET_LABEL[event.target]}: ${verb[event.kind]} (${event.detail})`,
      ),
      `Situação atual: ${statusUrl}`,
    ],
  };
}

export interface WatchDeps {
  probes: Record<Target, () => Promise<ProbeResult>>;
  loadStates: () => Promise<TargetState[]>;
  saveStates: (states: TargetState[]) => Promise<void>;
  channels: AlertChannel[];
  addEvents: (events: WatchEvent[], delivery: Record<string, ChannelStatus>) => Promise<void>;
  statusUrl: string;
}

export async function runWatch(deps: WatchDeps, now: Date) {
  const previous = await deps.loadStates();
  const targets: Target[] = ['site', 'api', 'publicacao'];
  const results = await Promise.all(
    targets.map(async (target) => ({ target, result: await deps.probes[target]() })),
  );
  const evaluated = results.map(({ target, result }) =>
    evaluate(
      previous.find((state) => state.target === target),
      target,
      result,
      now,
    ),
  );
  // O estado é gravado antes do envio: se o envio travar, o aviso não se repete a cada rodada.
  await deps.saveStates(evaluated.map((item) => item.state));

  const events = evaluated.flatMap((item) => (item.event ? [item.event] : []));
  const delivery: Record<string, ChannelStatus> = {};
  if (events.length > 0) {
    const alert = buildAlert(events, deps.statusUrl);
    for (const channel of deps.channels) {
      delivery[channel.name] = await channel.send(alert).catch((): ChannelStatus => 'falhou');
    }
    await deps.addEvents(events, delivery);
  }
  return { states: evaluated.map((item) => item.state), events, delivery };
}
