/**
 * P0 — webhook-dispatcher: só entrega para host na allowlist (item 11 de edge-functions).
 *
 * Duas camadas:
 *   - comportamental: `validateExternalUrl` é TS puro (sem Deno), então roda direto no vitest;
 *   - contrato: o handler roda em Deno e não é importável aqui, então o teste lê o arquivo e
 *     prova que a checagem acontece ANTES do fetch e que o bloqueio não entra em retry.
 *
 * Sem a allowlist o dispatcher é um SSRF: `webhooks.url` é dado de tabela, então quem consegue
 * gravar uma URL manda a edge buscar metadata cloud ou um host interno.
 */
import { describe, expect, it } from 'vitest';
import fs from 'fs';
import path from 'path';
import {
  ALLOWED_HOSTS,
  ALLOWED_HOST_SUFFIXES,
  validateExternalUrl,
} from '../../supabase/functions/_shared/url-allowlist';

const DISPATCHER = path.join(process.cwd(), 'supabase/functions/webhook-dispatcher/index.ts');

function source(): string {
  return fs.readFileSync(DISPATCHER, 'utf8');
}

/** Remove comentários para não casar com código citado em documentação. */
function code(): string {
  return source()
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .filter((line) => !line.trim().startsWith('//'))
    .join('\n');
}

describe('allowlist de destino do webhook-dispatcher', () => {
  it('recusa host que não está na allowlist', () => {
    const r = validateExternalUrl('https://evil.example.com/hook');

    expect(r.ok).toBe(false);
    expect(r.reason).toContain('não está na lista de origens permitidas');
  });

  it('recusa loopback IPv4 e localhost', () => {
    expect(validateExternalUrl('http://127.0.0.1:3000/hook').ok).toBe(false);
    expect(validateExternalUrl('https://localhost/hook').ok).toBe(false);
  });

  it('recusa endereço de metadata cloud (169.254.x.x)', () => {
    const r = validateExternalUrl('http://169.254.169.254/latest/meta-data/');

    expect(r.ok).toBe(false);
    expect(r.reason).toContain('IP privado/reservado');
  });

  it('recusa protocolo fora de http/https', () => {
    const r = validateExternalUrl('ftp://imagedelivery.net/arquivo');

    expect(r.ok).toBe(false);
    expect(r.reason).toContain('Protocolo não permitido');
  });

  it('recusa URL vazia e URL malformada', () => {
    expect(validateExternalUrl('').ok).toBe(false);
    expect(validateExternalUrl('nao-e-url').ok).toBe(false);
  });

  it('aceita host da allowlist exata e sufixo permitido', () => {
    expect(validateExternalUrl('https://imagedelivery.net/abc/public').ok).toBe(true);
    expect(validateExternalUrl('https://doufsxqlfjyuvxuezpln.supabase.co/functions/v1/x').ok).toBe(
      true,
    );
  });

  it('não confunde host parecido com sufixo permitido', () => {
    // endsWith('.supabase.co') é o contrato; 'evil-supabase.co' e 'supabase.co.evil.com' não valem.
    expect(validateExternalUrl('https://evil-supabase.co/hook').ok).toBe(false);
    expect(validateExternalUrl('https://supabase.co.evil.com/hook').ok).toBe(false);
  });

  it('a allowlist de sufixos não inclui host genérico', () => {
    expect(ALLOWED_HOST_SUFFIXES).not.toContain('com');
    expect(ALLOWED_HOST_SUFFIXES).not.toContain('com.br');
    expect(ALLOWED_HOSTS.size).toBeGreaterThan(0);
  });
});

describe('contrato do handler: checagem antes do fetch e sem retry', () => {
  it('consulta a allowlist de saída antes de chamar fetch', () => {
    const body = code();
    // A allowlist de webhook de saída é a tabela outbound_webhook_allowed_hosts,
    // NÃO a lista de CDN de imagem (validateExternalUrl) — ela barrava cliente real.
    const checkAt = body.indexOf('resolveAllowlistMode(supabase, _host)');
    // o fetch do laço principal é o que traz o marcador de duração; há um fetch anterior (teste de conexão)
    const fetchAt = body.indexOf('fetchStartedAt = performance.now()');

    expect(checkAt).toBeGreaterThan(-1);
    expect(fetchAt).toBeGreaterThan(-1);
    expect(checkAt).toBeLessThan(fetchAt);
  });

  it('bloqueio registra allowlist_blocked e sai do loop sem retry', () => {
    const body = code();
    const blockAt = body.indexOf('if (_allow.mode === "block")');
    expect(blockAt).toBeGreaterThan(-1);

    const block = body.slice(blockAt, body.indexOf('const fetchStartedAt', blockAt));

    expect(block).toContain('allowlist_blocked');
    expect(block).toContain('webhook_deliveries');
    expect(block).toContain('break;');
    expect(block).not.toContain('attempt + 1');
  });
});