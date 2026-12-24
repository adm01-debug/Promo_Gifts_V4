import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';

/**
 * Duas funções revogam sessão de usuário neste banco, por autoridades
 * diferentes:
 *
 *  - `admin_revoke_user_sessions` (migration 20261015150000) — dev + aal2,
 *    serve a tela devOnly `/admin/sessoes`;
 *  - `fn_revoke_sessions_on_deactivate` (migration 20261202144500) —
 *    is_supervisor_or_above, e SÓ para alvo já com is_active = false. Nasceu
 *    porque desativar usuário não encerrava a sessão dele (P1 da revalidação de
 *    2026-12-02) e a função dev-only dava 42501 para quem desativa.
 *
 * Os três passos de revogação estão duplicados de propósito: a função dev-only
 * é crítica e está em produção, e eu não quis tocá-la para fazer as duas
 * compartilharem um helper. O preço dessa escolha é risco de divergência — se
 * um dia alguém acrescentar um passo numa e esquecer a outra, metade das
 * revogações passa a deixar a sessão meio viva.
 *
 * Este arquivo é o preço pago: compara as duas e falha se divergirem.
 */
const MIG = (nome: string) =>
  readFileSync(path.resolve(import.meta.dirname, '../../supabase/migrations', nome), 'utf8');

/**
 * A função dev-only foi redefinida mais de uma vez. A definição que vale é a da
 * migration MAIS RECENTE que a cria — hoje a de 2026-11-01 (SEC-003, tirou
 * pg_temp do search_path). Comparar com a de 2026-10-15 daria falso negativo:
 * `self_revocation_denied`, por exemplo, só entrou em 2026-10-18.
 */
const DEV_ONLY = [
  '20261015150000_admin_active_sessions_rpc.sql',
  '20261018160000_admin_revoke_sessions_db_guard_audit.sql',
  '20261101160001_sec003_remove_pg_temp_security_definer.sql',
]
  .map(MIG)
  .filter((sql) => /FUNCTION\s+public\.admin_revoke_user_sessions/i.test(sql))
  .join('\n');
const ON_DEACTIVATE = MIG('20261202144500_fn_revoke_sessions_on_deactivate.sql');

/** Normaliza espaço para a comparação não quebrar por indentação. */
const norm = (s: string) => s.replace(/\s+/g, ' ').trim();

/**
 * Os três passos que, juntos, encerram a sessão de verdade:
 *  1. marca os refresh tokens das sessões do alvo como revogados;
 *  2. zera a chave hmac das sessões (invalida o refresh v2);
 *  3. chama revoke_all_user_tokens.
 * Faltar um deixa caminho de renovação aberto.
 */
const PASSOS = [
  { nome: 'refresh_tokens.revoked = true', re: /UPDATE\s+auth\.refresh_tokens[\s\S]{0,200}?SET\s+revoked\s*=\s*true/i },
  { nome: 'sessions.refresh_token_hmac_key = NULL', re: /UPDATE\s+auth\.sessions[\s\S]{0,120}?SET\s+refresh_token_hmac_key\s*=\s*NULL/i },
  { nome: 'revoke_all_user_tokens', re: /PERFORM\s+public\.revoke_all_user_tokens\(/i },
];

describe('as duas funções de revogação de sessão não podem divergir', () => {
  for (const passo of PASSOS) {
    it(`a função dev-only tem o passo: ${passo.nome}`, () => {
      expect(passo.re.test(norm(DEV_ONLY)), `faltou em 20261015150000`).toBe(true);
    });
    it(`a função de desativação tem o passo: ${passo.nome}`, () => {
      expect(passo.re.test(norm(ON_DEACTIVATE)), `faltou em 20261202144500`).toBe(true);
    });
  }
});

describe('a função de desativação é consequência da desativação, não um kick genérico', () => {
  it('exige supervisor ou acima', () => {
    expect(ON_DEACTIVATE).toContain('public.is_supervisor_or_above(_caller)');
  });

  it('recusa alvo que ainda está ativo — é o que limita o poder novo', () => {
    expect(ON_DEACTIVATE).toContain('target_still_active');
    expect(norm(ON_DEACTIVATE)).toMatch(/IF\s+_target_active\s+IS\s+TRUE\s+THEN/i);
  });

  it('recusa auto-revogação, igual à função dev-only', () => {
    expect(ON_DEACTIVATE).toContain('self_revocation_denied');
    expect(DEV_ONLY).toContain('self_revocation_denied');
  });

  it('recusa chamada sem usuário autenticado (service_role não passa pela guarda)', () => {
    expect(norm(ON_DEACTIVATE)).toMatch(/IF\s+_caller\s+IS\s+NULL\s+THEN/i);
  });

  it('não dá EXECUTE a anon nem a PUBLIC, e dá a authenticated', () => {
    expect(ON_DEACTIVATE).toContain('REVOKE ALL ON FUNCTION public.fn_revoke_sessions_on_deactivate(uuid) FROM PUBLIC;');
    expect(ON_DEACTIVATE).toContain('REVOKE ALL ON FUNCTION public.fn_revoke_sessions_on_deactivate(uuid) FROM anon;');
    expect(ON_DEACTIVATE).toContain('TO authenticated, service_role;');
  });

  it('é SECURITY DEFINER com search_path fechado e pg_temp por último', () => {
    expect(ON_DEACTIVATE).toContain('SECURITY DEFINER');
    expect(ON_DEACTIVATE).toContain("SET search_path TO 'pg_catalog', 'public', 'pg_temp'");
  });
});

describe('a edge manage-users encerra a sessão ao desativar', () => {
  const edge = readFileSync(
    path.resolve(import.meta.dirname, '../../supabase/functions/manage-users/index.ts'),
    'utf8',
  );

  it('chama a RPC quando is_active vira false', () => {
    expect(edge).toContain("if (payload.is_active === false) {");
    expect(edge).toContain("'fn_revoke_sessions_on_deactivate'");
  });

  it('chama com o JWT do caller, não com service role', () => {
    // A guarda interna usa auth.uid(); com service role seria NULL e daria 42501.
    const i = edge.indexOf("'fn_revoke_sessions_on_deactivate'");
    expect(edge.slice(Math.max(0, i - 220), i)).toContain('callerClient.rpc(');
  });

  it('devolve sessions_revoked para o chamador saber se a sessão caiu', () => {
    expect(edge).toContain('sessions_revoked: sessionsRevoked');
  });

  it('a falha de revogação NÃO derruba a desativação, mas é logada', () => {
    const i = edge.indexOf('falha ao revogar sessões após desativar usuário');
    expect(i).toBeGreaterThan(-1);
    // o perfil já está inativo: abortar aqui deixaria o usuário ativo de novo
    expect(edge.slice(i - 400, i)).toContain('sessionsRevoked = !revokeErr;');
  });
});
