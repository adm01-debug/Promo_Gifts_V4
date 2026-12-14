CREATE OR REPLACE FUNCTION public.handle_password_reset_request()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  -- Tenta encontrar o user_id correspondente ao email na auth.users
  SELECT id INTO NEW.user_id 
  FROM auth.users 
  WHERE email = NEW.email 
  LIMIT 1;
  
  -- Se não encontrar o usuário, podemos opcionalmente impedir a criação
  -- ou deixar o gestor decidir. Aqui vamos permitir para não dar erro de UI,
  -- mas o gestor verá que não há user_id associado.
  
  RETURN NEW;
END;
$function$
