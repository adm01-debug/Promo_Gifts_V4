import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';

/**
 * P1 linha 48 da auditoria de 2026-11-28: a suite 2x2 (dois usuarios x duas
 * organizacoes) nunca existiu, entao isolamento pessoal/organizacional era
 * afirmado em documento, nao provado.
 *
 * `tests/sql/isolamento-2x2.sql` roda contra o banco real dentro de uma
 * transacao revertida. Este guarda existe para a suite nao virar decorativa:
 * se alguem apagar uma tabela do escopo, remover o `raise`, deixar de usar dois
 * usuarios distintos ou trocar o `rollback` por `commit`, o teste quebra aqui
 * em vez de o problema aparecer em producao.
 */
const SUITE = readFileSync(
  path.resolve(import.meta.dirname, '../sql/isolamento-2x2.sql'),
  'utf8',
);

const SEM_COMENTARIOS = SUITE.split('\n')
  .map((linha) => linha.replace(/--.*$/, '').trim())
  .filter((linha) => linha.length > 0)
  .join('\n');

const TABELAS_DO_ESCOPO = [
  'user_favorites',
  'user_preferences',
  'user_notification_preferences',
  'workspace_notifications',
  'user_organizations',
];

describe('suite 2x2 de isolamento', () => {
  it('roda dentro de transacao revertida', () => {
    expect(SEM_COMENTARIOS.startsWith('begin;')).toBe(true);
    expect(SEM_COMENTARIOS.endsWith('rollback;')).toBe(true);
    expect(SEM_COMENTARIOS.toLowerCase()).not.toContain('commit;');
  });

  it('cobre as cinco tabelas pessoais/organizacionais do escopo', () => {
    for (const tabela of TABELAS_DO_ESCOPO) {
      expect(SEM_COMENTARIOS).toContain(`public.${tabela}`);
    }
  });

  it('exercita dois usuarios distintos via JWT claims', () => {
    const subs = [...SUITE.matchAll(/"sub":"([0-9a-f-]{36})"/g)].map((m) => m[1]);
    expect(new Set(subs).size).toBe(2);
    expect(SEM_COMENTARIOS.match(/set local role authenticated;/g)?.length).toBe(2);
  });

  it('falha alto quando algum cenario diverge', () => {
    expect(SEM_COMENTARIOS).toContain('raise exception');
    expect(SEM_COMENTARIOS).toContain('obtido = esperado');
  });

  it('verifica leitura e escrita (UPDATE/DELETE de linha alheia)', () => {
    expect(SEM_COMENTARIOS).toMatch(/update public\.\w+\s+set/i);
    expect(SEM_COMENTARIOS).toMatch(/delete from public\.\w+/i);
  });
});
