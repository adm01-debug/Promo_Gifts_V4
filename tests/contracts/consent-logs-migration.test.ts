/**
 * Contrato da tabela de consentimento LGPD (`consent_logs`).
 *
 * docs/LGPD.md declarava a tabela e o expurgo no `anonymize-user`, mas
 * `to_regclass('public.consent_logs')` era null e nenhuma edge citava a tabela. O
 * teste trava as propriedades que fazem o registro valer como prova de consentimento:
 * append-only, escrita so pela RPC (user_id de auth.uid()), leitura so do dono/admin,
 * expurgo no direito de eliminacao e rollback que nao toca dado de negocio.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (rel: string) => readFileSync(resolve(process.cwd(), rel), 'utf8');

const sql = read('supabase/migrations/20261214120000_create_consent_logs.sql');
const rollback = read('supabase/rollbacks/20261214120000_rollback.sql');
const edge = read('supabase/functions/anonymize-user/index.ts');
const guards = read('src/pages/auth/postLoginGuards.ts');
const service = read('src/services/consentService.ts');

/** Só o DDL executável (sem comentários), para as asserções de segurança. */
const executable = sql
  .split('\n')
  .filter((line) => !line.trim().startsWith('--'))
  .join('\n');

describe('consent_logs: registro de consentimento LGPD', () => {
  it('cria a tabela com as colunas que provam o consentimento', () => {
    expect(executable).toContain('CREATE TABLE IF NOT EXISTS public.consent_logs');
    for (const column of ['user_id uuid NOT NULL', 'kind text NOT NULL', 'version text NOT NULL',
      'granted boolean NOT NULL', 'source text NOT NULL', 'created_at timestamptz NOT NULL DEFAULT now()']) {
      expect(executable).toContain(column);
    }
    expect(executable).toContain("REFERENCES auth.users (id) ON DELETE CASCADE");
    expect(executable).toContain("CHECK (kind IN ('terms', 'privacy', 'marketing', 'cookies'))");
  });

  it('e append-only: UPDATE sempre bloqueado, DELETE so para expurgo do service_role', () => {
    expect(executable).toContain('BEFORE UPDATE OR DELETE ON public.consent_logs');
    expect(executable).toContain("IF TG_OP = 'UPDATE' THEN");
    expect(executable).toContain("ERRCODE = '23514'");
    expect(executable).toContain("IF current_user NOT IN ('postgres', 'service_role', 'supabase_admin') THEN");
  });

  it('RLS ligada: o usuario le o proprio consentimento e o admin le para atender titular', () => {
    expect(executable).toContain('ALTER TABLE public.consent_logs ENABLE ROW LEVEL SECURITY');
    expect(executable).toContain('CREATE POLICY consent_logs_select_own ON public.consent_logs');
    expect(executable).toContain('USING (user_id = auth.uid())');
    expect(executable).toContain('CREATE POLICY consent_logs_select_admin ON public.consent_logs');
    expect(executable).toContain('USING (public.is_admin())');
    // Nenhuma policy de INSERT/UPDATE/DELETE para `authenticated`: escreve so pela RPC.
    expect(executable).not.toMatch(/CREATE POLICY[^;]*FOR (INSERT|UPDATE|DELETE)/i);
  });

  it('a RPC tira o user_id de auth.uid() e valida tipo/versao', () => {
    expect(executable).toContain('CREATE OR REPLACE FUNCTION public.record_consent(');
    expect(executable).toContain('SECURITY DEFINER');
    expect(executable).toContain('v_user_id uuid := auth.uid();');
    expect(executable).toContain("RAISE EXCEPTION 'record_consent exige usuario autenticado' USING ERRCODE = '42501';");
    expect(executable).toContain("ERRCODE = '22023'");
    expect(executable).toContain('REVOKE ALL ON FUNCTION public.record_consent(text, text, boolean, text) FROM PUBLIC;');
    expect(executable).toContain('GRANT EXECUTE ON FUNCTION public.record_consent(text, text, boolean, text) TO authenticated;');
    // A funcao de trigger nao precisa de SECURITY DEFINER e nao pode rodar como dono da tabela.
    expect(executable.split('public.fn_consent_logs_append_only()')[0]).not.toMatch(/SECURITY\s+DEFINER/i);
  });

  it('nao apaga nem reescreve dado existente', () => {
    expect(executable).not.toMatch(/\b(DROP\s+TABLE|TRUNCATE|DELETE\s+FROM)\b/i);
    expect(executable).not.toMatch(/ALTER\s+TABLE\s+public\.(?!consent_logs)\w+/i);
  });

  it('rollback remove so o que a migration criou', () => {
    expect(rollback).toContain('DROP TRIGGER IF EXISTS trg_consent_logs_append_only');
    expect(rollback).toContain('DROP FUNCTION IF EXISTS public.record_consent');
    expect(rollback).toContain('DROP TABLE IF EXISTS public.consent_logs');
    expect(rollback).not.toMatch(/\b(DELETE|TRUNCATE)\b/i);
  });
});

describe('consent_logs: app usa a tabela ponta a ponta', () => {
  it('o login grava o aceite sem bloquear a sessao', () => {
    expect(guards).toContain("import { recordTermsConsent } from '@/services/consentService';");
    expect(guards).toContain('trackConsent();');
    // fire-and-forget: o `.then(undefined, () => undefined)` impede unhandled rejection.
    expect(guards).toMatch(/void recordTermsConsent\(\)\.then\(undefined, \(\) => undefined\);/);
  });

  it('o servico chama a RPC com o contrato certo', () => {
    expect(service).toContain("supabase.rpc('record_consent'");
    expect(service).toContain('p_kind: kind,');
    expect(service).toContain('p_version: version,');
    expect(service).toContain('p_granted: granted,');
    expect(service).toContain("p_source: options.source ?? 'login',");
    expect(service).toContain("from('consent_logs')");
    expect(service).toContain('export const TERMS_VERSION');
  });

  it('o direito de eliminacao expurga os consentimentos', () => {
    expect(edge).toContain('from("consent_logs")');
    expect(edge).toContain('.eq("user_id", userId)');
    expect(edge).toContain('consents: consentsErr ? "failed" : consentsPurged,');
  });
});