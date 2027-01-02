CREATE OR REPLACE FUNCTION public.fn_quotes_calc_real_values()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
declare
  v_acrescimo numeric := least(50, greatest(0, coalesce(new.negotiation_markup_percent, 0)));
  v_desconto  numeric;
  v_real      numeric := null;
  v_itens     numeric;
  v_desconto_linhas numeric;
  v_pct       numeric;
  v_soma      record;
begin
  -- A soma dos itens so vale quando fecha com o subtotal desta linha. Ao salvar, o cabecalho novo chega antes
  -- dos itens novos: comparar com os itens antigos acusaria desconto que nao existe. O real so e a soma quando
  -- o apresentado bate: gravacao lancada em tabela a parte pode fazer a conta do item e a da soma divergirem.
  select * into v_soma from public.fn_quote_somar_itens(new.id, v_acrescimo);
  v_itens := coalesce(v_soma.itens, 0);
  v_desconto_linhas := round(coalesce(v_soma.desconto_linhas_apresentado, 0), 2);

  if v_itens > 0 and v_soma.subtotal_apresentado = coalesce(new.subtotal, 0) then
    v_real := coalesce(v_soma.subtotal_real, 0);
  else
    -- a soma nao fecha com este subtotal (cabecalho chegou antes dos itens, item apagado, orcamento sem itens):
    -- o real sai do proprio subtotal dividido pelo acrescimo, e desconto de linha de item antigo nao vale aqui
    v_real := round(coalesce(new.subtotal, 0) / (1 + v_acrescimo / 100.0), 2);
    v_desconto_linhas := 0;
  end if;
  new.real_subtotal := v_real;

  -- desconto efetivo derivado no servidor: o percentual tem precedencia sobre o valor; nao existe desconto negativo
  v_desconto := case when coalesce(new.discount_percent, 0) > 0
                     then round(new.subtotal * least(100, greatest(0, new.discount_percent)) / 100.0, 2)
                     else greatest(0, coalesce(new.discount_amount, 0)) end;

  -- a taxa de agora, para o gatilho do fim da transacao saber o desconto de linha vigente
  new.line_discount_amount := v_desconto_linhas;
  v_desconto := v_desconto + v_desconto_linhas;

  -- o percentual efetivo e o desconto total (cabecalho + linhas) sobre o subtotal apresentado, para a
  -- conferencia de desconto e para a trava do vendedor: o desconto do item tambem conta na aprovacao.
  -- Desconto que cabe no acrescimo nao e desconto: o efetivo nunca fica negativo.
  v_pct := case when coalesce(v_real, 0) > 0
                then round(v_desconto / v_real * 100, 2) - v_acrescimo
                else 0 end;
  new.real_discount_percent := greatest(0, coalesce(v_pct, 0));
  -- guarda o desconto sem a parte de linha para o gatilho adiado nao somar duas vezes
  new.line_discount_amount := v_desconto_linhas;

  -- A marca pending e a solicitacao de aprovacao do gestor: vale para orcamento fechado (aprovou junto com a
  -- mudanca do item) e para rascunho que ja passou do limite. Subir o desconto efetivo (inclusive por acrescimo
  -- ou por desconto de linha) exige nova aprovacao; reduzir ou manter nao marca. Aprovar esta marca (approved)
  -- nao a mexe: a aprovacao fecha o orcamento e a marca existe para travar a mudanca seguinte. Mudanca de
  -- desconto nunca apaga uma aprovacao ou recusa ja dada. O rascunho novo acima do limite nao vira pending
  -- aqui: trg_quotes_validate_discount aplica a trava do vendedor (23514) em vez de deixar passar.
  if new.real_discount_percent > 10
     and new.status not in ('approved', 'converted')
     and (tg_op = 'INSERT'
          or new.real_discount_percent > coalesce(old.real_discount_percent, 0)) then
    -- rascunho criado ou alterado que nao passa pela trava (sem vendedor ou gestor): a solicitacao nasce aqui.
    -- Vendedor com limite e recusado por trg_quotes_validate_discount (23514) antes de gravar pending.
    if coalesce(new.discount_approval_status, '') <> 'approved'
       and coalesce(new.discount_approval_status, '') <> 'rejected'
       and new.discount_approval_status is not distinct from (case when tg_op = 'UPDATE' then old.discount_approval_status else null end) then
      new.discount_approval_status := 'pending';
    end if;
  elsif tg_op = 'UPDATE'
        and new.discount_approval_status is not distinct from old.discount_approval_status then
    -- desconto caiu para dentro do limite: a marca anterior nao fica presa
    if new.discount_approval_status = 'pending' and new.real_discount_percent <= 10 then
      new.discount_approval_status := null;
    end if;
  end if;
  -- fechou agora (aprovado ou convertido nesta transacao): o recalc do fim da transacao pode refazer a conta.
  -- Fechado em transacao anterior, o total fica como esta: editar item nao regrava valor de orcamento fechado.
  if new.status in ('approved', 'converted') and (tg_op = 'INSERT' or old.status is null or old.status not in ('approved', 'converted')) then
    perform set_config('app.quotes_fechados_tx', coalesce(current_setting('app.quotes_fechados_tx', true), '') || ',' || new.id::text, true);
  end if;
  return new;
end;
$function$
