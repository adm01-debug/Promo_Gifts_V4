import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';

/**
 * Produto descontinuado na SPOT continua no catalogo (2026-12-13).
 *
 * A varredura e a trava existem em producao
 * (`fn_admin_spot_removed_sweep` -> `fn_mark_removed_from_spot`, com janela de
 * `last_synced_at` e cobertura minima de 80%), mas nada a executa: ela so roda
 * quando um admin abre `AdminDescontinuadosPage`. Medido no banco canonico em
 * 2026-12-13: 3.665 SKUs ativos, `removed_from_api` = 0 em
 * `variant_supplier_sources`, e o dry-run aponta 197 SKUs fora do catalogo
 * atual com cobertura de 94,6%.
 *
 * A migration `20261224130000` agenda a varredura. Este arquivo existe para o
 * agendamento nao sumir em silencio nem perder as travas: um cron sem janela
 * de `last_synced_at` ou sem cobertura minima marcaria o catalogo inteiro como
 * descontinuado quando a coleta de estoque da SPOT falhasse.
 */
const CAMINHO_MIG = path.resolve(
  import.meta.dirname,
  '../../supabase/migrations/20261224130000_cron_spot_removed_sweep.sql',
);
const MIG = readFileSync(CAMINHO_MIG, 'utf8');

const INICIO_CORPO = MIG.indexOf('AS $fn$');
const CORPO = MIG.slice(INICIO_CORPO, MIG.lastIndexOf('$fn$;') + 5);
const AGENDAMENTO = MIG.slice(MIG.lastIndexOf('DO $sched$'));

describe('varredura de descontinuados da SPOT roda agendada', () => {
  it('agenda o job diario chamando a varredura em modo real', () => {
    expect(AGENDAMENTO).toMatch(/'spot-removed-sweep'/);
    expect(AGENDAMENTO).toMatch(/'45 4 \* \* \*'/);
    expect(AGENDAMENTO).toMatch(
      /SELECT public\.fn_spot_removed_sweep_scheduled\(false, 72\);/,
    );
  });

  it('desagenda antes de agendar para poder reaplicar a migration', () => {
    const posUnschedule = AGENDAMENTO.indexOf('cron.unschedule');
    const posSchedule = AGENDAMENTO.indexOf('cron.schedule');
    expect(posUnschedule).toBeGreaterThan(-1);
    expect(posSchedule).toBeGreaterThan(posUnschedule);
  });

  it('falha ruidosamente quando falta pre-requisito', () => {
    expect(AGENDAMENTO).toMatch(/RAISE EXCEPTION 'pg_cron ausente/);
    expect(AGENDAMENTO).toMatch(/fn_mark_removed_from_spot\(text\[\],boolean,numeric\) ausente/);
    expect(AGENDAMENTO).toMatch(/fornecedor SPOT\/STRICKER ausente/);
  });
});

describe('a varredura agendada nao perde as travas de seguranca', () => {
  it('monta a lista de SKUs so com o que foi sincronizado dentro da janela', () => {
    const consultaSkus = CORPO.slice(
      CORPO.indexOf('SELECT array_agg(supplier_sku)'),
      CORPO.indexOf('v_result :='),
    );
    expect(consultaSkus).toMatch(/last_synced_at >= now\(\) - make_interval\(hours => v_window\)/);
    expect(consultaSkus).toMatch(/supplier_id = v_supplier_id/);
  });

  it('nao afrouxa a cobertura minima ao chamar fn_mark_removed_from_spot', () => {
    // Terceiro argumento e a cobertura minima; omiti-lo mantem o default 0.80.
    expect(CORPO).toMatch(
      /public\.fn_mark_removed_from_spot\(v_skus, COALESCE\(p_dry_run, false\)\)/,
    );
    expect(CORPO).not.toMatch(/fn_mark_removed_from_spot\(v_skus, COALESCE\(p_dry_run, false\),/);
  });

  it('limita a janela entre 6 e 720 horas', () => {
    expect(CORPO).toMatch(/LEAST\(GREATEST\(COALESCE\(p_window_hours, 72\), 6\), 720\)/);
  });
});

describe('varredura agendada nao e chamavel por usuario logado', () => {
  it('revoga execucao de anon e authenticated', () => {
    expect(MIG).toMatch(
      /REVOKE ALL ON FUNCTION public\.fn_spot_removed_sweep_scheduled\(boolean, integer\) FROM authenticated;/,
    );
    expect(MIG).toMatch(
      /REVOKE ALL ON FUNCTION public\.fn_spot_removed_sweep_scheduled\(boolean, integer\) FROM anon;/,
    );
  });

  it('e SECURITY DEFINER com search_path fixo', () => {
    expect(MIG).toMatch(/SECURITY DEFINER\nSET search_path TO 'public'/);
  });
});
