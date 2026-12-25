-- Receptor do barramento do ecossistema no Promo_Gifts_V4.
--
-- A entrada (`eventos-inbox`) e generica: aceita todo tipo do registro central,
-- confere a assinatura HMAC e grava em `evento_inbox` sem duplicar. O que este
-- sistema FAZ com cada tipo entra depois, por gatilho na `evento_inbox`.
--
-- Aqui so registramos o Zapp como destino, para que o fato local chegue a
-- plataforma de atendimento. `url` fica nula de proposito: a edge
-- `eventos-despachante` pula destino sem endereco e o evento continua na outbox
-- (nada e perdido). Assim que o Zapp publicar a URL dele, a migration do Zapp
-- preenche esta linha e a entrega comeca sem deploy aqui.

insert into public.evento_destinos (nome, url, tipos, segredo_env, nome_chave, ativo)
select 'zapp', 'https://placeholder.invalid/eventos-inbox', array['*'],
       'PROMO_EVENTOS_ZAPP', 'ativa', false
where not exists (select 1 from public.evento_destinos where nome = 'zapp');

-- Enquanto o endereco nao existe, o destino fica inativo: outbox sem entrega e
-- melhor do que entrega para lugar nenhum.
update public.evento_destinos set ativo = false
 where nome = 'zapp' and url = 'https://placeholder.invalid/eventos-inbox';
