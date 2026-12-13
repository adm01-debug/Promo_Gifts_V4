-- ROLLBACK de 20261220190000_medallion_1_3_ddl_aditiva_colunas_prata.sql
--
-- Nada a desfazer em dado. As 5 colunas são nulas, sem DEFAULT e nenhuma função do repositório as lê ou grava
-- (a 1.3 não as usa; ficam prontas para os blocos que o plano 0.A prevê). Regra do dono: nada se apaga. As colunas FICAM; se alguém quiser removê-las
-- depois de confirmar que nenhum bloco as usa, é decisão do dono, em migration própria.
-- Este arquivo existe só para o contrato "toda migration tem rollback" e é seguro rodar (não altera nada).

SELECT 1;
