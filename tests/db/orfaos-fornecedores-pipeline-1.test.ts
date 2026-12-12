import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

/**
 * Contrato das migrations 20261209050001..4 (órfãos fornecedores-pipeline-1):
 * gatilhos religados, RPCs dev-gated e escrita admin do de-para de propriedades.
 * Lê o SQL do repo (não toca o banco).
 */
const ROOT = path.resolve(import.meta.dirname, '../..');
const MIG = (nome: string) => readFileSync(path.join(ROOT, 'supabase/migrations', nome), 'utf8');

const GATILHOS = '20261209050004_religa_gatilhos_conexoes.sql';
const CONEXOES = '20261209050001_fn_dev_ops_connection_health.sql';
const PIPELINE = '20261209050002_fn_dev_supplier_pipeline_health.sql';
const MAPEAMENTO = '20261209050003_supplier_property_mappings_escrita_admin.sql';

describe('gatilhos de conexões religados (20261209050004)', () => {
  const sql = MIG(GATILHOS);

  it('cria o gatilho de sincronização em integration_credentials para INSERT/UPDATE/DELETE', () => {
    expect(sql).toMatch(
      /CREATE TRIGGER sync_external_connections_on_credential_change\s+AFTER INSERT OR UPDATE OR DELETE ON public\.integration_credentials\s+FOR EACH ROW\s+EXECUTE FUNCTION public\.trg_sync_external_connections\(\)/,
    );
  });

  it('cria o gatilho de retenção em connection_test_history após INSERT', () => {
    expect(sql).toMatch(
      /CREATE TRIGGER trg_trim_connection_test_history\s+AFTER INSERT ON public\.connection_test_history\s+FOR EACH ROW\s+EXECUTE FUNCTION public\.trim_connection_test_history\(\)/,
    );
  });

  it('é idempotente (DROP TRIGGER IF EXISTS antes de cada CREATE)', () => {
    expect(sql.match(/^DROP TRIGGER IF EXISTS/gm)).toHaveLength(2);
    expect(sql).not.toMatch(/^(GRANT|REVOKE)/m);
  });
});

describe('RPCs dev-gated (20261209050001 e 20261209050002)', () => {
  it.each([
    [CONEXOES, 'fn_dev_ops_connection_health(integer)'],
    [PIPELINE, 'fn_dev_supplier_pipeline_health()'],
  ])(
    '%s: SECURITY DEFINER com guarda is_dev, search_path fixo e sem EXECUTE para anon',
    (arquivo, assinatura) => {
      const sql = MIG(arquivo);
      expect(sql).toMatch(/SECURITY DEFINER/);
      expect(sql).toMatch(/SET search_path = public, pg_catalog, pg_temp/);
      expect(sql).toMatch(/NOT public\.is_dev\(v_uid\)/);
      expect(sql).toMatch(/ERRCODE = '42501'/);
      expect(sql).toContain(`REVOKE ALL ON FUNCTION public.${assinatura} FROM PUBLIC;`);
      expect(sql).toContain(`REVOKE ALL ON FUNCTION public.${assinatura} FROM anon;`);
      expect(sql).toContain(
        `GRANT EXECUTE ON FUNCTION public.${assinatura} TO authenticated, service_role;`,
      );
    },
  );

  it('a leitura direta de db_connection_snapshots passa a exigir admin ou acima', () => {
    const sql = MIG(CONEXOES);
    expect(sql).toMatch(/DROP POLICY IF EXISTS dcs_select_authenticated/);
    expect(sql).toMatch(/USING \(public\.is_admin_or_above\(\(SELECT auth\.uid\(\)\)\)\)/);
  });

  it('o wrapper de pipeline usa fn_site_pipeline_health e fn_sm_pipeline_health sem UUID fixo', () => {
    const sql = MIG(PIPELINE);
    expect(sql).toMatch(/public\.fn_site_pipeline_health\(v_xbz_id\)/);
    expect(sql).toMatch(/public\.fn_sm_pipeline_health\(\)/);
    expect(sql).not.toMatch(/d6718a29/);
  });
});

describe('escrita admin do de-para de propriedades (20261209050003)', () => {
  const sql = MIG(MAPEAMENTO);

  it('cria policies INSERT e UPDATE só para admin e nenhuma de DELETE', () => {
    expect(sql).toMatch(/FOR INSERT TO authenticated\s+WITH CHECK \(public\.is_admin_or_above/);
    expect(sql).toMatch(/FOR UPDATE TO authenticated\s+USING \(public\.is_admin_or_above/);
    expect(sql).not.toMatch(/FOR DELETE/);
  });

  it('tira o EXECUTE de anon em fn_add_supplier_mapping', () => {
    expect(sql).toContain(
      'REVOKE ALL ON FUNCTION public.fn_add_supplier_mapping(text, text, text, integer, text) FROM anon;',
    );
  });
});

describe('todas as migrations do lote têm rollback', () => {
  it.each(['050001', '050002', '050003', '050004'])('20261209%s', (sufixo) => {
    const versao = `20261209${sufixo}`;
    expect(existsSync(path.join(ROOT, 'supabase/rollbacks', `${versao}_rollback.sql`))).toBe(true);
  });
});
