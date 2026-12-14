CREATE OR REPLACE FUNCTION public.quote_discount_approval_threshold(_seller_id uuid)
 RETURNS numeric
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  -- A alcada so acrescenta regra quando e ESTRITAMENTE maior que o maximo do
  -- vendedor: abaixo dele (max=100, alcada=10) ja governa o proprio maximo, e
  -- igual a ele (max=10, alcada=10) nao muda nada. Nos dois casos o teto da
  -- coluna nao pode ser imposto, senao criamos exigencia que hoje nao existe.
  -- Forma normal (max=5, alcada=10) devolve 10, que e o P0 #56 sendo cobrado.
  SELECT CASE
           WHEN sdl.approval_required_above IS NULL THEN NULL
           WHEN sdl.approval_required_above <= sdl.max_discount_percent THEN NULL
           ELSE sdl.approval_required_above
         END
    FROM public.seller_discount_limits sdl
   WHERE sdl.user_id = _seller_id;
$function$
