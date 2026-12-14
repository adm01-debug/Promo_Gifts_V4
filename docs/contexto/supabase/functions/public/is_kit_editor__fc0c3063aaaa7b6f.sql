CREATE OR REPLACE FUNCTION public.is_kit_editor(_kit_id uuid, _user_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT CASE
           WHEN _user_id IS NULL THEN false
           WHEN _user_id IS DISTINCT FROM auth.uid()
                AND NOT public.has_role(auth.uid(), 'dev'::public.app_role) THEN false
           ELSE EXISTS (
             SELECT 1 FROM public.kit_collaborators
             WHERE kit_id = _kit_id AND user_id = _user_id AND permission = 'edit'
           )
         END;
$function$
