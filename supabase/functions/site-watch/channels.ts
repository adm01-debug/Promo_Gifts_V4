/**
 * Canais de aviso da vigia. É o ÚNICO lugar para acrescentar outro (ex.: chat interno do Zapp,
 * quando a porta dele existir): implemente `AlertChannel` e inclua em `alertChannels`.
 */
export interface Alert {
  subject: string;
  lines: string[];
}

export type ChannelStatus = 'enviado' | 'falhou' | 'sem_chave' | 'sem_destino';

export interface AlertChannel {
  name: string;
  send: (alert: Alert) => Promise<ChannelStatus>;
}

export interface EmailChannelDeps {
  /** Endereço configurado em `system_settings.ops_alert_config`. */
  to: string | null;
  resendKey: () => Promise<string | null>;
  fetcher: (url: string, init: RequestInit) => Promise<Response>;
}

const escapeHtml = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function emailChannel(deps: EmailChannelDeps): AlertChannel {
  return {
    name: 'email',
    send: async (alert) => {
      if (!deps.to) return 'sem_destino';
      const key = await deps.resendKey();
      if (!key) return 'sem_chave';
      const response = await deps.fetcher('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from: 'Promo Gifts <noreply@promobrindes.com.br>',
          to: [deps.to],
          subject: alert.subject,
          html: alert.lines.map((line) => `<p>${escapeHtml(line)}</p>`).join(''),
        }),
      });
      await response.body?.cancel();
      return response.ok ? 'enviado' : 'falhou';
    },
  };
}

export function alertChannels(email: EmailChannelDeps): AlertChannel[] {
  return [emailChannel(email)];
}
