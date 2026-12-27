# Archived Draft Migrations

These migrations were archived on 2026-07-16 during the Magazine DB audit
(PR #1705). They are kept for reference only — do NOT apply them.

| File | Reason |
|------|--------|
| `2026-07-12_magazines.sql` | STALE — uses `client_brand_colors` but live DB uses `branding` (JSONB). Missing `view_count`, `archived_at`, `deleted_at` columns. |
| `2026-07-12_magazine_reader_state.sql` | INCOMPATIBLE — declares `magazine_token` but live DB uses `magazine_token_hash` (SHA-256). |
| `2026-07-12_magazine_items_unique_product.sql` | ALREADY APPLIED — constraint exists in live DB. |
| `2026-07-15_magazine_public_token_trigger.sql` | ALREADY APPLIED — trigger `generate_magazine_public_token` exists in live DB. |

## `superadas/`

Migrations que saíram de `supabase/migrations/` em 2026-12-27 sem nunca terem sido aplicadas:
outra versão, já em produção, entrega o mesmo (exceção: `20261227100000`, cancelada por decisão do dono). Conteúdo idêntico ao original (sha256 abaixo).
Não aplicar nem devolver a `supabase/migrations/`. Motivo e versão que vale:
`scripts/migrations-superadas.json`.

| Arquivo | Número original | sha256 |
|---|---|---|
| `20261225163000_restaura_notification_templates_de_archive.sql` | `20261225163000` | `fb3ceae32806406357a368c01a427c0d20242fdc651a23fb2842f3e943b84a6c` |
| `20261226120000_rpc_publica_volta_a_responder_sem_login.sql` | `20261226120000` | `8adb97f689842abfada7eb5a052ef815dd33430f3b3d5d21714ce1ac7140c55b` |
| `20261226130000_modelos_de_notificacao_voltam_de_archive.sql` | `20261226130000` | `7e6047019c52c4c9aa5b8c6a2f81a1c13c0e5988842c1dcf2e327ed0fc6b7327` |
| `20261226143000_barramento_eventos_e_envio_de_orcamento.sql` | `20261226143000` | `2146e7c8f63ead3deed26af8d07a844d3483a43a222fe96ce0381cbf80d9760e` |
| `20261227090000_linter_views_e_backups.sql` | `20261227090000` | `6cc041ecc28dd7e00aec49baf8ece3979dcad6b3559afa3362f69ca4d6e868eb` |
| `20261227100000_kit_publico_por_token.sql` | `20261227100000` | `03f5f82915fdd0e791dcebca49d7df1b3e32ed4a2a113799dec82e3bf147fdd2` |
| `20261227140000_fecha_backups_e_view_do_aviso_supabase.sql` | `20261227140000` | `7eb8debc05b2503d04abe8bfe9bfb8fa8d60549863e77990d2953f14631463b7` |
| `20261227151000_perf_rls_auth_uid_16_policies_vivas.sql` | `20261227151000` | `835bb4463c2158c6c9ccff1ad430028a50bb102c5479b3edc978206b0c4bb134` |
| `20261227160500_dp_colaboradores_schema_real.sql` | `20261227160000` | `fdfd5ad0d27f5ad56376cc75df9af9521b8c4f469117647c730c548db713425f` |
| `20270103180000_mfa_aal2_supervisor_policies.sql` | `20261226090000` | `3b1dc194c5ce25c582f29a4cf669ab682396befa1a0fa9214bc8b3c230be0835` |
| `20270103181000_rotinas_que_falham_em_silencio.sql` | `20261227140000` | `79cabd62cf9e188e4641d64f3dbee687e9fdefa10cc72c7e510103ddfcaf3717` |
| `20270103182000_spot_harvest_janela_de_leitura_90min.sql` | `20261225240000` | `0baf2699317c7879f48647044fa3e4b06c08733418fc62095d59bfcc7ee021e7` |
