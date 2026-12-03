import { afterEach, describe, expect, it } from 'vitest';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { collectSecrets, redactDirs, redactText } from '../../e2e/reporters/redact-secrets';

/**
 * Medido neste repo em 2026-12-02 (Playwright 1.65.1, CI=1, `trace: 'off'`,
 * `video: 'off'`): um teste que falha DEPOIS do `fill` deixa a senha 10 vezes em
 * 4 arquivos — `playwright-report/data/<hash>.md` (2x),
 * `playwright-report/results.json` (4x) e os dois
 * `test-results/<spec>/error-context.md` (2x cada). O canal é o aria snapshot
 * que o matcher anexa quando a asserção falha: `- textbox: <a senha>`, mesmo com
 * `type="password"`. 27 workflows publicam essa pasta como artefato.
 *
 * Desligar o trace não cobre isso, e `PLAYWRIGHT_NO_COPY_PROMPT=1` também não
 * (testado). Por isso o reporter varre o relatório no fim. Estes casos travam o
 * comportamento dele sem precisar rodar o Playwright.
 */
const dirs: string[] = [];
const mkdir = () => {
  const d = mkdtempSync(join(tmpdir(), 'redact-'));
  dirs.push(d);
  return d;
};

afterEach(() => {
  while (dirs.length) rmSync(dirs.pop()!, { recursive: true, force: true });
});

describe('collectSecrets', () => {
  it('pega as variáveis de senha/token que os workflows passam', () => {
    expect(
      collectSecrets({ E2E_USER_PASSWORD: 'senha-de-verdade', E2E_CLEANUP_TOKEN: 'token-longo-1' }),
    ).toEqual(expect.arrayContaining(['senha-de-verdade', 'token-longo-1']));
  });

  it('ignora valor curto, vazio e variável desconhecida', () => {
    // Segredo curto aparece por acaso em hash e id; trocar destruiria o relatório.
    expect(collectSecrets({ E2E_USER_PASSWORD: 'curta' })).toEqual([]);
    expect(collectSecrets({ E2E_USER_PASSWORD: '' })).toEqual([]);
    expect(collectSecrets({ E2E_USER_PASSWORD: '        ' })).toEqual([]);
    expect(collectSecrets({ ALGUMA_OUTRA_COISA: 'valor-bem-longo-aqui' })).toEqual([]);
  });

  it('ordena do maior para o menor, para um segredo não deixar resto do outro', () => {
    const got = collectSecrets({
      E2E_USER_PASSWORD: 'prefixo12',
      E2E_ADMIN_PASSWORD: 'prefixo12-com-sufixo',
    });
    expect(got).toEqual(['prefixo12-com-sufixo', 'prefixo12']);
  });

  it('não repete o mesmo valor usado em duas variáveis', () => {
    expect(
      collectSecrets({ E2E_USER_PASSWORD: 'mesma-senha-1', E2E_SELLER_PASSWORD: 'mesma-senha-1' }),
    ).toEqual(['mesma-senha-1']);
  });
});

describe('redactText', () => {
  it('troca o trecho do aria snapshot que vaza a senha', () => {
    const real = '```yaml\n- textbox: senha-de-verdade\n```';
    const { text, hits } = redactText(real, ['senha-de-verdade']);
    expect(hits).toBe(1);
    expect(text).not.toContain('senha-de-verdade');
    expect(text).toContain('- textbox: ***REDACTED');
  });

  it('troca todas as ocorrências, não só a primeira', () => {
    const { text, hits } = redactText('a senha-de-verdade b senha-de-verdade c', [
      'senha-de-verdade',
    ]);
    expect(hits).toBe(2);
    expect(text).not.toContain('senha-de-verdade');
  });

  it('não mexe em texto sem segredo', () => {
    const original = '- textbox: usuario@example.com';
    expect(redactText(original, ['senha-de-verdade'])).toEqual({ text: original, hits: 0 });
  });

  it('com um segredo prefixo do outro, não sobra resto do mais longo', () => {
    const { text } = redactText('valor: prefixo12-com-sufixo', [
      'prefixo12-com-sufixo',
      'prefixo12',
    ]);
    expect(text).not.toContain('prefixo12');
    expect(text).not.toContain('-com-sufixo');
  });

  it('sem segredo nenhum é identidade', () => {
    expect(redactText('qualquer coisa', [])).toEqual({ text: 'qualquer coisa', hits: 0 });
  });
});

describe('redactDirs', () => {
  it('limpa os 4 arquivos de texto do relatório e deixa o binário intacto', () => {
    const root = mkdir();
    const rep = join(root, 'playwright-report');
    const data = join(rep, 'data');
    const res = join(root, 'test-results', 'spec-chromium');
    mkdirSync(data, { recursive: true });
    mkdirSync(res, { recursive: true });

    writeFileSync(join(data, 'abc.md'), '```yaml\n- textbox: senha-de-verdade\n```');
    writeFileSync(join(rep, 'results.json'), '{"err":"senha-de-verdade senha-de-verdade"}');
    writeFileSync(join(rep, 'index.html'), '<p>senha-de-verdade</p>');
    writeFileSync(join(res, 'error-context.md'), '- textbox: senha-de-verdade');
    // Trace/vídeo são zip: reescrever bytes corromperia o arquivo.
    writeFileSync(join(data, 'trace.zip'), 'PK\u0003\u0004senha-de-verdade');

    const got = redactDirs([rep, join(root, 'test-results')], ['senha-de-verdade']);
    expect(got).toEqual({ files: 4, hits: 5 });

    for (const f of [
      join(data, 'abc.md'),
      join(rep, 'results.json'),
      join(rep, 'index.html'),
      join(res, 'error-context.md'),
    ]) {
      expect(readFileSync(f, 'utf8'), f).not.toContain('senha-de-verdade');
    }
    expect(readFileSync(join(data, 'trace.zip'), 'utf8')).toContain('senha-de-verdade');
  });

  it('pasta inexistente não é erro — rodada sem falha não gera relatório', () => {
    expect(redactDirs([join(mkdir(), 'nao-existe')], ['senha-de-verdade'])).toEqual({
      files: 0,
      hits: 0,
    });
  });

  it('sem segredo conhecido não toca em arquivo nenhum', () => {
    const root = mkdir();
    const rep = join(root, 'playwright-report');
    mkdirSync(rep, { recursive: true });
    const f = join(rep, 'results.json');
    writeFileSync(f, '{"err":"algum-valor"}');
    expect(redactDirs([rep], [])).toEqual({ files: 0, hits: 0 });
    expect(readFileSync(f, 'utf8')).toBe('{"err":"algum-valor"}');
  });
});
