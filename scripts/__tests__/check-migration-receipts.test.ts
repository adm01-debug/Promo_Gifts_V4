/**
 * scripts/__tests__/check-migration-receipts.test.ts
 *
 * Trava o comportamento das funções puras de `scripts/check-migration-receipts.mjs`
 * (gate E055 — recibo de migration em supabase/MIGRATIONS_SYNC_LOG.md).
 *
 * O que está travado aqui, e por quê:
 *   a. version citada no CORPO do recibo de OUTRA migration não conta como recibo
 *      (regressão da #3649: a `20261114014500` ficou aplicada em produção com o
 *      próprio recibo "pendente", e 10 linhas de outras versions a citavam como
 *      "aplicada" — o gate dava verde).
 *   b. status não-final (`pendente`, `aguardando`, `registrada-sem-aplicar`,
 *      `a aplicar`, `previsto`, `não aplicada`) não conta como recibo.
 *   c. version malformada entra no escopo do gate (fail-closed preservado).
 *   d. version com NOME no futuro e sem data real entra no escopo — é o bug que a
 *      mudança de 2026-12-24 conserta (28 versions do top-200 tinham nome futuro,
 *      com até 87,5h de cegueira; a `20261227000000` foi aplicada em 2026-12-22 e
 *      só entraria no radar em 28/12).
 *   e. version com data REAL de menos de 24h fica FORA do escopo (a carência
 *      legítima continua existindo).
 *   f. version com data REAL de mais de 24h entra no escopo.
 *
 * As funções são importadas direto do módulo: o script só dispara `main()` quando
 * é executado (guarda `isMain`), então importar não roda o gate.
 */

import { describe, it, expect, afterEach } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

import {
  hasReceiptForVersion,
  isOlderThan24h,
  loadFirstSeenMap,
  validateSyncLogIntegrity,
} from '../check-migration-receipts.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const BASELINE = resolve(__dirname, '..', '..', 'supabase/baseline/ledger-first-seen.json');

const HORA = 60 * 60 * 1000;
const isoHaAtras = (ms: number) => new Date(Date.now() - ms).toISOString();

const temporarios: string[] = [];
afterEach(() => {
  for (const dir of temporarios.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function escreveTemp(nome: string, conteudo: string): string {
  const dir = mkdtempSync(join(tmpdir(), 'ledger-first-seen-'));
  temporarios.push(dir);
  const caminho = join(dir, nome);
  writeFileSync(caminho, conteudo);
  return caminho;
}

// ─── (a) version citada no corpo do recibo de outra migration ────────────────
describe('hasReceiptForVersion — citação no corpo de outro recibo (regressão #3649)', () => {
  // Formato real das 10 linhas que faziam o gate passar: a primeira célula é OUTRA
  // version, e a `20261114014500` aparece no meio do texto, perto de "aplicada".
  const linhasDeOutrasVersions = [
    '| `20260915113458` | `81c17caf` | `--` | reconciliação P09 (20261114014500) | E05 | 2026-11-14 | objeto verificado | aplicada — registrada no ledger pela 20261114014500 |',
    '| `20260905033200` | `3607f008` | `--` | reconciliação P09 (20261114014500) | E05 | 2026-11-14 | objeto verificado | aplicada — registrada no ledger pela 20261114014500 |',
  ].join('\n');

  it('NÃO conta como recibo da version citada', () => {
    expect(hasReceiptForVersion(linhasDeOutrasVersions, '20261114014500')).toBe(false);
  });

  it('continua contando como recibo da version que é a primeira célula', () => {
    expect(hasReceiptForVersion(linhasDeOutrasVersions, '20260915113458')).toBe(true);
  });

  it('o caso real completo: citada 2× como "aplicada" e com o próprio recibo pendente', () => {
    const log = `${linhasDeOutrasVersions}\n| \`20261114014500\` | \`hash\` | — | P09 | E05 | 2026-11-14 | — | pendente |\n`;
    expect(hasReceiptForVersion(log, '20261114014500')).toBe(false);
  });
});

// ─── (b) status não-final não conta como recibo ──────────────────────────────
describe('hasReceiptForVersion — status não-final', () => {
  const recibo = (status: string) =>
    `# Ledger\n\n| \`20261130120000\` | \`hash\` | — | deploy | E15 | 2026-11-30 | evidência | ${status} |\n`;

  const naoFinais = [
    'pendente',
    'aguardando',
    'aguardando_merge',
    'registrada-sem-aplicar',
    'a aplicar via db-apply-migration.yml após merge',
    'previsto para 2026-12-01',
    'não aplicada',
  ];

  for (const status of naoFinais) {
    it(`"${status}" NÃO conta como recibo`, () => {
      expect(hasReceiptForVersion(recibo(status), '20261130120000')).toBe(false);
    });
  }

  it('"aplicada" conta como recibo', () => {
    expect(hasReceiptForVersion(recibo('aplicada'), '20261130120000')).toBe(true);
  });

  it('o pré-registro não-final convivendo com a linha "aplicada" conta como recibo', () => {
    const log = `${recibo('registrada-sem-aplicar')}| \`20261130120000\` | \`hash\` | — | deploy | E15 | 2026-11-30 | evidência | aplicada |\n`;
    expect(hasReceiptForVersion(log, '20261130120000')).toBe(true);
  });
});

// ─── (c) e (d) fail-closed: sem data real, entra no escopo ───────────────────
describe('isOlderThan24h — fail-closed sem data real', () => {
  const mapaComOutras = { '20261130120000': isoHaAtras(48 * HORA) };

  it.each(['001', '20260623_bugalert1', '', 'abc'])(
    'version malformada "%s" entra no escopo (c)',
    (version) => {
      expect(isOlderThan24h(version, {})).toBe(true);
      expect(isOlderThan24h(version, mapaComOutras)).toBe(true);
    },
  );

  it.each([undefined, null, 20261130120000])(
    'version não-string (%s) entra no escopo (c)',
    (version) => {
      expect(isOlderThan24h(version as unknown as string, {})).toBe(true);
    },
  );

  it('version com NOME no futuro e sem data real entra no escopo (d)', () => {
    const nomeNoFuturo = new Date(Date.now() + 72 * HORA)
      .toISOString()
      .replace(/[-:T]/g, '')
      .slice(0, 14);
    expect(isOlderThan24h(nomeNoFuturo, {})).toBe(true);
    expect(isOlderThan24h(nomeNoFuturo, mapaComOutras)).toBe(true);
  });

  it('o caso real 20261227000000 (nome futuro, aplicada em 2026-12-22) entra no escopo sem mapa', () => {
    expect(isOlderThan24h('20261227000000', {})).toBe(true);
  });

  it('mapa ausente ou inválido não tira ninguém do escopo', () => {
    for (const mapa of [undefined, null, 'nao-e-objeto', {}]) {
      expect(isOlderThan24h('20261227000000', mapa as unknown as Record<string, string>)).toBe(true);
    }
  });

  it('data real inválida não vale como data (fail-closed)', () => {
    expect(isOlderThan24h('20261227000000', { '20261227000000': 'ontem de tarde' })).toBe(true);
  });
});

// ─── (e) e (f) a janela de 24h vale para quem tem data real ──────────────────
describe('isOlderThan24h — janela com data real', () => {
  it('data real de 1h atrás: FORA do escopo (e)', () => {
    expect(isOlderThan24h('20261227000000', { '20261227000000': isoHaAtras(1 * HORA) })).toBe(false);
  });

  it('data real de 23h atrás: FORA do escopo (e)', () => {
    expect(isOlderThan24h('20250101000000', { '20250101000000': isoHaAtras(23 * HORA) })).toBe(false);
  });

  it('data real de 48h atrás: entra no escopo (f)', () => {
    expect(isOlderThan24h('20261227000000', { '20261227000000': isoHaAtras(48 * HORA) })).toBe(true);
  });

  it('nome ANTIGO com data real recente fica FORA do escopo (o nome não decide mais)', () => {
    expect(isOlderThan24h('20250101000000', { '20250101000000': isoHaAtras(2 * HORA) })).toBe(false);
  });
});

// ─── loadFirstSeenMap ────────────────────────────────────────────────────────
describe('loadFirstSeenMap', () => {
  it('arquivo ausente ⇒ mapa vazio (tudo cai no fail-closed)', () => {
    expect(loadFirstSeenMap(join(tmpdir(), 'nao-existe-ledger-first-seen.json'))).toEqual({});
  });

  it('JSON inválido ⇒ mapa vazio, sem lançar', () => {
    expect(loadFirstSeenMap(escreveTemp('quebrado.json', '{ nao e json'))).toEqual({});
  });

  it('JSON sem a chave first_seen ⇒ mapa vazio', () => {
    expect(loadFirstSeenMap(escreveTemp('sem-chave.json', '{"schema_version":1}'))).toEqual({});
  });

  it('lê o mapa quando o arquivo está no formato esperado', () => {
    const caminho = escreveTemp(
      'ok.json',
      JSON.stringify({ schema_version: 1, first_seen: { '20261227000000': '2026-12-22T17:34:08+00:00' } }),
    );
    expect(loadFirstSeenMap(caminho)).toEqual({ '20261227000000': '2026-12-22T17:34:08+00:00' });
  });

  it('o arquivo versionado do repo é legível e traz datas reais', () => {
    const mapa = loadFirstSeenMap(BASELINE);
    expect(Object.keys(mapa).length).toBeGreaterThan(0);
    // A version do caso real: nome 27/12, aplicada em produção em 22/12.
    expect(Date.parse(mapa['20261227000000'])).not.toBeNaN();
    expect(mapa['20261227000000'].startsWith('2026-12-22')).toBe(true);
  });
});

// ─── integridade do log (sem mudança de comportamento; trava o contrato) ─────
describe('validateSyncLogIntegrity', () => {
  it('log vazio é problema', () => {
    expect(validateSyncLogIntegrity('')).toHaveLength(1);
  });

  it('log só com cabeçalho de seção (sem linha de recibo) é problema', () => {
    expect(validateSyncLogIntegrity('## Recibos — (versão > `20260623111612`)\n')).toHaveLength(1);
  });

  it('log com ao menos uma linha de recibo em tabela está ok', () => {
    expect(validateSyncLogIntegrity('| `20261130120000` | aplicada |\n')).toEqual([]);
  });
});

describe('clamp de data futura (o JSON não pode virar allowlist)', () => {
  it('data no futuro é tratada como ausente: version continua no escopo', () => {
    const futuro = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString();
    expect(isOlderThan24h('20261224100000', { '20261224100000': futuro })).toBe(true);
    expect(isOlderThan24h('20261224100000', { '20261224100000': '2099-01-01T00:00:00Z' })).toBe(true);
  });

  it('data real de 2h continua FORA do escopo (carência legítima preservada)', () => {
    const duasHoras = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();
    expect(isOlderThan24h('20261224100000', { '20261224100000': duasHoras })).toBe(false);
  });
});
