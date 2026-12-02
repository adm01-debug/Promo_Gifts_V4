import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Reporter } from '@playwright/test/reporter';

/**
 * P0 #11 (auditoria 2026-11-28) — tira segredo do relatório ANTES de ele virar
 * artefato.
 *
 * Por que não bastou desligar o trace: medido neste repo em 2026-12-02 com
 * Playwright 1.65.1, `trace: 'off'`, `video: 'off'` e teste falhando DEPOIS do
 * `fill`, a senha aparece 2x em `playwright-report/`. O canal é o anexo de
 * contexto de erro que o próprio matcher gera: quando uma asserção de locator
 * falha, o Playwright anexa um aria snapshot da página, e o campo de senha
 * aparece como `- textbox: <a senha digitada>` — mesmo com `type="password"`.
 * Isso vai para `playwright-report/data/<hash>.md` e para `results.json`, que
 * 27 workflows publicam como artefato (14 dias de retenção, visível a quem tem
 * leitura no repo).
 *
 * Também medido: `PLAYWRIGHT_NO_COPY_PROMPT=1` NÃO fecha esse canal. Ele só
 * desliga o snapshot de `_takePageSnapshot`; o do matcher passa por
 * `hasMatcherAriaSnapshot` (node_modules/playwright/lib/index.js:707-711) e
 * continua.
 *
 * Então a decisão é não depender do que o Playwright serializa: varre o
 * relatório no fim e troca o valor do segredo por um marcador. `onExit()` é o
 * último hook do ciclo — roda depois de `onEnd` e depois de todos os reporters
 * terem gravado (types/testReporter.d.ts:179-182), o que garante que o HTML e o
 * `results.json` já estão no disco.
 *
 * Nunca imprime o valor do segredo: só quantas vezes apareceu e em qual arquivo.
 */

/** Variáveis cujo VALOR não pode sobrar no relatório. */
const SECRET_ENV_VARS = [
  'E2E_USER_PASSWORD',
  'E2E_ADMIN_PASSWORD',
  'E2E_SELLER_PASSWORD',
  'E2E_MANAGER_PASSWORD',
  'E2E_DEV_PASSWORD',
  'E2E_PASSWORD',
  'E2E_CLEANUP_TOKEN',
  'SUPABASE_SERVICE_ROLE_KEY',
];

/** Pastas varridas (as que os workflows publicam). */
const SCAN_DIRS = ['playwright-report', 'test-results'];

/**
 * Só arquivo de texto. Trace e vídeo são zip/binário: substituir bytes ali
 * corromperia o arquivo, e no CI os dois estão desligados (playwright.config.ts).
 */
const TEXT_EXT = ['.md', '.json', '.html', '.txt', '.xml', '.log', '.csv'];

/**
 * Segredo curto demais aparece por acaso em hash, base64 e id, e trocar tudo
 * destruiria o relatório sem necessidade. 8 é o piso de qualquer senha real.
 */
const MIN_SECRET_LENGTH = 8;

const PLACEHOLDER = '***REDACTED-BY-redact-secrets-REPORTER***';

export function collectSecrets(
  env: Record<string, string | undefined> = process.env,
): string[] {
  const out = new Set<string>();
  for (const name of SECRET_ENV_VARS) {
    const value = env[name];
    if (typeof value === 'string' && value.trim().length >= MIN_SECRET_LENGTH) {
      out.add(value);
    }
  }
  // Maior primeiro: evita que a troca de um segredo que é prefixo de outro
  // deixe o resto do mais longo no arquivo.
  return [...out].sort((a, b) => b.length - a.length);
}

export function redactText(text: string, secrets: string[]): { text: string; hits: number } {
  let out = text;
  let hits = 0;
  for (const secret of secrets) {
    let index = out.indexOf(secret);
    while (index !== -1) {
      hits += 1;
      out = out.slice(0, index) + PLACEHOLDER + out.slice(index + secret.length);
      index = out.indexOf(secret, index + PLACEHOLDER.length);
    }
  }
  return { text: out, hits };
}

function walkTextFiles(dir: string, acc: string[] = []): string[] {
  let entries: string[];
  try {
    entries = readdirSync(dir);
  } catch {
    return acc;
  }
  for (const entry of entries) {
    const full = join(dir, entry);
    let st;
    try {
      st = statSync(full);
    } catch {
      continue;
    }
    if (st.isDirectory()) {
      walkTextFiles(full, acc);
    } else if (TEXT_EXT.some((ext) => entry.toLowerCase().endsWith(ext))) {
      acc.push(full);
    }
  }
  return acc;
}

export function redactDirs(dirs: string[], secrets: string[]): { files: number; hits: number } {
  let files = 0;
  let hits = 0;
  if (secrets.length === 0) return { files, hits };
  for (const dir of dirs) {
    if (!existsSync(dir)) continue;
    for (const file of walkTextFiles(dir)) {
      let original: string;
      try {
        original = readFileSync(file, 'utf8');
      } catch {
        continue;
      }
      const result = redactText(original, secrets);
      if (result.hits === 0) continue;
      try {
        writeFileSync(file, result.text, 'utf8');
      } catch {
        // Falhar aqui é pior que silêncio: avisa alto, sem vazar o valor.
        console.error(`[redact-secrets] NÃO consegui reescrever ${file} — o artefato pode conter segredo.`);
        continue;
      }
      files += 1;
      hits += result.hits;
      console.log(`[redact-secrets] ${file}: ${result.hits} ocorrência(s) trocada(s)`);
    }
  }
  return { files, hits };
}

class RedactSecretsReporter implements Reporter {
  async onExit(): Promise<void> {
    const secrets = collectSecrets();
    if (secrets.length === 0) {
      console.log('[redact-secrets] nenhuma variável de segredo definida — nada a varrer.');
      return;
    }
    const { files, hits } = redactDirs(SCAN_DIRS, secrets);
    console.log(
      hits === 0
        ? `[redact-secrets] ${secrets.length} segredo(s) conferido(s); nenhuma ocorrência no relatório.`
        : `[redact-secrets] ${hits} ocorrência(s) de segredo removida(s) de ${files} arquivo(s).`,
    );
  }
}

export default RedactSecretsReporter;
