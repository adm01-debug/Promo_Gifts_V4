import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

/**
 * Guarda de regressão do monitor de vitalidade da CI (anexo A linha 476).
 *
 * O monitor existe porque nenhuma guarda dentro do GitHub Actions avisa quando o
 * próprio Actions está fora do ar (postmortem de 2026-12-02). Se alguém apagar o
 * CHECK do veredito, o índice único de alerta ou o secret do cron, o monitor
 * passa a gravar lixo silenciosamente - e ninguém percebe, porque ele é a
 * única coisa que olha o Actions de fora.
 */
const ROOT = path.resolve(import.meta.dirname, '../..');
const MIGRACAO = 'supabase/migrations/20261224170000_ci_vitality_monitor.sql';
const ROLLBACK = 'supabase/rollbacks/20261224170000_rollback.sql';

const ler = (rel: string) => readFileSync(path.join(ROOT, rel), 'utf8');
/** Normaliza espaço para a asserção não quebrar por indentação. */
const norm = (s: string) => s.replace(/\s+/g, ' ');

const MIG = norm(ler(MIGRACAO));
const EDGE = norm(ler('supabase/functions/ci-vitality-monitor/index.ts'));
const MANIFEST = ler('supabase/functions/_shared/edge-authz-manifest.ts');
const CONFIG = ler('supabase/config.toml');

describe('ci-vitality-monitor: migration', () => {
  it('aceita exatamente os cinco vereditos', () => {
    const check = MIG.match(/ci_vitality_snapshots_verdict_check CHECK \(verdict IN \(([^)]+)\)\)/);
    expect(check).not.toBeNull();
    const vereditos = check![1].split(',').map((v) => v.trim().replace(/'/g, ''));
    expect(vereditos).toEqual([
      'ok',
      'fila_travada',
      'startup_failure',
      'sem_sucesso',
      'api_indisponivel',
    ]);
  });

  it('mantém no máximo um alerta aberto por veredito', () => {
    expect(MIG).toMatch(
      /CREATE UNIQUE INDEX IF NOT EXISTS ci_vitality_alerts_um_aberto_idx ON public\.ci_vitality_alerts \(repo, verdict\) WHERE resolvido_em IS NULL/,
    );
  });

  it('deixa as duas tabelas service_role-only (RLS + revoke de anon/authenticated)', () => {
    for (const tabela of ['ci_vitality_snapshots', 'ci_vitality_alerts']) {
      expect(MIG).toContain('ALTER TABLE public.' + tabela + ' ENABLE ROW LEVEL SECURITY');
      expect(MIG).toMatch(new RegExp('REVOKE ALL ON TABLE public\\.' + tabela + ' FROM PUBLIC, anon, authenticated'));
      expect(MIG).toContain('GRANT ALL ON TABLE public.' + tabela + ' TO service_role');
      expect(MIG).toContain('CREATE POLICY ' + tabela + '_service_only');
    }
  });

  it('expõe leitura só para dev (SECURITY DEFINER + search_path + 42501)', () => {
    expect(MIG).toMatch(/FUNCTION public\.fn_dev_ci_vitality/);
    expect(MIG).toContain('SECURITY DEFINER');
    expect(MIG).toContain('SET search_path = public, pg_catalog, pg_temp');
    expect(MIG).toMatch(/NOT public\.is_dev\(v_uid\)/);
    expect(MIG).toContain("ERRCODE = '42501'");
    expect(MIG).toMatch(/GRANT EXECUTE ON FUNCTION public\.fn_dev_ci_vitality\(integer\) TO authenticated/);
  });

  it('agenda o monitor e a retenção com o secret do cron', () => {
    expect(MIG).toContain("'ci-vitality-monitor', '53 * * * *'");
    expect(MIG).toContain("'ci-vitality-retention', '27 4 * * *'");
    expect(MIG).toContain("public.get_edge_function_secret('CI_VITALITY_SECRET')");
    expect(MIG).toContain("'CI_VITALITY_SECRET'");
    // Retenção real, não só agendamento.
    expect(MIG).toContain("DELETE FROM public.ci_vitality_snapshots WHERE checked_at < now() - interval '30 days'");
  });

  it('tem rollback simétrico', () => {
    expect(existsSync(path.join(ROOT, ROLLBACK))).toBe(true);
    const rb = norm(ler(ROLLBACK));
    expect(rb).toContain("cron.unschedule('ci-vitality-monitor')");
    expect(rb).toContain("cron.unschedule('ci-vitality-retention')");
    expect(rb).toContain('DROP FUNCTION IF EXISTS public.fn_dev_ci_vitality');
    expect(rb).toContain('DROP TABLE IF EXISTS public.ci_vitality_alerts');
    expect(rb).toContain('DROP TABLE IF EXISTS public.ci_vitality_snapshots');
  });
});

describe('ci-vitality-monitor: edge e declaração de autorização', () => {
  it('só aceita cron com x-cron-secret do CI_VITALITY_SECRET', () => {
    expect(EDGE).toContain('authorizeCron(req');
    expect(EDGE).toContain('secretEnvName: "CI_VITALITY_SECRET"');
    expect(EDGE).toContain('headerName: "x-cron-secret"');
    expect(EDGE).toMatch(/if \(!auth\.ok\) return auth\.response/);
  });

  it('declara a edge como service/custom no manifest (gate 117/117)', () => {
    expect(MANIFEST).toMatch(/"ci-vitality-monitor": \{ category: "service"/);
    expect(MANIFEST).toMatch(/"ci-vitality-monitor": \{[^}]*enforcedBy: "custom"/);
  });

  it('desliga verify_jwt no config.toml (cron não manda JWT)', () => {
    expect(CONFIG).toMatch(/\[functions\.ci-vitality-monitor\]\s+verify_jwt = false/);
  });

  it('classifica pela API pública do GitHub sem token', () => {
    expect(EDGE).toContain('https://api.github.com/repos/');
    expect(EDGE).toContain('/actions/runs?per_page=');
    expect(EDGE).toContain('/actions/runs?status=success');
    expect(EDGE).not.toMatch(/Authorization/i);
  });
});
