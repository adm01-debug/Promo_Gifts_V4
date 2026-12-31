-- Executar com: psql -v ON_ERROR_STOP=1 --single-transaction
-- BEGIN/COMMIT aqui dentro para que um RAISE EXCEPTION pare o arquivo inteiro,
-- e nao apenas o bloco que o levantou (achado do Supply, 31/12/2026).
begin;
-- Rollback de supabase/migrations/20270103145000_promo_eventos_0_23_0.sql
-- Volta as duas rotinas e a view que mudam de corpo ao que estava em producao (kit 0.20.1, lido em 26/12/2026).
-- A coluna evento_inbox.motivo fica: guarda registro e nao atrapalha a versao anterior.
-- As demais rotinas so mudaram o search_path, equivalente ao anterior.

CREATE OR REPLACE FUNCTION public.evento_inbox_processar(p_evento_id uuid, p_processar text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  i         public.evento_inbox%rowtype;
  v_fn      text := coalesce(nullif(btrim(coalesce(p_processar, '')), ''), 'public.tarefas_processar_evento');
  v_ret     jsonb;
begin
  select * into i from public.evento_inbox where evento_id = p_evento_id;
  if not found or i.processado_em is not null then
    return null;
  end if;
  -- Sem a funcao (sistema sem tratador em SQL, ou copia do kit sem o tarefas):
  -- o evento fica na inbox para o tratador futuro. Nao e erro do emissor.
  -- O tratador do kit tem 4 argumentos (id, tipo, origem, dados), todos ja
  -- lidos da linha em `i`; a assinatura de 1 argumento nunca existiu.
  if v_fn = 'public.tarefas_processar_evento' then
    if to_regprocedure(v_fn || '(uuid,text,text,jsonb)') is null then
      return null;
    end if;
  elsif to_regprocedure(v_fn || '(uuid)') is null then
    return null;
  end if;
  begin
    if v_fn = 'public.tarefas_processar_evento' then
      -- Os ids universais entram nas regras como campos de `dados` (mesma
      -- mescla que a edge tarefas-inbox faz em inbox.ts); os de `dados` vencem.
      v_ret := public.tarefas_processar_evento(p_evento_id, i.tipo, i.origem, coalesce(i.ids, '{}'::jsonb) || coalesce(i.dados, '{}'::jsonb));
    else
      execute format('select to_jsonb(%s($1))', v_fn) into v_ret using p_evento_id;
    end if;
  exception when others then
    insert into public.evento_inbox_erros (evento_id, tipo, erro)
    values (i.evento_id, i.tipo, left(SQLERRM, 2000))
    on conflict (evento_id) do update
      set erro = excluded.erro,
          tentativas = public.evento_inbox_erros.tentativas + 1,
          ultimo_em = now(),
          resolvido_em = null;
    return null;
  end;
  update public.evento_inbox set processado_em = now() where evento_id = p_evento_id;
  update public.evento_inbox_erros set resolvido_em = now()
   where evento_id = p_evento_id and resolvido_em is null;
  return v_ret;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.eventos_reprocessar_entrada(p_evento_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not exists (select 1 from public.evento_inbox i
                  where i.evento_id = p_evento_id and i.processado_em is not null) then
    return false;
  end if;
  update public.evento_inbox i set processado_em = null
   where i.evento_id = p_evento_id;
  -- Processa na hora; se o tratador falhar de novo, o erro volta para
  -- evento_inbox_erros com a tentativa somada e o evento fica sem processado_em.
  perform public.evento_inbox_processar(p_evento_id, null);
  return true;
end;
$function$
;

CREATE OR REPLACE VIEW public.evento_fila_motivos AS
SELECT 'sem_destino'::text AS motivo,
    NULL::text AS destino,
    count(*) AS quantidade,
    min(f.criado_em) AS mais_antiga
   FROM evento_publicacao_falha f
  WHERE ((f.motivo = 'sem_destino'::text) AND (f.republicado_em IS NULL))
  GROUP BY 'sem_destino'::text
UNION ALL
 SELECT 'entrega_morta'::text AS motivo,
    e.destino,
    count(*) AS quantidade,
    min(e.proxima_tentativa_em) AS mais_antiga
   FROM outbox_entregas e
  WHERE (e.status = 'morto'::text)
  GROUP BY e.destino
UNION ALL
 SELECT 'entrega_com_erro'::text AS motivo,
    e.destino,
    count(*) AS quantidade,
    min(e.proxima_tentativa_em) AS mais_antiga
   FROM outbox_entregas e
  WHERE (e.status = 'erro'::text)
  GROUP BY e.destino
UNION ALL
 SELECT 'inbox_com_erro'::text AS motivo,
    NULL::text AS destino,
    count(*) AS quantidade,
    min(x.primeiro_em) AS mais_antiga
   FROM evento_inbox_erros x
  WHERE (x.resolvido_em IS NULL);

DO $$
BEGIN
  IF to_regclass('public.acesso_usuario') IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'acesso_usuario_chefe_fk'
                       AND conrelid = 'public.acesso_usuario'::regclass) THEN
    ALTER TABLE public.acesso_usuario ADD CONSTRAINT acesso_usuario_chefe_fk
      FOREIGN KEY (chefe_id) REFERENCES public.acesso_usuario (colaborador_id) NOT VALID;
  END IF;
END;
$$;

DROP VIEW IF EXISTS public.evento_inbox_sem_tratador;
DROP FUNCTION IF EXISTS public.eventos_reprocessar_sem_tratador(text, timestamp with time zone, integer);
commit;
