# Plano de 200 etapas — Promo Gifts V4

> Este documento só planeja. Nenhuma etapa foi executada ao escrevê-lo. O repositório é público: item de segurança aparece só pelo ID e pelo título que a auditoria já publica.

## 1. Cabeçalho

| Campo | Valor |
|---|---|
| Sistema | Promo Gifts V4 (`adm01-debug/Promo_Gifts_V4`, branch base `main`) |
| Data do plano | 25/12/2026 |
| HEAD atual da `main` | `b68a3ff1` (25/12, 06:06 UTC). A conferência item a item foi feita em `cdadf5b6a` (25/12, 05:10 UTC), um commit antes |
| Auditoria 1 | `docs/AUDITORIA_PLANEJADO_NAO_EXECUTADO_2026-10-11.md` e anexos A01–A11 — HEAD `72ae243`, 11/10/2026 |
| Auditoria 2 | `docs/auditoria-planejado-nao-implementado-2026-11-28/` — HEAD `110dc341f`, 28/11/2026, catálogo de 4.312 linhas; revalidação de 05/12 em `1e05da7b`, com notas até 13–14/12 |
| Pendências oficiais | `docs/pendencias/` — P0 e P1 revalidados em 02/12; atualização de 14/12 (HEAD `4d1c7c6ed`, CSV de 384 linhas) |
| Banco | retrato automático da branch `contexto`, coletado em 25/12 às 05:30 UTC (estrutura; não traz dado de linha) |
| Itens em aberto neste ciclo | 317 — 41 P0, 225 P1, e 51 P2/P3 que a auditoria registra como implementados errado, regressão ou documento falso |
| Etapas | 200 (5 de preparação, 185 em 8 ondas, 10 de fechamento) |
| Decisões do dono | 76 |
| Etapas que pedem aprovação do dono (R3) | 85 |

**Diferenças entre as auditorias e como foram resolvidas**

- A auditoria mais nova vale. Dos 1.271 itens de 11/10, 1.101 foram ligados a uma linha do catálogo de 28/11; os outros 170 não constam mais dele (concluídos ou derrubados na verificação). O mapa está em `mapa_auditoria_2026-10-11.csv`.
- A auditoria de 28/11 contava 63 P0 e 403 P1. A revalidação de 02 a 14/12 fechou boa parte, e este plano reconferiu em 25/12 os que seguiam abertos.
- Do inventário deste ciclo (625 IDs), 308 já estavam resolvidos em 25/12 e ficaram fora (seção 8).
- O anexo A de 05/12 tem textos trocados em AUT-033, AUT-035 e em linhas do CSV de 14/12; a correção é a E172.
- Os P2 e P3 do catálogo de 28/11 (3388 linhas) **não** cabem em 200 etapas honestas e não foram reconferidos um a um. Estão em `catalogo_destino.csv` como "fora deste ciclo", e a E200 monta a lista do próximo.

**Arquivos desta pasta:** `PLANO_200_ETAPAS.md` (este), `plano_200_etapas.csv` (andamento das etapas), `catalogo_destino.csv` (destino de cada linha do catálogo de 28/11) e `mapa_auditoria_2026-10-11.csv` (IDs de 11/10 → catálogo).

## 2. Resumo para o dono

1. **Onda 1:** fecha o que pode custar dinheiro ou dar acesso indevido. É a mais importante e depende de você em duas coisas: a data das rotações e o anexo privado.
2. **Onda 2:** tira da frente do cliente e do vendedor tela que promete e não cumpre.
3. **Onda 3:** para de mostrar dado simulado ou vazio como se fosse real.
4. **Onda 4:** faz rodar publicação de funções, sincronizações, avisos de queda e backup. Hoje 101 das 111 funções no ar diferem do código, e o backup semanal de dados nunca terminou.
5. **Onda 5:** monta as bases que permitem provar o resto, como testes, portões e ambiente de teste.
6. **Ondas 6 e 7:** completam o que está pela metade e começam o que nunca começou.
7. **Onda 8 e fechamento:** limpam sobras e corrigem os documentos falsos.
8. **De você:** 76 decisões; 85 etapas só entram com o seu sim (banco, segredos, automações, custo). 70 etapas esperam alguma decisão.
9. **Urgente fora do código:** a loja respondeu erro por horas em 17, 22 e 24–25/12, nas mesmas janelas em que a Vercel bloqueou publicações. O motivo só aparece no seu painel (D17).

## 3. Decisões pendentes

Ordenadas pelo número de etapas que destravam. Responder "D01: A" basta.

| Decisão | Assunto | Recomendação | Etapas que esperam |
|---|---|---|---|
| D01 | Vale pagar um segundo projeto de banco para servir de ambiente de teste? Hoje todo teste que grava ou roda na produção ou não roda. E, enquanto… | (A), porque é a causa comum de boa parte dos testes parados; as provas da (B) não precisam esperar o… | E037, E038, E050, E112, E120 a E122, E156, E188, E189 |
| D02 | Quem informa os dados das caixas do kit (carga máxima, fechamento, tampa ou berço, mínimo por embalagem e acabamento das 14 embalagens ativas)?… | (B) primeiro, porque caixa que não aguenta o kit é prejuízo; (A) em seguida. | E159, E163 a E165 |
| D03 | No Kit Maker, múltiplo de venda, prazo e desconto por quantidade viram regra do sistema ou continuam acerto manual do vendedor? Se virarem regra:… | B agora (tira da tela uma tabela que sugere desconto que não existe) e A quando a tabela de faixas estiver… | E034 a E036 |
| D04 | A segunda etapa de login (código no celular) passa a ser exigida pelo servidor para quem é supervisor ou acima. Quantos dias de prazo para quem… | (A) agora e (B) como segundo passo, porque o risco maior está em poucas contas e o prazo evita trancar… | E026 a E028 |
| D05 | Em que data você troca, numa janela só, as credenciais listadas na auditoria (banco, fornecedores, Cloudflare, geração de imagem, tokens do… | (A), porque fecha tudo de uma vez e dá um recibo só para vários itens P0. | E023, E024, E029 |
| D06 | Quando um usuário retira o consentimento dos termos ou da privacidade, o que acontece com a conta dele? | (A), porque separa retirar o aceite de apagar a conta e evita perda sem volta. | E160 a E162 |
| D07 | Podemos criar no banco um acesso somente leitura para as checagens automáticas, com senha gerada e cadastrada pelo dono como segredo do repositório? | (A). | E116 a E118 |
| D08 | Há 35 PRs abertas com mudança de banco, várias repetindo a mesma migration com números diferentes. Qual PR entra por assunto e quais são fechadas? | (A), com a #5748 reduzida ao script e à allowlist, porque a #5801 já resolveu as colisões de versão e… | E088, E089, E145 |
| D09 | Há duas PRs abertas para a mesma correção ('arte de personalização legível apenas pelo dono'): a #5747 traz a função de upload + a regra de banco… | A (ou C se o conflito da #5747 for grande). Não seguir B sozinha. | E025, E030, E031 |
| D10 | Quais contas de teste que estão na produção podem ser apagadas e quais ficam para os robôs de teste? | (A), porque as contas de teste distorcem os números de usuários e aumentam o número de portas de entrada. | E064, E065 |
| D11 | O lote de 12 a 14/12 registrou no banco quase todas as migrations que estavam só no repositório. Onde a conferência mostrar versão registrada que… | (B), porque o lote já mostrou os dois problemas: aplicou uma migration que o veredito de 02/12 mandava não… | E090, E091 |
| D12 | Qual regra de desconto vale: a escrita no manual (até 15% livre, 15–30% gerente, acima de 30% só o dono, trava em 70%) ou os tetos por vendedor… | (C) para o percentual, porque preserva os tetos que já existem e não muda nada sozinho; e, para o valor em… | E146, E147 |
| D13 | O contador confirma as alíquotas de IPI dos códigos NCM que estão sem valor? | (A), porque é risco fiscal direto; a E054 entrega antes a lista exata dos NCM sem valor que realmente têm… | E169, E170 |
| D14 | Você libera a leitura da configuração de login do Supabase (token novo de leitura) e do Cloudflare, ou manda os prints das telas? E o cadastro… | (A), porque resolve também a CI vermelha da issue #5638; cadastro aberto desligado, como já está no… | E032 |
| D15 | Duas PRs abertas carregam os mesmos arquivos da prova da fila de reenvio de webhooks (#5807 e #5560; a #5691 foi fechada em 25/12). Qual entra e… | (A). | E033 |
| D16 | Onde guardar a cópia semanal dos dados do banco? Do jeito que o workflow está escrito, ela iria para um arquivo do GitHub Actions, e o repositório… | (A), porque tira a cópia do GitHub e do Supabase ao mesmo tempo; (B) só como paliativo enquanto o bucket… | E167 |
| D17 | A loja respondeu erro 503 por horas em 17/12, 22/12 e 24–25/12 e, nas mesmas janelas, a Vercel recusou os deploys ('Blocked'). O painel da Vercel… | Primeiro confirmar a causa no painel (5 minutos, com os horários da etapa E043); se for limite ou pausa… | E142 |
| D18 | O backup com volta a um ponto no tempo (PITR) está ligado no painel do Supabase? Qual a retenção, a data do último backup e, se existir o de… | (A) já, e (B) se o painel mostrar PITR desligado: várias mudanças destrutivas têm o PITR como única volta… | E157 |
| D19 | O repositório continua público ou vira privado? E a entrada de código na main passa a exigir a aprovação de uma segunda conta? | (A), nesta ordem: rotações, levantamento, privado. Ficar privado não desfaz cópia já feita, então não… | E111 |
| D20 | O papel 'coordenador' vai existir de verdade, com poderes próprios entre vendedor e supervisor? | (A), porque em 13/12 havia 0 contas coordenador e 0 gerente entre 86, e criar o nível agora mexe em… | E182 |
| D21 | O login com Google vai ser ligado ou o botão sai da tela? | (A), porque tira o erro da primeira tela já e não impede o (B). | E049 |
| D22 | O plano de outubro previa 3 pastas privadas novas por vendedor (mockups, orçamentos, Magic Up). Depois disso os arquivos existentes foram fechados… | (A), condicionado ao resultado de E140 e à conferência com o anexo privado. | E140 |
| D23 | Vale a decisão de 07/05/2026 de não ter link público para coleção, favoritos e comparação, ou você quer liberar o compartilhamento público de… | (A), porque é a decisão registrada e não abre leitura sem login; (B) só com a sua palavra explícita | E186 |
| D24 | O cadastro de gravação peça por peça de cada produto (componente, local e técnica) está vazio. Vamos preencher produto a produto ou assumir que a… | (B), porque o orçamento já lê as áreas de gravação e a regra por grupo foi carregada em 14/12; preencher… | E185 |
| D25 | A análise de segurança de código (CodeQL) passa a barrar o merge de verdade, ou a documentação deixa de dizer que ela é obrigatória? | (A), porque o repositório é público e vários agentes mergeiam sem revisão humana; o custo é um job que já… | E187 |
| D26 | As verificações automáticas de segurança do banco (permissão de escrita para visitante, permissões de RPC, funções com privilégio elevado,… | (A), porque era o que o plano de 14/11 previa e hoje nenhum check ativo olha concessão de escrita a… | E123 |
| D27 | Criar o token somente leitura de administração que a guarda da política do GitHub Actions precisa (segredo BRANCH_PROTECTION_READ_TOKEN)? | (A), porque é o único jeito de detectar a mudança de política antes de a CI parar. | E114 |
| D28 | De onde vem o histórico de compras do cliente (Cliente 360), agora que o pedido nasce no Promo Champions? | (C) agora, porque hoje a tela mostra zero como se o cliente nunca tivesse comprado; (A) quando o Champions… | E066 |
| D29 | Qual transportadora/serviço vai dar o preço do frete por CEP? O lado da Loggi já está escrito e só espera a credencial. | (A), porque é o único caminho já construído de ponta a ponta | E144 |
| D30 | Os fluxos do n8n dos fornecedores não estão no repositório e não conseguimos auditar o n8n. Você exporta os fluxos ou libera um acesso só de leitura? | (A), porque resolve os dois itens numa sessão e não depende de trabalho manual seu | E115 |
| D31 | Por onde você quer ser avisado quando a loja cai, um deploy falha, uma rotina agendada falha ou o backup falha? Hoje o aviso é só uma issue no GitHub. | (A), porque não pede ferramenta nova; se você já usa Slack no dia a dia, (B) dá menos trabalho, pois o… | E168 |
| D32 | Você fornece o endereço (DSN) do GlitchTip/Sentry para os erros das edge functions? Pode ser um projeto novo no mesmo GlitchTip que o site já usa. | (A). | E158 |
| D33 | Quando nenhuma caixa serve, o botão 'Falar com o comercial' do montador de kit abre o WhatsApp sem destinatário. Para onde ele deve levar? | (A), porque o resto do sistema já abre conversa no Zapp Web V2. Tarefa no Bitrix não entra: ele está de saída. | E113 |
| D34 | O resumo do kit deve mostrar cotação de frete real por CEP? Com qual transportadora/contrato, quem paga a consulta e por quanto tempo a cotação vale? | A, depois que o etapa de frete confirmar a edge `freight-quote` publicada e estável; até lá, B. | E155 |
| D35 | A vitrine 'kits em destaque' e a aba 'Sugeridos' estão vazias (0 templates cadastrados). Quais kits devem aparecer (o plano fala em seis) e com… | A. | E183 |
| D36 | A revista não gera PDF no servidor: os botões 'PDF' e 'Baixar PDF' abrem a impressão do navegador, e a pessoa escolhe 'Salvar como PDF'. Isso… | B. | E051 |
| D37 | Depois da decisão de 13/12 (aprovação, recusa e pedido só no Promo Champions), o cliente ainda deve abrir o orçamento do Gifts por link, só para ver? | (B), porque a emissão do link foi desligada de propósito em 13/12 e o acompanhamento foi atribuído ao… | E184 |
| D38 | O teto de 50% de acréscimo na negociação é regra fixa ou deve ser ajustável (por empresa ou por vendedor)? | (A), porque o 50 está repetido em 3 arquivos do front e na função do banco e ninguém pediu teto diferente. | E141 |
| D39 | A bateria completa de testes de tela (desligada desde 14/11) volta a rodar? E os testes de carrinho, estoque e orçamento que foram religados e só… | (A), porque entrega sinal verde confiável sem custo novo de fila e segue o plano de 14/11 (fundir no… | E166 |
| D40 | Quais contas de teste o robô usa? Hoje o usuário padrão entra, mas o login de administrador de teste é recusado (senha/segredo inválido) e a conta… | (A), porque o helper de login já aceita papel por credencial (e2e/helpers/auth.ts:232-276) e a opção não… | E143 |
| D41 | No painel do GitHub: ligar a checagem de validade dos segredos achados e os padrões extras, e impedir que quem pede uma publicação aprove a própria? | (A), porque bloquear a autoaprovação com um único aprovador trava a esteira inteira. | nenhuma; fecha na E198 |
| D42 | O estoque da SPOT voltou a chegar por uma coleta feita pelo próprio banco, sem o n8n. Podemos dar o fluxo n8n de estoque SPOT como aposentado, ou… | (A), porque a coleta direta já roda com sucesso nas últimas execuções de 25/12 e fica versionada no… | nenhuma; fecha na E198 |
| D43 | O sistema precisa apagar fisicamente uma conta de usuário, ou basta anonimizar (como faz hoje)? | (A), porque a anonimização já atende o pedido do titular e o histórico do orçamento precisa de autor. | nenhuma; fecha na E198 |
| D44 | As travas de login (bloqueio por tentativas, cidade e IP) devem passar para dentro do próprio serviço de login do Supabase? | (A), porque um erro no hook para o login de todo mundo e o MFA no servidor cobre a maior parte do risco antes. | nenhuma; fecha na E198 |
| D45 | Duas peças do painel administrativo estão prontas e não aparecem em lugar nenhum: o cartão de prazo da técnica de gravação e a janela de detalhes… | (A), porque a fila e os limites de desconto, que eram o centro do item, já estão no ar e ninguém pediu… | nenhuma; fecha na E198 |
| D46 | Abrimos um chamado na Supabase para fechar a permissão do esquema interno de rede, que só eles conseguem mudar, ou aceitamos o risco registrado? | (B), porque custa pouco e elimina a dependência de ninguém errar a configuração; enquanto isso vale (A). | nenhuma; fecha na E198 |
| D47 | Duplicar kit hoje copia os valores do próprio kit do vendedor direto na tabela. Queremos uma função oficial no banco para essa cópia? | (A) agora; (B) quando houver outra mudança de banco no Kit Maker para ir junto. | nenhuma; fecha na E198 |
| D48 | O alcance de leitura da lista de tipos de material descrito no anexo privado é o desejado? | (A) se a lista não for considerada dado comercial; a escolha é do dono com o anexo privado em mãos. | nenhuma; fecha na E198 |
| D49 | A trava de quantidade mínima no banco vale ao criar o item do orçamento. Deve valer também quando a quantidade de um item existente é alterada? | (B) depois de contar os itens antigos abaixo do mínimo, porque a edição por chamada direta escapa da tela. | nenhuma; fecha na E198 |
| D50 | O destino do Bitrix já está decidido e escrito (sai do ecossistema). Falta o dono aprovar a entrada das PRs que tiram o que sobrou e autorizar… | (A), porque a decisão de negócio já foi tomada e o que resta é só execução parada em PR aberta. | nenhuma; fecha na E198 |
| D51 | Quando o cliente ainda não tem histórico, o Cliente 360 mostra números de exemplo marcados como simulados ou mostra 'ainda sem dados deste cliente'? | (A) já, porque cumpre a regra de não apresentar dado simulado como real com o menor diff; (B) pode vir depois | nenhuma; fecha na E198 |
| D52 | Você informa o NCM dos produtos ativos que estão sem NCM e autoriza renovar a 'fotografia certificada' da estrutura do banco, para o alerta de… | (A), porque produto sem NCM não calcula imposto e um alerta sempre ligado deixa de alertar | nenhuma; fecha na E198 |
| D53 | Vale unificar agora a rotina que padroniza cor, tamanho e preço dos 4 fornecedores, com risco de mexer em produto que já está no ar? | (B) até a E099 mostrar a diferença real; hoje nada quebra para o usuário e a opção de 'remover as… | nenhuma; fecha na E198 |
| D54 | Com a fila de robôs do GitHub saturada (medido nas PRs #5724 e #5777), vale gastar mais jobs por PR para rodar a suíte inteira de testes e para… | (B), porque resolve o 'ninguém executa a suíte completa' sem piorar a fila e não briga com as PRs de… | nenhuma; fecha na E198 |
| D55 | Liberar leitura no projeto Promo Champions para o executor (ou confirmar por escrito 1 orçamento de exemplo recebido lá), para provar a entrega de… | (A), porque a prova fica repetível e serve às outras integrações com o Champions. | nenhuma; fecha na E198 |
| D56 | Conectar a conta Dropbox (gerar a credencial) ou aposentar a tela /dropbox? | (B) se ninguém usa — não há link para /dropbox no menu nem na busca; (A) só se o time comercial pedir. | nenhuma; fecha na E198 |
| D57 | Vincular cada vendedor ao seu cadastro no CRM: quem faz, e a partir de qual lista? | (A), porque o vínculo decide quais clientes cada vendedor enxerga; a lista de E041 torna o trabalho mecânico. | nenhuma; fecha na E198 |
| D58 | Quem aprova a publicação de edge functions em produção, e em quanto tempo? As duas últimas publicações esperaram 6,6 dias pela aprovação e foram… | (B), porque a espera pela aprovação é a causa medida do drift; junto, decidir as PRs #5607 (um deploy não… | nenhuma; fecha na E198 |
| D59 | A limpeza de dados de teste só exige a marca [E2E] nos orçamentos; pedidos, notificações, lembretes, mockups e favoritos de teste são apagados… | (B), porque a lista de e-mails já falha fechada e (A) mexe em 6 tabelas de produção. | nenhuma; fecha na E198 |
| D60 | A chave da ElevenLabs (voz) existe no painel do Supabase? O cadastro do admin mostra a integração como ativa com valor vazio. | (B) se a voz não é usada no dia a dia; (A) se é. | nenhuma; fecha na E198 |
| D61 | Quinze contratos de integração ainda aceitam a versão 1 como padrão, com data de desligamento vencida. Desliga a v1 (integrações antigas param) ou… | (B) agora e (C) em seguida — hoje a data é só um cabeçalho informativo e nada quebra. | nenhuma; fecha na E198 |
| D62 | Três rotinas secundárias ainda usam o leitor de páginas pago (Jina), que recusa por falta de saldo desde julho. Recarregamos o saldo ou desligamos… | (B) se a E075 mostrar que as 3 rotinas não alimentam nada que o vendedor usa; caso contrário (A). Em… | nenhuma; fecha na E198 |
| D63 | A leitura autenticada do portal da Só Marcas (faixas de preço e caixa master) nunca trouxe dado. Você renova o acesso desse portal no cofre de… | (A), porque os jobs já existem e rodam; falta só o acesso válido | nenhuma; fecha na E198 |
| D64 | No painel do Supabase, trocar a estratégia de conexões do login (Auth) de número fixo (10) para percentual. | (A). | nenhuma; fecha na E198 |
| D65 | Guardar em um cofre externo (1Password ou Bitwarden) a cópia dos segredos das edge functions, que hoje existem só dentro do Supabase. | (A). | nenhuma; fecha na E198 |
| D66 | O banco está no menor tamanho (90 conexões) e as conexões paradas da API nunca são devolvidas. Você paga um banco maior, reduz o pool de conexões,… | (B) primeiro, por não ter custo e ser mensurável; (A) se os 'job startup timeout' do pg_cron (11 em 25/12,… | nenhuma; fecha na E198 |
| D67 | As configurações externas da ação r3 (proteção contra envio de segredo no GitHub, Cloudflare na frente do domínio e a parte da Vercel) estão como… | (A). | nenhuma; fecha na E198 |
| D68 | Duas definições do Kit Maker seguem sem resposta escrita: (D5) o PDF do kit pode ser a impressão do navegador ou precisa de um serviço próprio?… | A. | nenhuma; fecha na E198 |
| D69 | A regra de 21/11 (D7) diz que o app nunca marca um kit como 'publicado' ou 'compartilhado'. Há duas PRs abertas (#5813 e #5599) que criam um link… | C até você decidir; se for B, só com revisão de segurança em privado e validade do link definida. | nenhuma; fecha na E198 |
| D70 | (D1) O cliente é obrigatório só no documento timbrado (e opcional no mockup) ou continua opcional em tudo? (D2) O Pantone detectado pelo sistema é… | A (segue a proposta registrada e a frase do adendo: 'sugestão nunca vira selo de confirmação automática'). | nenhuma; fecha na E198 |
| D71 | O Magic Up tem 6 definições de negócio sem resposta (documento de 08/10): (3.1) onde mora a imagem e quem vê a de quem; (3.2) teto de gerações… | B agora, A depois. A 3.1 já está em boa parte respondida pelo que foi feito (MOC-006 e MOC-007: imagem… | nenhuma; fecha na E198 |
| D72 | Notificação push no navegador/celular: construir agora ou tirar do plano? | (B), porque não existe uma linha de código de push no HEAD e a tabela de inscrições foi arquivada. | nenhuma; fecha na E198 |
| D73 | Produtos ativos sem área de gravação cadastrada: quem cadastra (e por qual fornecedor começa), ou o orçamento passa a avisar que o produto não tem… | Decidir depois do número de E132; se a falta se concentrar em poucos fornecedores, (A) para esses e (B)… | nenhuma; fecha na E198 |
| D74 | O orçamento deve cotar o frete da transportadora dentro da própria tela (guardando o CEP de entrega do cliente), ou o frete continua digitado e a… | (B) agora; (A) quando a credencial da transportadora e o deploy da edge estiverem confirmados pelo etapa… | nenhuma; fecha na E198 |
| D75 | Funções de orçamento/pedido que ninguém chama mais: remover do banco ou manter documentadas? | (A), depois de E003 — sem o anexo não dá para escrever a etapa sem deduzir o que a auditoria omitiu. Antes… | nenhuma; fecha na E198 |
| D76 | A validade padrão do orçamento é de 7 dias (o que o sistema faz) ou de 30 dias (o que o manual de regras diz)? | (A), porque o sistema já tem fonte única de 7 dias desde #4537 e a expiração automática roda por essa data. | nenhuma; fecha na E198 |

### D01 — decisão

- **Pergunta:** Vale pagar um segundo projeto de banco para servir de ambiente de teste? Hoje todo teste que grava ou roda na produção ou não roda. E, enquanto ele não existe, você autoriza provas únicas e controladas na produção?
- **Itens afetados:** AUT-019, BD-063, BD-070, KIT-011, KIT-009, KIT-052, MOC-008, MOC-011, MAG-002, ORC-021, ORC-003, ORC-035, TST-006, TST-010, TST-011, TST-005, TST-007, TST-021, TST-025, TST-032, TST-015, TST-009, TST-031, CI-004, INF-005, INF-015
- **Opções:**
  - **A:** Criar o ambiente de teste (staging) com a mesma estrutura do banco e dado fictício, e autorizar já as provas únicas da opção B. _Custo mensal de mais um projeto (⚠ confirmar o valor no painel) e 1 a 2 semanas para montar. Tira teste da produção._
  - **B:** Sem ambiente novo; autorizar só provas únicas na produção: 1 orçamento de kit por percurso, mockup com teto de 2 gerações, 1 revista publicada e despublicada, 1 conta descartável para a exclusão de dados (LGPD). _Sem custo fixo; pronto em dias. Deixa registro de teste marcado até a limpeza, e os testes que gravam seguem sem rotina._
  - **C:** Nem um nem outro agora. _Custo zero. O orçamento de kit, o mockup, a revista e a exclusão de dados seguem sem prova de ponta a ponta._
- **Recomendação:** (A), porque é a causa comum de boa parte dos testes parados; as provas da (B) não precisam esperar o ambiente ficar pronto.
- **Etapas bloqueadas:** E037, E038, E050, E112, E120 a E122, E156, E188, E189
- **Se não houver resposta:** Nada grava na produção. As etapas bloqueadas ficam paradas e as provas que rodam em Postgres descartável seguem normalmente.

### D02 — decisão

- **Pergunta:** Quem informa os dados das caixas do kit (carga máxima, fechamento, tampa ou berço, mínimo por embalagem e acabamento das 14 embalagens ativas)? Hoje a carga máxima usa um campo com valores impossíveis (a auditoria cita 15 kg numa caixa de 37 g).
- **Itens afetados:** KIT-013, KIT-008, KIT-058, KIT-040, CAT-002, EST-002
- **Opções:**
  - **A:** Você ou o comercial preenche uma planilha com todos os dados; o sistema ganha os campos e passa a validar. _1 migration aprovada por você + carga de dados; depende da planilha._
  - **B:** Só a carga máxima agora, mais o acabamento das 14 embalagens na tela de cadastro que já existe. _Minutos na tela; etapas menores; KIT-013 fica aberto._
  - **C:** Sem dado confiável: a tela mostra "carga não informada". _1 PR de tela; perde a trava de sobrepeso até haver dado._
- **Recomendação:** (B) primeiro, porque caixa que não aguenta o kit é prejuízo; (A) em seguida.
- **Etapas bloqueadas:** E159, E163 a E165
- **Se não houver resposta:** Nada muda no banco; o kit segue validando peso com o dado atual e o PDF segue sem o acabamento.

### D03 — decisão

- **Pergunta:** No Kit Maker, múltiplo de venda, prazo e desconto por quantidade viram regra do sistema ou continuam acerto manual do vendedor? Se virarem regra: qual o múltiplo por produto e qual a tabela de preço/desconto por faixa (50, 100, 200, 500, 1000 kits)?
- **Itens afetados:** KIT-005, KIT-041, KIT-023, KIT-029, KIT-042
- **Opções:**
  - **A:** Regra no sistema: múltiplo por produto, tabela de faixas por quantidade do kit e conferência no servidor. _3 etapas (E034, E035 e E036), 1 migration em produção (R3); você entrega a tabela de faixas e os múltiplos._
  - **B:** Acerto manual: o sistema mostra só mínimo e prazo; o bloco 'Preço por Quantidade' sai da tela ou passa a dizer que o preço unitário não muda com a quantidade. _1 PR de tela (E036 reduzida), sem migration; desconto segue na mão do vendedor/gestor._
  - **C:** Meio-termo: só o múltiplo vira regra; desconto por faixa continua manual. _1 migration pequena (R3) + 1 PR de tela._
- **Recomendação:** B agora (tira da tela uma tabela que sugere desconto que não existe) e A quando a tabela de faixas estiver definida.
- **Etapas bloqueadas:** E034 a E036
- **Se não houver resposta:** Nenhuma migration é escrita e a tela não muda; E034, E035 e E036 ficam paradas e o P0 KIT-005 continua aberto.

### D04 — decisão

- **Pergunta:** A segunda etapa de login (código no celular) passa a ser exigida pelo servidor para quem é supervisor ou acima. Quantos dias de prazo para quem ainda não cadastrou, e os vendedores entram na regra?
- **Itens afetados:** AUT-002, AUT-010
- **Opções:**
  - **A:** Supervisor ou acima, com prazo de 14 dias; quem não cadastrar perde as telas administrativas no 15º dia. Vendedor fica de fora por enquanto. _5 minutos por pessoa. O desenho da PR #5816 (lista de exceções visível) já serve._
  - **B:** Igual ao A e, depois de 30 dias sem problema, os vendedores também, com prazo próprio. _Cerca de 80 contas para orientar; gera chamado de suporte (troca de celular, código perdido)._
  - **C:** Exigir de todos hoje. _Tranca 3 das 4 contas administrativas na hora._
- **Recomendação:** (A) agora e (B) como segundo passo, porque o risco maior está em poucas contas e o prazo evita trancar quem administra o sistema.
- **Etapas bloqueadas:** E026 a E028
- **Se não houver resposta:** E026 deixa a migration pronta e testada em PR aberta, sem aplicar. A trava da tela, que já existe, continua.

### D05 — ação do dono

- **Pergunta:** Em que data você troca, numa janela só, as credenciais listadas na auditoria (banco, fornecedores, Cloudflare, geração de imagem, tokens do GitHub, contas de teste, token da revista e chave de IA) e devolve o recibo de cada uma?
- **Itens afetados:** AUT-003, AUT-006, AUT-011, AUT-013, AUT-014, AUT-018, AUT-020, AUT-022, AUT-023, AUT-024, AUT-044, AUT-045, AUT-093, AUT-094, AX-17, TST-004, INF-008
- **Opções:**
  - **A:** Janela única com um agente ao lado, seguindo o roteiro da PR #5774: mudar para o formato novo de chaves do banco e só então desligar as antigas. _Meio dia seu. Desligar as chaves antigas antes dos passos 1 a 4 do roteiro derruba o site. Inclui repor crédito no provedor de IA._
  - **B:** Trocar uma credencial por semana, começando pela do banco. _Menos risco de parar tudo junto; o período até terminar é maior._
  - **C:** Não trocar e assumir o risco por escrito. _Sem trabalho; o risco descrito no anexo privado continua._
- **Recomendação:** (A), porque fecha tudo de uma vez e dá um recibo só para vários itens P0.
- **Etapas bloqueadas:** E023, E024, E029
- **Se não houver resposta:** Nenhuma chave é tocada. As etapas de conferência ficam prontas, esperando o recibo.

### D06 — decisão

- **Pergunta:** Quando um usuário retira o consentimento dos termos ou da privacidade, o que acontece com a conta dele?
- **Itens afetados:** AUT-043
- **Opções:**
  - **A:** A retirada fica registrada e, no próximo acesso, o sistema pede o aceite de novo; sem aceitar, não entra. A exclusão dos dados segue pelo botão de anonimizar que já existe. _1 mudança pequena no banco (um índice hoje impede gravar a retirada) e 1 PR de tela._
  - **B:** Retirar o consentimento dispara a anonimização da conta. _Irreversível; um clique errado apaga a identidade de um vendedor ativo._
- **Recomendação:** (A), porque separa retirar o aceite de apagar a conta e evita perda sem volta.
- **Etapas bloqueadas:** E160 a E162
- **Se não houver resposta:** Nada muda na tela; o aceite continua sendo registrado. E160, E161 e E162 esperam.

### D07 — ação do dono

- **Pergunta:** Podemos criar no banco um acesso somente leitura para as checagens automáticas, com senha gerada e cadastrada pelo dono como segredo do repositório?
- **Itens afetados:** BD-036
- **Opções:**
  - **A:** Autorizar: agente abre a migration do papel; dono define a senha no painel e cadastra o segredo. _Sem custo; reduz o alcance de um vazamento de segredo do CI._
  - **B:** Não criar. _As checagens de leitura continuam usando a credencial que aplica DDL._
- **Recomendação:** (A).
- **Etapas bloqueadas:** E116 a E118
- **Se não houver resposta:** E116 fica como PR aberta; E117 e E118 não começam.

### D08 — decisão

- **Pergunta:** Há 35 PRs abertas com mudança de banco, várias repetindo a mesma migration com números diferentes. Qual PR entra por assunto e quais são fechadas?
- **Itens afetados:** B-BD-01, BD-012, BD-041, BD-051, B-BD-07, B-BD-08, BD-316
- **Opções:**
  - **A:** Entrar pela PR consolidada #5801 (9 migrations renumeradas, aplicadas uma a uma em ordem) e fechar as PRs que repetem o mesmo SQL: por inteiro #5761, #5749, #5746, #5754, #5603, #5770, #5736 e #5745; só na parte repetida #5748, #5764, #5518 e #5684. _1 merge + 9 aplicações em ordem de versão; a #5801 não traz o ajuste do script do linter nem a allowlist, que só a #5748 tem._
  - **B:** Entrar por assunto: #5748 (linter completo), #5761 (portal, notificações, desempenho) e as demais uma a uma; fechar a #5801. _Mais merges e mais conflitos em MIGRATIONS_SYNC_LOG.md; há números de versão repetidos entre PRs (ex.: 20261227140000 em 5 delas) a renumerar antes._
- **Recomendação:** (A), com a #5748 reduzida ao script e à allowlist, porque a #5801 já resolveu as colisões de versão e contém as correções que estão parando o portal do orçamento e as notificações.
- **Etapas bloqueadas:** E088, E089, E145
- **Se não houver resposta:** Executar E085 (mapa somente leitura) e não escrever migration nova para assunto que já tem PR aberta.

### D09 — ação do dono

- **Pergunta:** Há duas PRs abertas para a mesma correção ('arte de personalização legível apenas pelo dono'): a #5747 traz a função de upload + a regra de banco + testes, mas está em conflito com a main; a #5751 traz só a regra de banco e os testes. Qual delas segue? E você autoriza aplicar a migration 20261221140000 em produção?
- **Itens afetados:** KIT-044, B-KIT-02
- **Opções:**
  - **A:** Atualizar a #5747 com a main (função de upload + migration + testes numa PR só) e fechar a #5751. _1 PR para aprovar; a função é publicada antes da migration; risco baixo se a ordem for respeitada._
  - **B:** Fazer merge só da #5751 (migration + testes). _Mais rápido, mas a função de upload não muda: ⚠ risco de a arte enviada depois da migration ficar ilegível para o próprio vendedor (confirmar na execução)._
  - **C:** Fechar as duas e abrir uma PR nova a partir da main com o mesmo conteúdo. _Histórico limpo; +1 PR para revisar; mesmo risco de A._
- **Recomendação:** A (ou C se o conflito da #5747 for grande). Não seguir B sozinha.
- **Etapas bloqueadas:** E025, E030, E031
- **Se não houver resposta:** E025 entrega o parecer e E030 deixa uma única PR atualizada, verde e aberta para você. Nada é mergeado nem aplicado; KIT-044 e B-KIT-02 continuam abertos.

### D10 — ação do dono

- **Pergunta:** Quais contas de teste que estão na produção podem ser apagadas e quais ficam para os robôs de teste?
- **Itens afetados:** AUT-007
- **Opções:**
  - **A:** Apagar as contas de teste sem nenhum dado de negócio, desativar as que têm orçamento ou kit e manter só as contas oficiais dos testes automáticos. _Você confere uma lista (enviada em privado) e marca; exclusão sem volta, com cópia guardada antes._
  - **B:** Só desativar todas, sem apagar nada. _Reversível; elas continuam contando nos relatórios até serem filtradas._
- **Recomendação:** (A), porque as contas de teste distorcem os números de usuários e aumentam o número de portas de entrada.
- **Etapas bloqueadas:** E064, E065
- **Se não houver resposta:** Nada é apagado. E062 mede e a lista fica pronta; as etapas E064 e E065 esperam.

### D11 — decisão

- **Pergunta:** O lote de 12 a 14/12 registrou no banco quase todas as migrations que estavam só no repositório. Onde a conferência mostrar versão registrada que não mudou nada no banco — ou que mudou o que não devia —, regularizamos com migration nova ou declaramos como histórico?
- **Itens afetados:** BD-007, BD-040, BD-043, BD-044, BD-061, BD-065, BD-450
- **Opções:**
  - **A:** Declarar histórico: aceitar o ledger como está e registrar, versão a versão, 'registrada sem efeito' no MIGRATIONS_SYNC_LOG. _1 PR de documentação; risco: correção de segurança registrada e nunca aplicada fica invisível._
  - **B:** Regularizar só o que importa: migration nova para efeito de segurança/dado ausente e para desfazer efeito indevido (ex.: índice em uso derrubado pela 20261022100011); o resto vira histórico. _1 migration por achado, cada uma com sua aprovação; prazo depende do resultado de E084._
  - **C:** Reaplicar tudo o que estiver sem efeito. _Alto risco: as migrations antigas trazem concessões em massa e reescrevem funções já corrigidas._
- **Recomendação:** (B), porque o lote já mostrou os dois problemas: aplicou uma migration que o veredito de 02/12 mandava não aplicar e registrou versões sem prova de efeito.
- **Etapas bloqueadas:** E090, E091
- **Se não houver resposta:** Executar E084 (somente leitura) e E090 (PR aberta, sem aplicar); nada é reaplicado nem apagado.

### D12 — decisão

- **Pergunta:** Qual regra de desconto vale: a escrita no manual (até 15% livre, 15–30% gerente, acima de 30% só o dono, trava em 70%) ou os tetos por vendedor que o sistema aplica hoje? E a partir de quantos reais de desconto o orçamento precisa de aprovação?
- **Itens afetados:** AX-10, B-X-13, ORC-036, B-X-18
- **Opções:**
  - **A:** Fica como está: teto por vendedor já gravado; o manual é reescrito para descrever isso. _Custo P (só documento). Risco: 10 vendedores seguem com 5–10% de autonomia sem pedido de aprovação (medição de 02/12)._
  - **B:** Vale a regra escrita: grava 15/30 para todos os vendedores. _Custo P–M (carga de dados R3 + manual). Risco: sobe a autonomia de 0% para 15% em 72 vendedores (medição de 02/12)._
  - **C:** Caso a caso: o dono/gestor ajusta cada vendedor em /admin/limites-desconto, sem carga em lote; o manual passa a apontar para a tela. _Custo P. Sem mudança de comportamento até alguém mexer._
- **Recomendação:** (C) para o percentual, porque preserva os tetos que já existem e não muda nada sozinho; e, para o valor em reais, um valor único inicial para todos os vendedores gravado por migration de dados (E146/E147) — hoje o limite por valor está NULL para todos e por isso nunca dispara (86/86 em 13/12).
- **Etapas bloqueadas:** E146, E147
- **Se não houver resposta:** E063 corrige no manual só o que é fato (colunas reais e como o teto por vendedor funciona hoje) e marca a regra 15/30/70 como 'não decidida'. Nenhum valor é gravado; E146 e E147 ficam paradas.

### D13 — ação do dono

- **Pergunta:** O contador confirma as alíquotas de IPI dos códigos NCM que estão sem valor?
- **Itens afetados:** CAT-008
- **Opções:**
  - **A:** Contador entrega a planilha NCM → alíquota (TIPI vigente); o agente aplica por migration de dados com a fonte registrada _Horas do contador; 2 etapas do agente (E169, E170)_
  - **B:** Aceitar o IPI informado pelo fornecedor por variação (em vigor desde 16/12) como fonte e deixar a tabela de NCM como está _Sem custo; continua sem conferência do contador_
- **Recomendação:** (A), porque é risco fiscal direto; a E054 entrega antes a lista exata dos NCM sem valor que realmente têm produto ativo
- **Etapas bloqueadas:** E169, E170
- **Se não houver resposta:** Só medir (E054); nenhum valor fiscal é gravado

### D14 — ação do dono

- **Pergunta:** Você libera a leitura da configuração de login do Supabase (token novo de leitura) e do Cloudflare, ou manda os prints das telas? E o cadastro aberto deve ficar desligado?
- **Itens afetados:** AUT-025, AUT-051, AUT-090, AUT-091
- **Opções:**
  - **A:** Gerar um token novo de acesso ao Supabase, gravar como segredo do repositório e dizer se o cadastro aberto deve ficar desligado. _10 minutos. O mesmo token destrava os portões de CI da issue #5638._
  - **B:** Mandar, em privado, prints de Authentication → Providers, URL Configuration, Rate Limits e Sessions, e da regra do Cloudflare. _15 minutos; vale só para o dia do print._
- **Recomendação:** (A), porque resolve também a CI vermelha da issue #5638; cadastro aberto desligado, como já está no arquivo local do projeto.
- **Etapas bloqueadas:** E032
- **Se não houver resposta:** E032 roda só a parte pública (cadastro aberto, anônimo e provedores ligados) e as contagens do banco; o resto fica 'não verificado'.

### D15 — ação do dono

- **Pergunta:** Duas PRs abertas carregam os mesmos arquivos da prova da fila de reenvio de webhooks (#5807 e #5560; a #5691 foi fechada em 25/12). Qual entra e qual é fechada?
- **Itens afetados:** AX-01, B-X-03
- **Opções:**
  - **A:** Mergear #5807 (a mais recente) e fechar a #5560. _Revisão de 1 PR; ⚠ conferir na hora qual das duas está com CI verde e sem conflito._
  - **B:** Mergear outra das três e fechar as demais. _Idem._
- **Recomendação:** (A).
- **Etapas bloqueadas:** E033
- **Se não houver resposta:** O P0 #41 fica 'parcial': os 2 testes pendentes já não existem (saíram com as funções Bitrix, #5657), mas a prova da fila de reenvio segue fora da main; E033 fica parada.

### D16 — decisão

- **Pergunta:** Onde guardar a cópia semanal dos dados do banco? Do jeito que o workflow está escrito, ela iria para um arquivo do GitHub Actions, e o repositório é público.
- **Itens afetados:** INF-003
- **Opções:**
  - **A:** Bucket privado (Cloudflare R2 ou S3) com a credencial só nos secrets do GitHub. _Custo mensal baixo de armazenamento; você cria o bucket e a chave; é o que o item pede._
  - **B:** Arquivo do Actions criptografado com uma chave pública sua (você guarda a chave privada). _Sem custo; se a chave privada se perder, o backup não abre._
  - **C:** Não ter cópia fora do Supabase. _Sem custo; se o projeto Supabase for perdido, não há de onde restaurar._
- **Recomendação:** (A), porque tira a cópia do GitHub e do Supabase ao mesmo tempo; (B) só como paliativo enquanto o bucket não existe.
- **Etapas bloqueadas:** E167
- **Se não houver resposta:** E080 corrige o dump e a validação de restauração com o envio do arquivo DESLIGADO — nenhum dado sai do runner; E167 fica bloqueada.

### D17 — decisão

- **Pergunta:** A loja respondeu erro 503 por horas em 17/12, 22/12 e 24–25/12 e, nas mesmas janelas, a Vercel recusou os deploys ('Blocked'). O painel da Vercel mostra o motivo (limite do plano, cobrança, projeto pausado)? Você paga um limite maior ou prefere reduzir o consumo?
- **Itens afetados:** INF-002, INF-011, INF-015, B-INF-01
- **Opções:**
  - **A:** Subir o plano/limite da conta Vercel que estiver estourando. _Custo mensal novo; efeito imediato; risco baixo._
  - **B:** Manter o plano e cortar consumo: deploy de preview desligado para todas as branches (hoje 22 de 22 previews já são bloqueados) e menos builds de produção. _Sem custo; 1 PR; risco: a queda volta se a causa não for consumo._
  - **C:** Não mexer. _Sem custo; risco alto: a loja pode sair do ar de novo sem aviso._
- **Recomendação:** Primeiro confirmar a causa no painel (5 minutos, com os horários da etapa E043); se for limite ou pausa por consumo, (A) junto com (B).
- **Etapas bloqueadas:** E142
- **Se não houver resposta:** E043 mede e registra as janelas; E168 liga o aviso de queda; nenhuma mudança de plano ou de projeto é feita.

### D18 — ação do dono

- **Pergunta:** O backup com volta a um ponto no tempo (PITR) está ligado no painel do Supabase? Qual a retenção, a data do último backup e, se existir o de outubro, você quer restaurar o que foi apagado no incidente?
- **Itens afetados:** AUT-022, BD-010, INF-001, INF-003
- **Opções:**
  - **A:** Você abre Supabase → Database → Backups, informa os 4 dados e autoriza um ensaio de restauração num banco descartável. _10 minutos seus; sem custo._
  - **B:** Além de (A), contratar o PITR se ele estiver desligado e fazer um ensaio num projeto temporário. _Custo mensal do serviço (⚠ confirmar no painel) e algumas horas de projeto extra; reduz a perda máxima de 24 h para minutos._
  - **C:** Não conferir agora. _Sem custo; ninguém sabe dizer se existe volta depois de um erro no banco._
- **Recomendação:** (A) já, e (B) se o painel mostrar PITR desligado: várias mudanças destrutivas têm o PITR como única volta honesta. Para o incidente de outubro, declarar "não restaurar" se o backup daquela data já tiver expirado.
- **Etapas bloqueadas:** E157
- **Se não houver resposta:** O estado fica como "desconhecido" nos documentos e toda migration destrutiva é tratada como irreversível.

### D19 — decisão

- **Pergunta:** O repositório continua público ou vira privado? E a entrada de código na main passa a exigir a aprovação de uma segunda conta?
- **Itens afetados:** AUT-008, AUT-016, AUT-017, AUT-046, CI-003, CI-015, AX-18, INF-003, DOC-001, B-DOC-01, DOC-055
- **Opções:**
  - **A:** Tornar privado depois das rotações (D05) e do levantamento de dependências (E111); manter 0 aprovações nas PRs comuns e exigir 1 aprovação só nos arquivos de governança, com uma conta de máquina para os agentes. _Minutos de GitHub Actions e a análise de código podem passar a ser pagos (⚠ confirmar no painel). Conferir antes o token que o porteiro da Vercel usa, para não repetir o congelamento de 04 a 11/12._
  - **B:** Manter público, registrar o aceite de risco com data de revisão e apagar só as regras duplicadas da main. _Sem custo; 5 minutos no painel. Código e histórico seguem visíveis e ninguém além do Gate Final confere o código._
  - **C:** Exigir 1 aprovação em toda PR já. _Todos usam a mesma conta e o GitHub não aceita autoaprovação: nenhum merge passa até existir um segundo aprovador._
- **Recomendação:** (A), nesta ordem: rotações, levantamento, privado. Ficar privado não desfaz cópia já feita, então não substitui a troca das chaves.
- **Etapas bloqueadas:** E111
- **Se não houver resposta:** O repositório segue público e as regras da main ficam como estão; o levantamento e a leitura das regras são entregues do mesmo jeito.

### D20 — decisão

- **Pergunta:** O papel 'coordenador' vai existir de verdade, com poderes próprios entre vendedor e supervisor?
- **Itens afetados:** AUT-037, AUT-038, B-AUT-08
- **Opções:**
  - **A:** Não: ninguém usa o papel hoje. Registrar que 'coordenação ou acima' significa supervisor ou acima e parar de anunciar a hierarquia de 4 níveis. _1 PR de documentação._
  - **B:** Sim: você diz o que o coordenador vê e aprova; depois vira mudança nas regras de acesso do banco. _Esforço grande: a função é usada em cerca de 37 regras de acesso (retrato de 25/12), todas a revisar._
- **Recomendação:** (A), porque em 13/12 havia 0 contas coordenador e 0 gerente entre 86, e criar o nível agora mexe em dezenas de regras sem ninguém para usar.
- **Etapas bloqueadas:** E182
- **Se não houver resposta:** Executar (A), que não muda o comportamento de ninguém.

### D21 — decisão

- **Pergunta:** O login com Google vai ser ligado ou o botão sai da tela?
- **Itens afetados:** AUT-039, AUT-051
- **Opções:**
  - **A:** Esconder o botão enquanto o provedor estiver desligado (a tela passa a olhar a configuração). _1 PR pequena; se você ligar o Google depois, o botão volta sozinho._
  - **B:** Ligar o Google agora: criar o cliente no Google Cloud e ativar no painel do Supabase (docs/AUTH-GOOGLE-SETUP.md). _Cerca de 40 minutos seus; só funciona bem se todos tiverem e-mail Google da empresa._
- **Recomendação:** (A), porque tira o erro da primeira tela já e não impede o (B).
- **Etapas bloqueadas:** E049
- **Se não houver resposta:** Executar (A).

### D22 — decisão

- **Pergunta:** O plano de outubro previa 3 pastas privadas novas por vendedor (mockups, orçamentos, Magic Up). Depois disso os arquivos existentes foram fechados por dono. Ainda queremos as 3 pastas novas ou o desenho atual basta?
- **Itens afetados:** BD-029, BD-059
- **Opções:**
  - **A:** Declarar o plano dos 3 buckets superado pelo desenho atual. _1 PR de documentação; o Magic Up continua guardando imagem dentro da tabela._
  - **B:** Construir os 3 buckets e migrar os arquivos. _Esforço grande (banco + telas + movimentação de arquivos de orçamentos já emitidos)._
- **Recomendação:** (A), condicionado ao resultado de E140 e à conferência com o anexo privado.
- **Etapas bloqueadas:** E140
- **Se não houver resposta:** Executar E140 (somente leitura) e não criar bucket.

### D23 — decisão

- **Pergunta:** Vale a decisão de 07/05/2026 de não ter link público para coleção, favoritos e comparação, ou você quer liberar o compartilhamento público de coleções (há uma PR aberta que faz isso)?
- **Itens afetados:** CAT-015
- **Opções:**
  - **A:** Manter a decisão de 07/05: fechar a PR #5815 e retirar o que sobrou do recurso _1 PR de limpeza no front; a parte de banco segue o anexo privado; sem nova superfície de leitura sem login_
  - **B:** Rever a decisão e liberar link público de coleção, com revisão de segurança da PR #5815 antes de entrar _Abre leitura sem login por token; exige revisão de segurança e teste; comparação e favoritos continuam fora_
- **Recomendação:** (A), porque é a decisão registrada e não abre leitura sem login; (B) só com a sua palavra explícita
- **Etapas bloqueadas:** E186
- **Se não houver resposta:** Não mergear a #5815; nenhuma remoção de dado

### D24 — decisão

- **Pergunta:** O cadastro de gravação peça por peça de cada produto (componente, local e técnica) está vazio. Vamos preencher produto a produto ou assumir que a regra vem do grupo de produto e das áreas de gravação já cadastradas?
- **Itens afetados:** CAT-016, CAT-017, CAT-018
- **Opções:**
  - **A:** Cadastrar componentes, locais e técnicas por produto na aba de gravação de /admin/cadastros _Trabalho manual grande (milhares de produtos); sem código_
  - **B:** Não cadastrar por produto: a fonte passa a ser a regra por grupo (semeada em 14/12 com 13 grupos e 44 locais) e as áreas de gravação já existentes; a tela por produto fica só para exceção e o leitor sem uso do orçamento é retirado _1 PR pequeno de limpeza + nota no manual; nenhuma tabela é apagada_
- **Recomendação:** (B), porque o orçamento já lê as áreas de gravação e a regra por grupo foi carregada em 14/12; preencher produto a produto repetiria esse dado
- **Etapas bloqueadas:** E185
- **Se não houver resposta:** Não remover nem cadastrar nada; as 3 tabelas continuam vazias

### D25 — decisão

- **Pergunta:** A análise de segurança de código (CodeQL) passa a barrar o merge de verdade, ou a documentação deixa de dizer que ela é obrigatória?
- **Itens afetados:** CI-007, AUT-062
- **Opções:**
  - **A:** Tornar obrigatório: o dono acrescenta 'Analyze (javascript-typescript)' aos checks exigidos do ruleset; antes disso o workflow precisa reportar em toda PR (hoje tem filtro de caminhos e travaria PR que não toca código). _1 PR de workflow (R3) + 1 ajuste no painel. Mais um job obrigatório por PR numa fila saturada; em troca, vulnerabilidade apontada barra o merge._
  - **B:** Declarar como informativo: tirar o CodeQL da lista de obrigatórios em .github/required-checks.json e corrigir a documentação. _1 PR pequena de governança. A análise continua rodando e aparecendo na PR, sem barrar._
- **Recomendação:** (A), porque o repositório é público e vários agentes mergeiam sem revisão humana; o custo é um job que já roda hoje. Se a fila de runners não comportar, (B) é o caminho honesto.
- **Etapas bloqueadas:** E187
- **Se não houver resposta:** Nada muda no ruleset; E098 registra a divergência e E187 fica aberta aguardando.

### D26 — decisão

- **Pergunta:** As verificações automáticas de segurança do banco (permissão de escrita para visitante, permissões de RPC, funções com privilégio elevado, cabeçalhos HTTP, sentinela de proteção de branch) foram desligadas em 14/11 e nunca religadas. Religar ou aposentar?
- **Itens afetados:** CI-019, B-CI-02
- **Opções:**
  - **A:** Religar, fundindo os scripts num workflow ativo que só dispara quando a PR toca `supabase/**`. _1 PR de workflow (R3) e um job a mais só em PR de banco. Os scripts podem acusar dívida antiga na primeira execução — por isso a primeira etapa mede antes de bloquear._
  - **B:** Aposentar: remover os 5 workflows desligados e os scripts, e tirar da documentação a promessa desses gates. _1 PR de limpeza. PR que afrouxe permissão no banco continua passando verde._
- **Recomendação:** (A), porque era o que o plano de 14/11 previa e hoje nenhum check ativo olha concessão de escrita a visitante nem permissão de RPC.
- **Etapas bloqueadas:** E123
- **Se não houver resposta:** Nada é religado nem removido (regra: não ressuscitar item abandonado por suposição). E123 fica bloqueada.

### D27 — ação do dono

- **Pergunta:** Criar o token somente leitura de administração que a guarda da política do GitHub Actions precisa (segredo BRANCH_PROTECTION_READ_TOKEN)?
- **Itens afetados:** AX-15, B-CI-05
- **Opções:**
  - **A:** Criar um token de acesso refinado, só deste repositório, só com leitura de administração, e gravá-lo como segredo do repositório. _10 minutos do dono; token com validade a renovar. Sem ele a guarda passa verde sem ter lido nada — foi assim que a política mudou em 01/12 sem alerta._
  - **B:** Não criar; aceitar que a guarda confere só a parte estática. _Zero trabalho; mudança de política no painel continua sem alerta (o monitor de vitalidade, E078, só acusa depois que a CI para)._
- **Recomendação:** (A), porque é o único jeito de detectar a mudança de política antes de a CI parar.
- **Etapas bloqueadas:** E114
- **Se não houver resposta:** A guarda segue em modo estático; E114 fica aguardando.

### D28 — decisão

- **Pergunta:** De onde vem o histórico de compras do cliente (Cliente 360), agora que o pedido nasce no Promo Champions?
- **Itens afetados:** CRM-014
- **Opções:**
  - **A:** Ler os pedidos do Promo Champions (integração). _Esforço G; depende de acesso ao projeto Champions e de contrato de leitura._
  - **B:** Usar os orçamentos do Gifts que voltaram como aprovados/pedido pelo retorno do CRM. _Esforço M, R1; número aproximado, sem valor final do pedido._
  - **C:** Trocar o bloco por um aviso honesto ('pedidos ficam no Promo Champions') até existir fonte. _Esforço P, R1._
- **Recomendação:** (C) agora, porque hoje a tela mostra zero como se o cliente nunca tivesse comprado; (A) quando o Champions expuser os pedidos.
- **Etapas bloqueadas:** E066
- **Se não houver resposta:** E066 não é executada; o bloco segue lendo a tabela local de pedidos (5 linhas).

### D29 — decisão

- **Pergunta:** Qual transportadora/serviço vai dar o preço do frete por CEP? O lado da Loggi já está escrito e só espera a credencial.
- **Itens afetados:** EDG-006, EST-007
- **Opções:**
  - **A:** Loggi: fornecer LOGGI_FREIGHT_QUOTE_URL e LOGGI_SERVICE_KEY e publicar a função freight-quote _Contrato/credencial com a Loggi; código pronto e testado só por contrato (nunca rodou com a transportadora real)_
  - **B:** Outro provedor (Melhor Envio, Frenet, Correios, tabela negociada) _Nova integração (edge + contrato); prazo maior_
  - **C:** Manter o frete digitado à mão e encerrar o item _Sem custo; vendedor continua sem preço de frete no orçamento_
- **Recomendação:** (A), porque é o único caminho já construído de ponta a ponta
- **Etapas bloqueadas:** E144
- **Se não houver resposta:** A tela continua pedindo o frete manual; E144 fica bloqueada

### D30 — ação do dono

- **Pergunta:** Os fluxos do n8n dos fornecedores não estão no repositório e não conseguimos auditar o n8n. Você exporta os fluxos ou libera um acesso só de leitura?
- **Itens afetados:** EST-004, OUT-003
- **Opções:**
  - **A:** Liberar acesso de leitura ao n8n (chave de API de leitura) para o agente listar, exportar e conferir os fluxos _Minutos do dono; sem custo; a exportação só vai para o repositório depois de limpa de segredos e, de preferência, com o repositório privado (D19)_
  - **B:** O dono exporta os JSON dos fluxos de SPOT, XBZ e Só Marcas e entrega _Trabalho manual do dono; a conferência de segurança do OUT-003 continua sem ser feita_
- **Recomendação:** (A), porque resolve os dois itens numa sessão e não depende de trabalho manual seu
- **Etapas bloqueadas:** E115
- **Se não houver resposta:** Nada a executar; EST-003 segue pelo caminho de coletor dentro do banco

### D31 — decisão

- **Pergunta:** Por onde você quer ser avisado quando a loja cai, um deploy falha, uma rotina agendada falha ou o backup falha? Hoje o aviso é só uma issue no GitHub.
- **Itens afetados:** NOT-001, NOT-002, INF-009
- **Opções:**
  - **A:** E-mail, usando a chave do Resend que a revalidação de 02/12 lista entre os segredos do repositório (hoje a lista não é legível daqui). _Sem custo novo; exige escrever o passo de envio (1 PR de workflow, aprovação sua)._
  - **B:** Slack: você cria o webhook e cadastra o segredo SENTINEL_SLACK_WEBHOOK. _Sem custo; o código de envio já existe em 2 workflows desligados._
  - **C:** WhatsApp. _Exige integração nova; mais trabalho e mais um ponto de falha._
  - **D:** PagerDuty (serviço de plantão citado na auditoria). _Assinatura mensal nova; mais do que o porte atual pede._
- **Recomendação:** (A), porque não pede ferramenta nova; se você já usa Slack no dia a dia, (B) dá menos trabalho, pois o envio já está escrito. Nos dois casos, religar no painel o workflow deployment-failure-alert.yml (desligado desde 14/11).
- **Etapas bloqueadas:** E168
- **Se não houver resposta:** Os avisos continuam só como issue do GitHub; E168 fica bloqueada.

### D32 — ação do dono

- **Pergunta:** Você fornece o endereço (DSN) do GlitchTip/Sentry para os erros das edge functions? Pode ser um projeto novo no mesmo GlitchTip que o site já usa.
- **Itens afetados:** CRM-013, INF-010
- **Opções:**
  - **A:** Criar um projeto novo no GlitchTip existente e cadastrar o DSN como segredo de edge function. _Sem custo; 5 minutos seus._
  - **B:** Reusar o DSN do site. _Sem custo; mistura erro de tela com erro de servidor._
  - **C:** Não capturar; ficar só com o log do Supabase. _Sem custo; erro de orçamento, kit ou CRM continua sem alerta._
- **Recomendação:** (A).
- **Etapas bloqueadas:** E158
- **Se não houver resposta:** E158 entrega o código com 'não faz nada' quando o segredo falta; a prova em produção espera o DSN.

### D33 — decisão

- **Pergunta:** Quando nenhuma caixa serve, o botão 'Falar com o comercial' do montador de kit abre o WhatsApp sem destinatário. Para onde ele deve levar?
- **Itens afetados:** KIT-030, CRM-009
- **Opções:**
  - **A:** Zapp Web V2, com a mensagem do kit pronta, como no resto do sistema. _1 PR pequena._
  - **B:** WhatsApp com o número fixo do comercial (configurável). _1 PR pequena; você informa o número._
  - **C:** Manter como está: o vendedor escolhe o contato. _Zero; o item fecha como decisão de não mudar._
- **Recomendação:** (A), porque o resto do sistema já abre conversa no Zapp Web V2. Tarefa no Bitrix não entra: ele está de saída.
- **Etapas bloqueadas:** E113
- **Se não houver resposta:** Fica como está e a etapa espera.

### D34 — decisão

- **Pergunta:** O resumo do kit deve mostrar cotação de frete real por CEP? Com qual transportadora/contrato, quem paga a consulta e por quanto tempo a cotação vale?
- **Itens afetados:** KIT-036
- **Opções:**
  - **A:** Reaproveitar no resumo do kit a cotação que já existe no simulador de frete, rotulada como estimativa com validade. _1 PR de tela (E155); depende de a edge `freight-quote` estar publicada e do etapa de frete; consultas podem ter custo por chamada._
  - **B:** Manter só o plano de volumes e escrever na tela que o frete é cotado à parte. _1 PR de texto; o item fecha como decisão de não integrar._
  - **C:** Adiar. _Zero; item segue aberto._
- **Recomendação:** A, depois que o etapa de frete confirmar a edge `freight-quote` publicada e estável; até lá, B.
- **Etapas bloqueadas:** E155
- **Se não houver resposta:** O kit continua mostrando só o plano de volumes; E155 parada.

### D35 — ação do dono

- **Pergunta:** A vitrine 'kits em destaque' e a aba 'Sugeridos' estão vazias (0 templates cadastrados). Quais kits devem aparecer (o plano fala em seis) e com quais imagens autorizadas? Quem cadastra em /admin/kit-templates?
- **Itens afetados:** KIT-057
- **Opções:**
  - **A:** Você (ou o comercial) cadastra os kits na tela /admin/kit-templates. _Cerca de 1 hora de cadastro; sem código._
  - **B:** Você envia a lista (nome, itens, caixa, imagem) e o executor cadastra pela mesma tela. _Precisa da lista e das imagens autorizadas; vira etapa de dados._
  - **C:** Não cadastrar agora e garantir que vitrine e aba somem quando vazias. _1 PR de tela, se a tela ainda não fizer isso (⚠ confirmar na execução)._
- **Recomendação:** A.
- **Etapas bloqueadas:** E183
- **Se não houver resposta:** A tabela continua vazia; E183 só roda depois do cadastro.

### D36 — decisão

- **Pergunta:** A revista não gera PDF no servidor: os botões 'PDF' e 'Baixar PDF' abrem a impressão do navegador, e a pessoa escolhe 'Salvar como PDF'. Isso basta ou você quer um PDF gerado pelo sistema, sempre igual?
- **Itens afetados:** MAG-003
- **Opções:**
  - **A:** PDF gerado no servidor (função nova, armazenamento e tela). _Esforço G e custo de processamento; vira projeto, fora das 26 etapas._
  - **B:** Manter a impressão do navegador e ajustar o texto dos botões para dizer o que eles fazem. _1 PR pequena (E051)._
  - **C:** Adiar. _Zero; item segue aberto._
- **Recomendação:** B.
- **Etapas bloqueadas:** E051
- **Se não houver resposta:** E051 roda na opção B (só muda o texto dos botões; reversível) e MAG-003 fica 'aguardando decisão sobre PDF no servidor'.

### D37 — decisão

- **Pergunta:** Depois da decisão de 13/12 (aprovação, recusa e pedido só no Promo Champions), o cliente ainda deve abrir o orçamento do Gifts por link, só para ver?
- **Itens afetados:** ORC-050, B-ORC-04, ORC-008
- **Opções:**
  - **A:** Manter um portal só de leitura: voltar a emitir o link de visualização e devolver a leitura sem login. _Custo M (front + migration R3). As PRs #5761 e #5801 já devolvem acesso sem login às funções públicas do orçamento — incluindo a de assinatura, o que precisa ser conferido contra a trava de 13/12 antes do merge._
  - **B:** Tirar o que sobrou: selo 'Visualizado', etapa 'Visualizado' do funil, rotas /aprovar e /aprovacao e o diálogo de link. _Custo P–M (front, R1). O acompanhamento do cliente fica só no Promo Champions._
- **Recomendação:** (B), porque a emissão do link foi desligada de propósito em 13/12 e o acompanhamento foi atribuído ao Promo Champions; religar seria ressuscitar função removida.
- **Etapas bloqueadas:** E184
- **Se não houver resposta:** Só documentação (E174): tirar do README a promessa de aprovação por link. Telas, rotas e permissões não são tocadas; E184 fica parada.

### D38 — decisão

- **Pergunta:** O teto de 50% de acréscimo na negociação é regra fixa ou deve ser ajustável (por empresa ou por vendedor)?
- **Itens afetados:** ORC-033
- **Opções:**
  - **A:** Fixo em 50%, com um único lugar no código. _Esforço P, R1, sem mudança de comportamento._
  - **B:** Configurável (tabela + tela de admin). _Esforço M, R3 (migration + mudança na função de recálculo do banco)._
- **Recomendação:** (A), porque o 50 está repetido em 3 arquivos do front e na função do banco e ninguém pediu teto diferente.
- **Etapas bloqueadas:** E141
- **Se não houver resposta:** Executar E141 (constante única no front, valor 50 mantido).

### D39 — decisão

- **Pergunta:** A bateria completa de testes de tela (desligada desde 14/11) volta a rodar? E os testes de carrinho, estoque e orçamento que foram religados e só falham: consertar ou desligar?
- **Itens afetados:** TST-028, TST-022, CI-011, B-TST-09, B-TST-06, B-TST-08
- **Opções:**
  - **A:** Não religar o e2e.yml. Consertar o noturno (E096/E097), ampliar a lista dele aos poucos até a bateria inteira (E166) e registrar na documentação que PR só tem smoke + fluxos críticos. Religar o `update-snapshots.yml`, que é o caminho oficial para gerar imagens de referência. _Nenhum job a mais por PR (a fila de runners da conta já está saturada). Regressão de tela aparece no dia seguinte, não barra o merge._
  - **B:** Religar o e2e.yml em agendamento noturno (8 shards), depois de o noturno atual ficar verde. _8 jobs de até 30 min por noite contra o banco de produção; já saturou Auth/PostgREST antes (comentário no próprio workflow)._
  - **C:** Aposentar o e2e.yml e desligar de novo e2e-stock e e2e-quotes até existir staging. _Tira o vermelho diário, mas estoque e orçamento ficam sem teste de tela automático._
- **Recomendação:** (A), porque entrega sinal verde confiável sem custo novo de fila e segue o plano de 14/11 (fundir no noturno). Para o orçamento (e2e-quotes, só manual): manter manual até D01, porque o gatilho automático grava na produção com credencial real.
- **Etapas bloqueadas:** E166
- **Se não houver resposta:** Executar só o que não depende da resposta: E096 e E097 (noturno verde) e E177 (carrinho). e2e.yml segue desligado e E166 fica bloqueada.

### D40 — ação do dono

- **Pergunta:** Quais contas de teste o robô usa? Hoje o usuário padrão entra, mas o login de administrador de teste é recusado (senha/segredo inválido) e a conta dedicada do Kit Maker e o segundo usuário nunca foram criados.
- **Itens afetados:** CI-016, TST-003, TST-017
- **Opções:**
  - **A:** Reaproveitar o que existe: corrigir o segredo do administrador de teste (E2E_ADMIN_*), adotar o vendedor de teste (E2E_SELLER_*) como segundo usuário e registrar isso em docs/ci/SEGREDOS.md. Nenhuma conta nova. _Minutos no painel de segredos do GitHub. Não aumenta o número de contas de teste na produção._
  - **B:** Criar a conta dedicada do Kit Maker e um segundo usuário próprios, com segredos novos. _Duas contas de teste a mais na produção (contra TST-009) até existir staging; isola melhor os testes do kit._
- **Recomendação:** (A), porque o helper de login já aceita papel por credencial (e2e/helpers/auth.ts:232-276) e a opção não cria conta nova na produção. O dono já definiu um padrão único de usuário E2E para os sistemas dele (informação da memória do dono; o endereço não é reproduzido aqui por ser repositório público).
- **Etapas bloqueadas:** E143
- **Se não houver resposta:** A capacidade E022 é entregue só com o usuário padrão (E022). Os specs que pedem papel de administrador (e2e-stock) seguem vermelhos e E143 fica bloqueada.

### D41 — ação do dono

- **Pergunta:** No painel do GitHub: ligar a checagem de validade dos segredos achados e os padrões extras, e impedir que quem pede uma publicação aprove a própria?
- **Itens afetados:** AUT-018, AUT-035, AUT-076
- **Opções:**
  - **A:** Ligar as duas checagens de segredo agora e deixar a autoaprovação para quando houver um segundo aprovador. _5 minutos. As opções podem depender do plano da conta (⚠ confirmar no painel)._
  - **B:** Ligar as três coisas agora. _Com um aprovador só, toda publicação de banco e de função para até existir uma segunda pessoa._
- **Recomendação:** (A), porque bloquear a autoaprovação com um único aprovador trava a esteira inteira.
- **Etapas bloqueadas:** nenhuma etapa de execução; o registro é feito na E198
- **Se não houver resposta:** Nada muda no painel; os itens seguem 'não verificados'.

### D42 — decisão

- **Pergunta:** O estoque da SPOT voltou a chegar por uma coleta feita pelo próprio banco, sem o n8n. Podemos dar o fluxo n8n de estoque SPOT como aposentado, ou você quer religá-lo?
- **Itens afetados:** EST-001, AX-09
- **Opções:**
  - **A:** Aposentar o fluxo n8n de estoque SPOT e manter a coleta direta (crons 598/599/265) com o alerta de estoque parado _Sem custo; 1 confirmação sua depois da medição da E008; risco baixo (já é o que roda hoje)_
  - **B:** Religar o n8n como fonte e desligar a coleta direta _Exige acesso ao n8n (D30); volta a depender de sistema fora do repositório; risco de novo apagão silencioso_
- **Recomendação:** (A), porque a coleta direta já roda com sucesso nas últimas execuções de 25/12 e fica versionada no repositório; só confirmar depois que a E008 provar o frescor do dado
- **Etapas bloqueadas:** nenhuma etapa de execução; o registro é feito na E198
- **Se não houver resposta:** Manter a coleta direta e o alerta; não mexer no n8n; E008 e E083 seguem sem a resposta

### D43 — decisão

- **Pergunta:** O sistema precisa apagar fisicamente uma conta de usuário, ou basta anonimizar (como faz hoje)?
- **Itens afetados:** AUT-032
- **Opções:**
  - **A:** Basta anonimizar: os 2 vínculos que restam ficam como estão, para preservar o histórico do orçamento. _Sem trabalho._
  - **B:** Permitir exclusão física: o histórico do orçamento fica sem autor. _1 migration (R3) e revisão da decisão de 20/11 sobre comentários._
- **Recomendação:** (A), porque a anonimização já atende o pedido do titular e o histórico do orçamento precisa de autor.
- **Etapas bloqueadas:** nenhuma etapa de execução; o registro é feito na E198
- **Se não houver resposta:** Fica como está; o item é fechado como aceito quando você confirmar.

### D44 — decisão

- **Pergunta:** As travas de login (bloqueio por tentativas, cidade e IP) devem passar para dentro do próprio serviço de login do Supabase?
- **Itens afetados:** AUT-041
- **Opções:**
  - **A:** Adiar: publicar primeiro a PR #5730 (identificação de origem) e medir as tentativas bloqueadas; reavaliar depois do MFA no servidor. _Sem custo; a trava continua nas funções chamadas pela tela._
  - **B:** Mover agora para um Auth Hook. _Esforço médio; o hook de verificação de senha pode exigir plano superior do Supabase (⚠ confirmar no painel) e um erro nele tranca todos os logins._
- **Recomendação:** (A), porque um erro no hook para o login de todo mundo e o MFA no servidor cobre a maior parte do risco antes.
- **Etapas bloqueadas:** nenhuma etapa de execução; o registro é feito na E198
- **Se não houver resposta:** Fica como (A); sem etapa de agente enquanto a decisão não vier.

### D45 — decisão

- **Pergunta:** Duas peças do painel administrativo estão prontas e não aparecem em lugar nenhum: o cartão de prazo da técnica de gravação e a janela de detalhes de erro de conexão. Ligamos ou removemos?
- **Itens afetados:** AUT-069
- **Opções:**
  - **A:** Remover as duas (664 linhas sem uso). _1 PR pequena; dá para recuperar pelo histórico._
  - **B:** Ligar: o cartão na tela de técnicas e a janela na tela de Conexões. _2 PRs de tela e uma definição sua de quem usa._
- **Recomendação:** (A), porque a fila e os limites de desconto, que eram o centro do item, já estão no ar e ninguém pediu essas duas peças desde então.
- **Etapas bloqueadas:** nenhuma etapa de execução; o registro é feito na E198
- **Se não houver resposta:** Os dois arquivos ficam onde estão, sem efeito para o usuário.

### D46 — ação do dono

- **Pergunta:** Abrimos um chamado na Supabase para fechar a permissão do esquema interno de rede, que só eles conseguem mudar, ou aceitamos o risco registrado?
- **Itens afetados:** AUT-047
- **Opções:**
  - **A:** Aceitar: medido como não alcançável em 13/12 e travado por teste automático no repositório. _Sem custo; não expor esquema novo na API sem reler o aviso._
  - **B:** Abrir chamado na Supabase. _10 minutos seus; prazo deles._
- **Recomendação:** (B), porque custa pouco e elimina a dependência de ninguém errar a configuração; enquanto isso vale (A).
- **Etapas bloqueadas:** nenhuma etapa de execução; o registro é feito na E198
- **Se não houver resposta:** Fica como (A).

### D47 — decisão

- **Pergunta:** Duplicar kit hoje copia os valores do próprio kit do vendedor direto na tabela. Queremos uma função oficial no banco para essa cópia?
- **Itens afetados:** BD-060
- **Opções:**
  - **A:** Deixar como está. _Nenhum; a cópia herda valores da linha do dono, filtrada por RLS._
  - **B:** Criar a função de duplicação e trocar a tela. _3 etapas (migration, aplicação, tela); ganho é atomicidade._
- **Recomendação:** (A) agora; (B) quando houver outra mudança de banco no Kit Maker para ir junto.
- **Etapas bloqueadas:** nenhuma etapa de execução; o registro é feito na E198
- **Se não houver resposta:** Fica como está.

### D48 — decisão

- **Pergunta:** O alcance de leitura da lista de tipos de material descrito no anexo privado é o desejado?
- **Itens afetados:** BD-017
- **Opções:**
  - **A:** Manter como está e registrar a decisão. _Nenhum; fecha o item._
  - **B:** Restringir como nas outras tabelas de atributos. _1 migration + aplicação; pode afetar telas que leem a lista sem login — conferir antes._
- **Recomendação:** (A) se a lista não for considerada dado comercial; a escolha é do dono com o anexo privado em mãos.
- **Etapas bloqueadas:** nenhuma etapa de execução; o registro é feito na E198
- **Se não houver resposta:** Nada muda no banco; o item fica aberto como decisão.

### D49 — decisão

- **Pergunta:** A trava de quantidade mínima no banco vale ao criar o item do orçamento. Deve valer também quando a quantidade de um item existente é alterada?
- **Itens afetados:** BD-038
- **Opções:**
  - **A:** Manter só na criação; a tela já valida a edição. _Nenhum._
  - **B:** Estender a trava à alteração de quantidade. _1 migration + aplicação + ajuste do teste de contrato; antes, contar itens antigos abaixo do mínimo._
- **Recomendação:** (B) depois de contar os itens antigos abaixo do mínimo, porque a edição por chamada direta escapa da tela.
- **Etapas bloqueadas:** nenhuma etapa de execução; o registro é feito na E198
- **Se não houver resposta:** Fica como está (A).

### D50 — ação do dono

- **Pergunta:** O destino do Bitrix já está decidido e escrito (sai do ecossistema). Falta o dono aprovar a entrada das PRs que tiram o que sobrou e autorizar tirar do ar as 3 funções Bitrix que continuavam publicadas em produção.
- **Itens afetados:** CRM-016, CRM-017, CRM-003, CRM-004, B-X-20
- **Opções:**
  - **A:** Aprovar e mergear, na ordem do plano, #5787 (E3/E4: aba, segredos e CSP), #5799 (E8) e #5801 (E6: tabelas Bitrix congeladas), mais #5767 (documento do plano); depois autorizar a despublicação de bitrix-sync, sync-quote-bitrix e quote-sync. _Custo: revisão de 4 PRs. Risco: #5801 traz 9 migrations (R3) e usa a mesma versão 20261227150000 que a #5800 — uma das duas precisa ser renumerada antes do merge._
  - **B:** Só despublicar as 3 funções agora e deixar as PRs para depois. _Custo P. Risco: a tela e os segredos Bitrix seguem no ar anunciando integração que não existe._
- **Recomendação:** (A), porque a decisão de negócio já foi tomada e o que resta é só execução parada em PR aberta.
- **Etapas bloqueadas:** nenhuma etapa de execução; o registro é feito na E198
- **Se não houver resposta:** E174 (documentação) e E176 (verificação somente leitura do que ainda está publicado) seguem; nada é removido de produção.

### D51 — decisão

- **Pergunta:** Quando o cliente ainda não tem histórico, o Cliente 360 mostra números de exemplo marcados como simulados ou mostra 'ainda sem dados deste cliente'?
- **Itens afetados:** BI-001
- **Opções:**
  - **A:** Manter os números de exemplo, sempre com o selo 'dados simulados' (inclusive no topo da tela, que hoje não avisa) _1 PR pequeno (E053)_
  - **B:** Trocar os exemplos por tela vazia 'sem dados' nos 3 blocos _1 PR médio a mais; a tela fica vazia para quase todo cliente hoje_
- **Recomendação:** (A) já, porque cumpre a regra de não apresentar dado simulado como real com o menor diff; (B) pode vir depois
- **Etapas bloqueadas:** nenhuma etapa de execução; o registro é feito na E198
- **Se não houver resposta:** Executar a E053 (selo no topo)

### D52 — ação do dono

- **Pergunta:** Você informa o NCM dos produtos ativos que estão sem NCM e autoriza renovar a 'fotografia certificada' da estrutura do banco, para o alerta de alteração indevida voltar a valer?
- **Itens afetados:** CAT-009
- **Opções:**
  - **A:** Informar os NCM (ou aprovar herança por categoria) e autorizar a recertificação da baseline depois de conferidas as tabelas novas _Trabalho de dados do dono; a recertificação é migration com aprovação (etapa a criar depois da E054)_
  - **B:** Só informar os NCM e deixar o alerta de divergência de schema como está _Alerta de schema continua sempre aceso e sem valor_
- **Recomendação:** (A), porque produto sem NCM não calcula imposto e um alerta sempre ligado deixa de alertar
- **Etapas bloqueadas:** nenhuma etapa de execução; o registro é feito na E198
- **Se não houver resposta:** Só medir (E054)

### D53 — decisão

- **Pergunta:** Vale unificar agora a rotina que padroniza cor, tamanho e preço dos 4 fornecedores, com risco de mexer em produto que já está no ar?
- **Itens afetados:** CAT-005
- **Opções:**
  - **A:** Unificar: só depois de a comparação automática (E099) dar diferença zero _Esforço grande; risco de regressão em preço/cor se a paridade não for zero_
  - **B:** Manter como está e registrar que a rotina por fornecedor é o desenho aceito _Sem custo; cada fornecedor novo exige mexer na rotina_
- **Recomendação:** (B) até a E099 mostrar a diferença real; hoje nada quebra para o usuário e a opção de 'remover as migrations órfãs' deixou de existir (as duas foram aplicadas em 12/12)
- **Etapas bloqueadas:** nenhuma etapa de execução; o registro é feito na E198
- **Se não houver resposta:** Rodar só a E099 (somente leitura) e guardar o número

### D54 — decisão

- **Pergunta:** Com a fila de robôs do GitHub saturada (medido nas PRs #5724 e #5777), vale gastar mais jobs por PR para rodar a suíte inteira de testes e para dividir o Gate 1 em 3 ou 4 jobs?
- **Itens afetados:** CI-005, CI-009
- **Opções:**
  - **A:** Sim: Gate 2 passa a rodar a suíte inteira em shards a cada PR e o Gate 1 é quebrado em jobs paralelos. _+5 a +8 jobs por PR numa conta em que as execuções já esperam de 40 a 60 minutos por runner; contraria as PRs abertas que estão juntando jobs (#5724, #5793)._
  - **B:** Não agora: a suíte inteira roda toda noite (E106) com recibo, o PR continua com a lista fixa, o Gate 1 continua num job (o nome do step que caiu já aparece no check) e só a documentação é corrigida (E178). Reabrir quando a fila normalizar. _Nenhum job a mais por PR. Regressão fora da lista fixa é vista no dia seguinte, não barra o merge._
  - **C:** Contratar mais capacidade de runners e então fazer (A). _Custo mensal novo._
- **Recomendação:** (B), porque resolve o 'ninguém executa a suíte completa' sem piorar a fila e não briga com as PRs de consolidação em andamento.
- **Etapas bloqueadas:** nenhuma etapa de execução; o registro é feito na E198
- **Se não houver resposta:** Seguir (B): E106 e E178 são executadas; a troca do Gate 2 por shards e a quebra do Gate 1 não são feitas.

### D55 — ação do dono

- **Pergunta:** Liberar leitura no projeto Promo Champions para o executor (ou confirmar por escrito 1 orçamento de exemplo recebido lá), para provar a entrega de ponta a ponta?
- **Itens afetados:** CRM-002
- **Opções:**
  - **A:** Liberar leitura (conector do banco do Promo Champions) ao executor. _Ação do dono; entra em E002._
  - **B:** Dono confere no Champions 1 orçamento enviado em data combinada e responde sim/não. _Sem acesso novo; prova manual, não repetível._
- **Recomendação:** (A), porque a prova fica repetível e serve às outras integrações com o Champions.
- **Etapas bloqueadas:** nenhuma etapa de execução; o registro é feito na E198
- **Se não houver resposta:** E072 mede só o lado Gifts (resposta HTTP da função de envio e registros locais) e registra 'lado Champions não verificado'.

### D56 — ação do dono

- **Pergunta:** Conectar a conta Dropbox (gerar a credencial) ou aposentar a tela /dropbox?
- **Itens afetados:** CRM-010
- **Opções:**
  - **A:** Dono gera a credencial no Dropbox e grava como segredo das edge functions. _Ação de painel, só do dono._
  - **B:** Aposentar: tirar rota e função. _Esforço P; vira 1 etapa de limpeza se for essa a escolha._
- **Recomendação:** (B) se ninguém usa — não há link para /dropbox no menu nem na busca; (A) só se o time comercial pedir.
- **Etapas bloqueadas:** nenhuma etapa de execução; o registro é feito na E198
- **Se não houver resposta:** Nada a fazer: a tela já mostra 'Dropbox não conectado'.

### D57 — ação do dono

- **Pergunta:** Vincular cada vendedor ao seu cadastro no CRM: quem faz, e a partir de qual lista?
- **Itens afetados:** CRM-018
- **Opções:**
  - **A:** Dono/gestor vincula um a um em /admin/vinculos-vendedor-crm, com a lista entregue por E041. _Sem código. Tempo do gestor._
  - **B:** Autorizar carga em lote só para e-mails com correspondência exata e única no CRM. _Esforço P, R3 (dado/permissão). Risco: vínculo errado dá a um vendedor a carteira de outro._
- **Recomendação:** (A), porque o vínculo decide quais clientes cada vendedor enxerga; a lista de E041 torna o trabalho mecânico.
- **Etapas bloqueadas:** nenhuma etapa de execução; o registro é feito na E198
- **Se não houver resposta:** E041 roda e entrega a lista em canal privado; nenhum vínculo é criado.

### D58 — decisão

- **Pergunta:** Quem aprova a publicação de edge functions em produção, e em quanto tempo? As duas últimas publicações esperaram 6,6 dias pela aprovação e foram canceladas; hoje 101 das 111 funções no ar diferem do código do repositório.
- **Itens afetados:** EDG-012, AX-06, AX-16, B-X-12, EDG-006, EDG-004
- **Opções:**
  - **A:** Manter a aprovação manual, com janela combinada (por exemplo, uma aprovação por dia, em lote único — a #5776 já permite lista de funções). _Sem custo; depende da sua disponibilidade diária._
  - **B:** Dispensar a aprovação manual quando o deploy é disparado da main com o Gate Final verde (o merge já é a aprovação, como acontece com o site). _Sem custo; 1 ajuste no environment 'production' (painel do GitHub) ou no workflow; publicação em minutos._
  - **C:** Nomear um segundo aprovador. _Sem custo; exige outra pessoa com acesso._
- **Recomendação:** (B), porque a espera pela aprovação é a causa medida do drift; junto, decidir as PRs #5607 (um deploy não cancela o outro) e #5606 (inventário de órfãs) e escolher uma entre #5588 e #5791 (as duas recriam a mesma edge).
- **Etapas bloqueadas:** nenhuma etapa de execução; o registro é feito na E198
- **Se não houver resposta:** E013 (somente leitura) roda; E014 dispara UM run com a lista e avisa você; nenhum outro run é disparado enquanto esse estiver pendente, porque cada dispatch novo cancela o pendente até a #5607 entrar.

### D59 — decisão

- **Pergunta:** A limpeza de dados de teste só exige a marca [E2E] nos orçamentos; pedidos, notificações, lembretes, mockups e favoritos de teste são apagados pelo usuário. Vale marcar essas tabelas também, ou a lista de e-mails de teste já basta?
- **Itens afetados:** EDG-016
- **Opções:**
  - **A:** Estender a marca [E2E] às outras 6 tabelas. _Migration (coluna/convenção) + edge + deploy; mais uma rede de proteção._
  - **B:** Não estender e registrar por escrito que a lista de e-mails (que falha fechada) é a proteção. _1 PR de documentação; a auditoria aceita esta saída._
- **Recomendação:** (B), porque a lista de e-mails já falha fechada e (A) mexe em 6 tabelas de produção.
- **Etapas bloqueadas:** nenhuma etapa de execução; o registro é feito na E198
- **Se não houver resposta:** Nada é alterado.

### D60 — ação do dono

- **Pergunta:** A chave da ElevenLabs (voz) existe no painel do Supabase? O cadastro do admin mostra a integração como ativa com valor vazio.
- **Itens afetados:** EDG-022
- **Opções:**
  - **A:** Cadastrar a chave no painel (Edge Functions → Secrets). _Custo do plano da ElevenLabs._
  - **B:** Desativar a integração no cadastro para o admin parar de mostrar 'configurada'. _Sem custo; a narração fica indisponível de forma declarada._
- **Recomendação:** (B) se a voz não é usada no dia a dia; (A) se é.
- **Etapas bloqueadas:** nenhuma etapa de execução; o registro é feito na E198
- **Se não houver resposta:** E044 mede e registra o estado; nada é alterado.

### D61 — decisão

- **Pergunta:** Quinze contratos de integração ainda aceitam a versão 1 como padrão, com data de desligamento vencida. Desliga a v1 (integrações antigas param) ou adia as datas?
- **Itens afetados:** EDG-007
- **Opções:**
  - **A:** Desligar a v1: padrão vira v2 e a v1 passa a ser recusada depois da data. _1 PR de edge + deploy; risco: integração externa que ainda manda v1 para de funcionar._
  - **B:** Adiar as datas nos contratos, para o cabeçalho parar de prometer um desligamento que não acontece. _1 PR pequena; sem risco para integração; a v1 fica mantida._
  - **C:** Medir antes quem ainda usa v1 e decidir depois. _Exige instrumentar a contagem; adia a decisão._
- **Recomendação:** (B) agora e (C) em seguida — hoje a data é só um cabeçalho informativo e nada quebra.
- **Etapas bloqueadas:** nenhuma etapa de execução; o registro é feito na E198
- **Se não houver resposta:** Nada é alterado; 3 contratos vencem em 2026-12-31.

### D62 — decisão

- **Pergunta:** Três rotinas secundárias ainda usam o leitor de páginas pago (Jina), que recusa por falta de saldo desde julho. Recarregamos o saldo ou desligamos essas rotinas?
- **Itens afetados:** EST-010, B-EST-01
- **Opções:**
  - **A:** Recarregar o saldo/plano da Jina e manter as 3 rotinas (ficha técnica XBZ por PDF, descoberta de endereço e categorias da Só Marcas) _Custo recorrente do serviço; efeito imediato; risco de o saldo acabar de novo (por isso a E081 torna a falha visível)_
  - **B:** Desligar as 3 rotinas, já que a leitura principal de XBZ e Só Marcas deixou de depender do leitor pago em 16/12 _Sem custo; perde o que só essas rotinas trazem (a medir na E075); desagendar é uma migration (aprovação sua)_
- **Recomendação:** (B) se a E075 mostrar que as 3 rotinas não alimentam nada que o vendedor usa; caso contrário (A). Em qualquer caso a E081 entra, para a falha deixar de parecer sucesso
- **Etapas bloqueadas:** nenhuma etapa de execução; o registro é feito na E198
- **Se não houver resposta:** Executar só a E081 (falha visível); não recarregar, não desagendar

### D63 — ação do dono

- **Pergunta:** A leitura autenticada do portal da Só Marcas (faixas de preço e caixa master) nunca trouxe dado. Você renova o acesso desse portal no cofre de segredos?
- **Itens afetados:** EST-011
- **Opções:**
  - **A:** Renovar a sessão do portal e gravar pelo painel/segredo; depois a E075 mede se o dado passou a chegar _Minutos do dono; sem custo; o detalhe técnico está no anexo privado_
  - **B:** Desistir da leitura autenticada e registrar que faixa de preço e caixa master da Só Marcas ficam manuais _Sem custo; vendedor segue sem desconto por volume automático desse fornecedor_
- **Recomendação:** (A), porque os jobs já existem e rodam; falta só o acesso válido
- **Etapas bloqueadas:** nenhuma etapa de execução; o registro é feito na E198
- **Se não houver resposta:** Só medir (E075); não tocar em segredo

### D64 — ação do dono

- **Pergunta:** No painel do Supabase, trocar a estratégia de conexões do login (Auth) de número fixo (10) para percentual.
- **Itens afetados:** INF-006
- **Opções:**
  - **A:** Trocar para percentual (~15%). _Sem custo; 2 minutos no painel._
  - **B:** Manter fixo. _O login não escala se o banco crescer._
- **Recomendação:** (A).
- **Etapas bloqueadas:** nenhuma etapa de execução; o registro é feito na E198
- **Se não houver resposta:** Nada muda e não há etapa de agente. Depois da troca, a conferência é ler o advisor da Supabase (o aviso auth_db_connections_absolute some) e registrar no inventário.

### D65 — ação do dono

- **Pergunta:** Guardar em um cofre externo (1Password ou Bitwarden) a cópia dos segredos das edge functions, que hoje existem só dentro do Supabase.
- **Itens afetados:** INF-004, AUT-092
- **Opções:**
  - **A:** Criar o cofre e copiar os segredos (valores nunca passam pelo repositório nem pelo agente). _Custo da assinatura do cofre, se ainda não houver; 30 minutos seus._
  - **B:** Não criar. _Se o projeto Supabase for perdido, as integrações não voltam depois da restauração._
- **Recomendação:** (A).
- **Etapas bloqueadas:** nenhuma etapa de execução; o registro é feito na E198
- **Se não houver resposta:** Nada muda e não há etapa de agente. A lista de NOMES (sem valores) para servir de checklist do cofre parte de docs/ci/SEGREDOS.md; os nomes dos segredos de edge function só o painel do Supabase mostra.

### D66 — decisão

- **Pergunta:** O banco está no menor tamanho (90 conexões) e as conexões paradas da API nunca são devolvidas. Você paga um banco maior, reduz o pool de conexões, ou os dois?
- **Itens afetados:** INF-012, INF-007
- **Opções:**
  - **A:** Aumentar o compute do Supabase. _Custo mensal maior; efeito imediato._
  - **B:** Reduzir o pool do PostgREST no painel e definir tempo de ociosidade para o papel authenticator (migration). _Sem custo; 1 ajuste de painel seu + 1 migration (aprovação sua)._
  - **C:** Os dois. _Custo de (A) + trabalho de (B)._
- **Recomendação:** (B) primeiro, por não ter custo e ser mensurável; (A) se os 'job startup timeout' do pg_cron (11 em 25/12, 04:46–05:21Z) continuarem.
- **Etapas bloqueadas:** nenhuma etapa de execução; o registro é feito na E198
- **Se não houver resposta:** Nada muda no banco; nenhuma etapa do G6 executa sem a resposta.

### D67 — ação do dono

- **Pergunta:** As configurações externas da ação r3 (proteção contra envio de segredo no GitHub, Cloudflare na frente do domínio e a parte da Vercel) estão como você quer?
- **Itens afetados:** INF-016
- **Opções:**
  - **A:** Conferir os painéis com o anexo privado em mãos e informar o estado de cada um. _Sem custo; 15 minutos seus._
  - **B:** Não conferir agora. _O item segue sem prova._
- **Recomendação:** (A).
- **Etapas bloqueadas:** nenhuma etapa de execução; o registro é feito na E198
- **Se não houver resposta:** O item segue aberto, sem etapa de agente; fica registrado só o que a API pública mostra hoje (security_and_analysis vazio). Quando você informar o estado de cada painel, o registro entra no inventário.

### D68 — decisão

- **Pergunta:** Duas definições do Kit Maker seguem sem resposta escrita: (D5) o PDF do kit pode ser a impressão do navegador ou precisa de um serviço próprio? (D6) quais critérios definem os selos 'mais usada', 'econômica', 'sustentável' e 'premium' das caixas?
- **Itens afetados:** KIT-034, DOC-003, DOC-004, DOC-005
- **Opções:**
  - **A:** D5: a impressão do navegador basta. D6: nenhum selo até existir critério baseado em dado. _Zero código; só o registro (E095)._
  - **B:** D5: serviço de PDF próprio. D6: você define os critérios de cada selo. _Projeto novo (esforço G), fora das etapas deste plano._
- **Recomendação:** A.
- **Etapas bloqueadas:** nenhuma etapa de execução; o registro é feito na E198
- **Se não houver resposta:** E095 registra D5 e D6 como pendentes; nenhum selo é inventado e o PDF segue pela impressão do navegador.

### D69 — decisão

- **Pergunta:** A regra de 21/11 (D7) diz que o app nunca marca um kit como 'publicado' ou 'compartilhado'. Há duas PRs abertas (#5813 e #5599) que criam um link público do kit por token (/kit/:token), algo que o catálogo da auditoria trata como 'superado'. Você quer que o vendedor possa enviar o kit ao cliente por link público?
- **Itens afetados:** KIT-034, KIT-S01, DOC-005
- **Opções:**
  - **A:** Não: manter D7 e fechar as duas PRs. _Zero; o vendedor continua enviando por PDF/WhatsApp._
  - **B:** Sim: aprovar o link público, escolher uma das duas PRs, revisar em privado o que o link mostra (preço, cliente) e aplicar a migration. _1 migration em produção (R3) + rota pública nova; risco: dado comercial visível sem login para quem tiver o link._
  - **C:** Adiar: as PRs ficam abertas, sem merge. _Zero agora; as PRs envelhecem e entram em conflito._
- **Recomendação:** C até você decidir; se for B, só com revisão de segurança em privado e validade do link definida.
- **Etapas bloqueadas:** nenhuma etapa de execução; o registro é feito na E198
- **Se não houver resposta:** Nenhuma das duas PRs é mergeada; E095 registra D7 como decidida em 21/11 e o link público como 'em aberto'.

### D70 — decisão

- **Pergunta:** (D1) O cliente é obrigatório só no documento timbrado (e opcional no mockup) ou continua opcional em tudo? (D2) O Pantone detectado pelo sistema é 'em uso' ou apenas sugestão?
- **Itens afetados:** MOC-023, DOC-002
- **Opções:**
  - **A:** D1: obrigatório só no timbrado. D2: Pantone é sugestão até o vendedor confirmar. _1 PR de tela, se você aprovar (fora das 26 etapas; item P2)._
  - **B:** D1: opcional em tudo (regra Q22 já registrada). D2: sugestão. _Zero código._
  - **C:** Adiar. _Zero._
- **Recomendação:** A (segue a proposta registrada e a frase do adendo: 'sugestão nunca vira selo de confirmação automática').
- **Etapas bloqueadas:** nenhuma etapa de execução; o registro é feito na E198
- **Se não houver resposta:** Vale o que está registrado (cliente opcional; Pantone como sugestão). Sem etapa neste plano.

### D71 — decisão

- **Pergunta:** O Magic Up tem 6 definições de negócio sem resposta (documento de 08/10): (3.1) onde mora a imagem e quem vê a de quem; (3.2) teto de gerações pagas por vendedor/dia e quem usa o modo pro; (3.3) revisão humana do criativo antes de ir ao cliente; (3.4) aprovação por link público ou só por WhatsApp; (3.5) o criativo entra no orçamento/proposta?; (3.6) quem pode mudar cada estado de curadoria. E uma técnica: você aprova criar uma tabela para impedir cobrança em dobro da geração paga quando duas instâncias atendem o mesmo pedido (residual de MOC-005)?
- **Itens afetados:** MOC-012, MOC-005
- **Opções:**
  - **A:** Responder as 6 numa entrevista curta, registrar no documento e aprovar a tabela de dedupe. _Cerca de 1 hora sua; cada resposta pode virar etapa nova, fora das 26 deste plano; a tabela é 1 migration (R3)._
  - **B:** Responder agora só 3.2 (custo) e a tabela de dedupe, que mexem com dinheiro. _Menor; as outras 4 ficam para depois._
  - **C:** Adiar tudo. _Zero; o Magic Up segue sem teto de gasto definido._
- **Recomendação:** B agora, A depois. A 3.1 já está em boa parte respondida pelo que foi feito (MOC-006 e MOC-007: imagem fora da tabela, bucket privado).
- **Etapas bloqueadas:** nenhuma etapa de execução; o registro é feito na E198
- **Se não houver resposta:** Só o defeito F-18 é corrigido (E173); nenhuma regra de custo, moderação ou curadoria é criada e a proteção contra cobrança em dobro continua valendo só dentro de uma mesma instância.

### D72 — decisão

- **Pergunta:** Notificação push no navegador/celular: construir agora ou tirar do plano?
- **Itens afetados:** NOT-006
- **Opções:**
  - **A:** Construir. _Esforço M–G, R3: chaves de push geradas pelo dono, service worker, tabela de inscrições de volta do schema archive, função de envio._
  - **B:** Fora do plano; avisos seguem no sino do sistema. _Custo zero._
- **Recomendação:** (B), porque não existe uma linha de código de push no HEAD e a tabela de inscrições foi arquivada.
- **Etapas bloqueadas:** nenhuma etapa de execução; o registro é feito na E198
- **Se não houver resposta:** Nada é construído.

### D73 — decisão

- **Pergunta:** Produtos ativos sem área de gravação cadastrada: quem cadastra (e por qual fornecedor começa), ou o orçamento passa a avisar que o produto não tem área cadastrada?
- **Itens afetados:** ORC-032
- **Opções:**
  - **A:** Carga das áreas pelo time de cadastro, por fornecedor, a partir da lista que E132 entrega. _Esforço G de cadastro (dado), sem código._
  - **B:** Manter como está e mostrar no orçamento 'sem área de gravação cadastrada'. _Esforço P, R1 (front)._
- **Recomendação:** Decidir depois do número de E132; se a falta se concentrar em poucos fornecedores, (A) para esses e (B) para o resto.
- **Etapas bloqueadas:** nenhuma etapa de execução; o registro é feito na E198
- **Se não houver resposta:** E132 mede e registra a lista por fornecedor; nenhuma carga e nenhuma mudança de tela.

### D74 — decisão

- **Pergunta:** O orçamento deve cotar o frete da transportadora dentro da própria tela (guardando o CEP de entrega do cliente), ou o frete continua digitado e a cotação fica só no simulador?
- **Itens afetados:** ORC-009, ORC-014
- **Opções:**
  - **A:** Ligar a cotação no orçamento. _Esforço G, R3: coluna de CEP/endereço no orçamento (migration), publicar a edge freight-quote (estava no repo sem deploy em 21/12), credencial da transportadora e tela. Se aprovada, vira 4 etapas novas (banco → edge → tela → verificação)._
  - **B:** Frete segue digitado; cotação continua em /simulador-frete. _Custo zero. O vendedor copia o valor do simulador à mão._
- **Recomendação:** (B) agora; (A) quando a credencial da transportadora e o deploy da edge estiverem confirmados pelo etapa de frete — há PRs de frete abertas (#5734, #5708).
- **Etapas bloqueadas:** nenhuma etapa de execução; o registro é feito na E198
- **Se não houver resposta:** Nada muda: frete digitado.

### D75 — decisão

- **Pergunta:** Funções de orçamento/pedido que ninguém chama mais: remover do banco ou manter documentadas?
- **Itens afetados:** ORC-049
- **Opções:**
  - **A:** Remover as que o anexo privado confirmar como sem uso. _Esforço P–M, R3 (migration + aplicação). Depende de E003._
  - **B:** Manter e registrar como legado. _Custo zero; a superfície segue existindo._
- **Recomendação:** (A), depois de E003 — sem o anexo não dá para escrever a etapa sem deduzir o que a auditoria omitiu. Antes disso, corrigir o pareamento do item (a linha 49 do anexo A fala de outro assunto).
- **Etapas bloqueadas:** nenhuma etapa de execução; o registro é feito na E198
- **Se não houver resposta:** Nada é removido; o item fica aberto.

### D76 — decisão

- **Pergunta:** A validade padrão do orçamento é de 7 dias (o que o sistema faz) ou de 30 dias (o que o manual de regras diz)?
- **Itens afetados:** B-X-15
- **Opções:**
  - **A:** 7 dias: corrige-se o manual. _Esforço P, R0._
  - **B:** 30 dias: muda-se a constante única de src/lib/quotes/validity.ts (a coluna valid_until não tem default no banco). _Esforço P, R1. Orçamentos novos ficam válidos por mais tempo; preço pode ficar defasado._
- **Recomendação:** (A), porque o sistema já tem fonte única de 7 dias desde #4537 e a expiração automática roda por essa data.
- **Etapas bloqueadas:** nenhuma etapa de execução; o registro é feito na E198
- **Se não houver resposta:** E063 escreve no manual o que o sistema faz hoje (7 dias) e mantém a pergunta marcada como aberta.

## 4. Regras globais de execução

1. Uma etapa por vez por agente. Ao começar, marcar "em andamento — agente — data/hora" no CSV. Não pegar etapa marcada por outro.
2. Antes de começar, listar as PRs abertas. PR aberta tocando os mesmos arquivos → parar e reportar.
3. Branch nova a partir da `main` atualizada: `<prefixo>/<tipo>-E<NNN>-<slug>-<AAMMDD-HHMM>` (tipo = fix, feat, chore, infra, docs). Nunca commit na `main` nem em branch de outro agente.
4. Diff mínimo: só o escopo da etapa. Outro problema encontrado → registrar em "Achados fora de escopo" (seção 9), não corrigir.
5. Commits curtos com prefixo. A PR cita a etapa E<NNN>, os IDs da auditoria, o que mudou e o que foi verificado de verdade.
6. Etapa R3 (DDL, deleção de dado, RLS, segredo, CI, infra, custo, arquitetura): abrir a PR e **não** mergear sem aprovação humana registrada.
7. Nunca afirmar que testou o que não rodou. Sem prova → `não verificado — motivo`.
8. Ao concluir: marcar os checkboxes, anexar as evidências, atualizar o inventário e o status (`✅ concluída`, `⛔ bloqueada — motivo`, `↩ revertida`).
9. Respeitar as restrições do dono; elas prevalecem sobre este plano.

**Notas deste repositório**

- `main` publica em produção. Toda DDL nasce como migration em `supabase/migrations/` e só vai ao banco pelo workflow `db-apply-migration.yml`, com recibo. Edge function só pelo `deploy-edge-functions.yml`.
- O verificador de commits não aceita o prefixo `infra:`; em etapa de infra, usar `chore:` no commit e `infra` só no nome da branch.
- "Inventário" é a matriz da seção 7 mais a coluna `status` do CSV. Cada etapa altera só as linhas dos próprios IDs; por isso as etapas paralelas não disputam este arquivo como conflito de escopo. Os anexos da auditoria são atualizados de uma vez na E196.
- "Retrato" é a coleta automática da estrutura do banco na branch `contexto`. Não traz dado de linha.
- Custo de fornecedor e credencial são dado restrito: nunca liberar leitura de tabela inteira para a tela.
- `⚠ confirmar` num caminho quer dizer que o arquivo ainda não está na `main`: ou a etapa o cria, ou ele está numa PR aberta. Os caminhos `docs/contexto/supabase/*` ficam só na branch `contexto`.
- PR que só mexe em `docs/**` passa pelos portões sem rodar a suíte de código.
- "Paralelizável com" foi calculado: mesma onda, sem dependência entre si, sem arquivo nem objeto de banco em comum. Aplicações no banco são sempre uma por vez. ⚠ Onde o caminho está marcado como "confirmar", reconferir antes de paralelizar.

**Se travar (vale para todas):** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

## 5. Mapa de ondas

| Onda | Objetivo de negócio | Etapas | Começa quando | Paralelismo |
|---|---|---|---|---|
| Preparação | Começar com o estado certo, os acessos e as regras lidas | E001 a E005 | já | E002 e E003 em paralelo; as outras em sequência |
| 1. Dinheiro e acesso | Fechar o que pode custar dinheiro ou dar acesso indevido: permissões do banco, credenciais e preço do orçamento. | E006 a E039 | E001, E002, E004 e E005 fechadas; as marcadas também pedem E003 | 33 de 33 têm par na onda; em sequência, uma por vez: E016 a E019, E027, E031, E035; 16 esperam decisão; E039 fecha a onda |
| 2. O que o cliente e o vendedor veem | Tirar da frente do cliente e do vendedor tela que promete e não cumpre. | E040 a E052 | E039 fechada | 12 de 12 têm par na onda; nenhuma aplicação no banco; 3 esperam decisão; E052 fecha a onda |
| 3. Dado certo na tela | Parar de mostrar dado simulado, vazio ou errado como se fosse real. | E053 a E067 | E052 fechada | 14 de 14 têm par na onda; em sequência, uma por vez: E059, E061, E065; 3 esperam decisão; E067 fecha a onda |
| 4. Rotinas, integrações e publicação | Fazer rodar o que deveria rodar sozinho: publicação, sincronizações, avisos e correções de banco paradas. | E068 a E092 | E067 fechada | 24 de 24 têm par na onda; em sequência, uma por vez: E069, E077, E078, E082, E083, E089, E091; 4 esperam decisão; E092 fecha a onda |
| 5. Bases que destravam o resto | Pôr de pé testes, portões e ambiente que hoje impedem provar as outras entregas. | E093 a E124 | E092 fechada | 31 de 31 têm par na onda; em sequência, uma por vez: E117; 12 esperam decisão; E124 fecha a onda |
| 6. Completar o que está pela metade | Terminar as funções já iniciadas de maior impacto. | E125 a E148 | E124 fechada | 23 de 23 têm par na onda; em sequência, uma por vez: E131, E137, E145, E147; 8 esperam decisão; E148 fecha a onda |
| 7. Começar o que nunca começou | Entregar os itens planejados e aprovados que ainda não têm código. | E149 a E171 | E148 fechada | 22 de 22 têm par na onda; em sequência, uma por vez: E152, E154, E161, E164, E170; 16 esperam decisão; E171 fecha a onda |
| 8. Órfãos, resíduos e limpeza | Ligar ou remover o que ficou solto e limpar o que sobrou. | E172 a E190 | E171 fechada | 18 de 18 têm par na onda; em sequência, uma por vez: E180; 8 esperam decisão; E190 fecha a onda |
| Fechamento | Documentos verdadeiros, inventário reconciliado e conferência independente | E191 a E200 | E190 fechada | E191 a E195 em paralelo; E196 a E200 em sequência |

Etapa bloqueada por decisão, anexo privado ou PR de terceiro não segura a onda: entra no relatório da verificação como ⛔ e a onda seguinte começa.

### Diagrama de dependências por onda

```mermaid
flowchart TD
  P["Preparação<br/>E001 a E005"]
  O1["Onda 1: Dinheiro e acesso<br/>E006 a E039"]
  O2["Onda 2: O que o cliente e o vendedor veem<br/>E040 a E052"]
  O3["Onda 3: Dado certo na tela<br/>E053 a E067"]
  O4["Onda 4: Rotinas, integrações e publicação<br/>E068 a E092"]
  O5["Onda 5: Bases que destravam o resto<br/>E093 a E124"]
  O6["Onda 6: Completar o que está pela metade<br/>E125 a E148"]
  O7["Onda 7: Começar o que nunca começou<br/>E149 a E171"]
  O8["Onda 8: Órfãos, resíduos e limpeza<br/>E172 a E190"]
  F["Fechamento<br/>E191 a E200"]
  P --> O1
  O1 --> O2
  O2 --> O3
  O3 --> O4
  O4 --> O5
  O5 --> O6
  O6 --> O7
  O7 --> O8
  O8 --> F
  O1 -.-> O3
  O1 -.-> O4
  O2 -.-> O4
  O1 -.-> O5
  O2 -.-> O5
  O1 -.-> O6
  O2 -.-> O6
  O3 -.-> O6
  O4 -.-> O6
  O1 -.-> O7
  O3 -.-> O7
  O4 -.-> O7
  O5 -.-> O7
  O1 -.-> O8
  O4 -.-> O8
  O5 -.-> O8
  D01{{"D01"}}
  D01 --> O1
  D01 --> O2
  D01 --> O5
  D01 --> O7
  D01 --> O8
  D02{{"D02"}}
  D02 --> O7
  D03{{"D03"}}
  D03 --> O1
  D04{{"D04"}}
  D04 --> O1
  D05{{"D05"}}
  D05 --> O1
```

Linha cheia: ordem das ondas. Linha tracejada: etapa que usa resultado de uma onda anterior. Hexágono: as 5 decisões que mais destravam.

## 6. As 200 etapas

### Preparação (E001 a E005)

### E001 — Reconfirmar no código de hoje os itens P0 abertos antes de começar

- **Rastreio:** AUT-001, BD-003, BD-007, BD-002, KIT-005, TST-001, CI-002, B-X-23, B-INF-01, B-X-24, EST-001
- **Onda / ordem:** Preparação · depois de: nenhuma · paralelizável com: nenhuma
- **Objetivo de negócio:** Ninguém gasta tempo consertando o que outra sessão já consertou.
- **Tipo:** verificacao · **Risco:** R0 · **Esforço:** M · **Aprovação humana:** não
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** O plano foi escrito sobre o commit cdadf5b6a e a main já está em b68a3ff1. Vários agentes mergeiam no mesmo dia. Esta etapa atualiza o estado dos P0; cada etapa reconfirma o seu próprio item na primeira linha do checklist.
- **Escopo — fazer:**
  1. Registrar o HEAD da main e listar os commits desde b68a3ff1.
  2. Para cada P0 da linha de rastreio, rodar o primeiro item do checklist da etapa que o cobre (seção 7).
  3. Marcar como "resolvido por terceiros", com o commit, o que já estiver fechado.
- **Escopo — NÃO fazer:** Não corrigir nada; não reauditar item resolvido.
- **Arquivos/objetos esperados:** `docs/plano-execucao-2026-12-25/PLANO_200_ETAPAS.md`; `docs/plano-execucao-2026-12-25/plano_200_etapas.csv`
- **Checklist de conclusão:**
  - [ ] `git rev-parse origin/main` → HEAD registrado no cabeçalho do plano
  - [ ] `git log --oneline b68a3ff1..origin/main | wc -l` → número registrado
  - [ ] Tabela P0 × estado de hoje × comando com 0 linhas vazias
  - [ ] Resultado registrado no plano + decisão de fluxo (item fechado por terceiros → etapa marcada como concluída com a prova; senão, segue)
- **Evidência a anexar:** Tabela dos P0 com comando e saída.
- **Rollback:** Não se aplica (somente leitura).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E002 — Confirmar que os acessos e as ferramentas do executor funcionam

- **Rastreio:** CI-016, TST-003, EDG-012, INF-002; origem 11/10: A04:KMX-005, A04:KMF-001, A04:KMM-007, A04:KMC-006, A09:PC-092, A11:AQ-006, A11:AQ-008
- **Onda / ordem:** Preparação · depois de: E001 · paralelizável com: E003
- **Objetivo de negócio:** Etapa nenhuma para no meio por falta de acesso que dava para pedir antes.
- **Tipo:** verificacao · **Risco:** R0 · **Esforço:** P · **Aprovação humana:** não
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Na montagem do plano, estes acessos não estavam disponíveis: painel da Vercel (motivo dos bloqueios), painel do Supabase (backup, segredos, login), regras clássicas da branch main e lista de segredos do repositório. CI-016 e TST-003 pedem conta de teste válida; EDG-012, quem aprova a publicação de funções.
- **Escopo — fazer:**
  1. Testar leitura do banco de produção em modo somente leitura (`select now()`).
  2. Testar escrita no GitHub criando e apagando uma branch própria.
  3. Testar leitura dos runs do Actions e dos deploys da Vercel.
  4. Montar a lista do que segue sem acesso e quem libera.
- **Escopo — NÃO fazer:** Não criar usuário, token nem segredo; não gravar no banco.
- **Arquivos/objetos esperados:** `docs/plano-execucao-2026-12-25/PLANO_200_ETAPAS.md`
- **Checklist de conclusão:**
  - [ ] `select now()` no banco de produção → 1 linha (data registrada)
  - [ ] Branch de teste criada e apagada (nome registrado)
  - [ ] `gh api repos/adm01-debug/Promo_Gifts_V4/actions/runs?per_page=1` → HTTP 200
  - [ ] Lista "acesso que falta × quem libera × etapas afetadas" sem célula vazia
  - [ ] Resultado registrado no plano + decisão de fluxo (acesso faltando → etapas afetadas marcadas ⛔; senão, seguir para E004)
- **Evidência a anexar:** Saída dos quatro testes e a lista do que falta.
- **Rollback:** Apagar a branch de teste.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E003 — Receber do dono o anexo privado da auditoria e guardá-lo fora do repositório

- **Rastreio:** 45 IDs — AUT-001, AUT-002, AUT-003, AUT-006, AUT-013, AUT-014, AUT-018, AUT-020, AUT-021, AUT-024, AUT-034, AUT-044, AUT-045, AUT-055, AUT-063, AUT-068, AUT-073, B-BD-07, B-BD-08, B-BD-09, B-KIT-01, B-KIT-02, B-KIT-04, B-MOC-03, BD-012, BD-026, BD-036, BD-041, BD-051, BD-070, BD-316, CAT-015, EST-004, KIT-005, KIT-023, KIT-029, KIT-040, KIT-041, KIT-042, KIT-044, MAG-002, MAG-003, MOC-012, ORC-035, OUT-003
- **Onda / ordem:** Preparação · depois de: E001 · paralelizável com: E002
- **Objetivo de negócio:** Os itens de segurança são corrigidos pelo que a auditoria realmente viu, sem adivinhação e sem expor nada em público.
- **Tipo:** verificacao · **Risco:** R0 · **Esforço:** P · **Aprovação humana:** não
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** O repositório é público e a auditoria omitiu a evidência de parte dos itens; o detalhe foi entregue ao dono em privado. As etapas que dependem dele estão marcadas. Quem não tem o anexo não deduz o conteúdo a partir do código.
- **Escopo — fazer:**
  1. Pedir ao dono o anexo privado de 28/11 e de 05/12.
  2. Conferir que ele cobre cada ID da linha de rastreio.
  3. Registrar no plano só "recebido em <data>" e os IDs que o anexo não cobre.
- **Escopo — NÃO fazer:** Não copiar trecho do anexo para arquivo, commit, PR, issue ou log do repositório.
- **Arquivos/objetos esperados:** `docs/plano-execucao-2026-12-25/PLANO_200_ETAPAS.md`
- **Checklist de conclusão:**
  - [ ] Data de recebimento do anexo registrada no plano
  - [ ] Lista de IDs da linha de rastreio sem trecho correspondente no anexo registrada (pode ser 0)
  - [ ] `git grep -n "anexo privado" -- docs/plano-execucao-2026-12-25 | wc -l` igual antes e depois (nenhum trecho colado)
  - [ ] Resultado registrado no plano + decisão de fluxo (recebido → liberar as etapas marcadas; não recebido → elas ficam ⛔)
- **Evidência a anexar:** Data e lista de IDs cobertos.
- **Rollback:** Não se aplica.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E004 — Ler as restrições do dono e mapear quais PRs abertas tocam os arquivos deste plano

- **Rastreio:** B-BD-01, AX-01, B-X-03; origem 11/10: sem correspondência
- **Onda / ordem:** Preparação · depois de: E001, E002 · paralelizável com: nenhuma
- **Objetivo de negócio:** Dois agentes não consertam a mesma coisa em paralelo.
- **Tipo:** verificacao · **Risco:** R0 · **Esforço:** M · **Aprovação humana:** não
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Em 25/12 havia 97 PRs abertas, 35 com migration e várias repetidas. Cada etapa já cita as PRs conhecidas no contexto; o estado muda por hora. Restrições: AGENTS.md, docs/agentes/regras-de-trabalho.md, docs/agentes/banco-migrations.md e docs/agentes/ci-gates.md.
- **Escopo — fazer:**
  1. Ler os quatro documentos de regras.
  2. Listar as PRs abertas com os arquivos de cada uma.
  3. Cruzar com "Arquivos/objetos esperados" das etapas e atualizar o contexto das que tiverem PR nova.
- **Escopo — NÃO fazer:** Não fechar, comentar, atualizar nem mergear PR de outro agente.
- **Arquivos/objetos esperados:** `docs/plano-execucao-2026-12-25/PLANO_200_ETAPAS.md`; `AGENTS.md`; `docs/agentes/regras-de-trabalho.md`; `docs/agentes/banco-migrations.md`; `docs/agentes/ci-gates.md`
- **Checklist de conclusão:**
  - [ ] Número de PRs abertas e data da listagem registrados
  - [ ] Tabela etapa × PR aberta × arquivo em comum registrada no plano
  - [ ] Resultado registrado no plano + decisão de fluxo (etapa com PR em comum → parar e avisar antes de começar)
- **Evidência a anexar:** Tabela etapa × PR.
- **Rollback:** Não se aplica (somente leitura).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E005 — Pedir ao dono, de uma vez, os dados de painel que só ele enxerga

- **Rastreio:** INF-001, BD-010, INF-002, INF-006, INF-016, AUT-025, AUT-091; origem 11/10: A06:DB-001, A06:DB-073, A07:IN-069, A07:IN-070, A09:PC-012, A09:PCB-015, A09:PCB-060, A09:PCB-079, A11:AQ-008, A11:AQ-045 e mais 3 no mapa
- **Onda / ordem:** Preparação · depois de: E002, E004 · paralelizável com: nenhuma
- **Objetivo de negócio:** Uma conversa de 20 minutos libera etapas que, sem isso, travariam uma a uma.
- **Tipo:** verificacao · **Risco:** R0 · **Esforço:** P · **Aprovação humana:** não
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** São dados que nenhum acesso disponível lê: backup e retenção (Supabase), motivo dos deploys bloqueados e dos erros 503 de 17, 22 e 24–25/12 (Vercel), configuração de login (Supabase Auth) e configurações externas de INF-016. Detalhe em D18, D17, D14, D64 e D67.
- **Escopo — fazer:**
  1. Montar uma lista única de telas a abrir, com o que copiar de cada uma.
  2. Registrar as respostas no plano sem número de conta, chave ou e-mail.
  3. Liberar ou bloquear as etapas afetadas.
- **Escopo — NÃO fazer:** Não mudar configuração em painel; não registrar segredo.
- **Arquivos/objetos esperados:** `docs/plano-execucao-2026-12-25/PLANO_200_ETAPAS.md`
- **Checklist de conclusão:**
  - [ ] Lista única enviada ao dono (data registrada)
  - [ ] Resposta ou "sem resposta até <data>" registrada para cada uma das 5 decisões
  - [ ] Resultado registrado no plano + decisão de fluxo (respondida → liberar etapas; sem resposta → aplicar a linha "se não houver resposta" da decisão)
- **Evidência a anexar:** Respostas registradas, com data.
- **Rollback:** Não se aplica.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### Onda 1 — Dinheiro e acesso

_Fechar o que pode custar dinheiro ou dar acesso indevido: permissões do banco, credenciais e preço do orçamento._

### E006 — Conferir ao vivo se as permissões do banco são as que já foram decididas

- **Rastreio:** BD-062, BD-002, BD-045, BD-064, BD-027, AUT-026, AUT-065, AUT-066, AUT-071, AUT-074, AUT-088, AUT-073, AUT-001; origem 11/10: A09:PCB-043, A11:AQ-017, A06:DB-077, A06:DB-068
- **Onda / ordem:** Onda 1 · depois de: E002 · paralelizável com: E007, E008, E012 a E016, E020 a E038
- **Objetivo de negócio:** O dono sabe, com lista fechada entregue em privado, se o que está valendo no banco é o que foi aprovado.
- **Tipo:** verificacao · **Risco:** R0 · **Esforço:** M · **Aprovação humana:** não
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Item de segurança com evidência omitida na auditoria. As correções de BD-002, BD-045, BD-064, BD-027, AUT-001 e AUT-073 constam como feitas na auditoria. Depois delas, o lote de 12 a 14/12 registrou 272 versões antigas no ledger, então o efeito precisa ser remedido antes de fechar. A referência pública é o que está versionado: allowlists em .security/ e migrations no ledger. **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5801 (devolve EXECUTE a anon em 6 funções públicas (20261227150000) e muda policies; altera a matriz se entrar antes); #5761 (mesmo conteúdo da #5801 em três migrations (portal, notificações, desempenho)); #5753 (propõe GRANT SELECT de tabela para authenticated em estoque e fornecedores — contraria a regra de informação restrita do AGENTS.md); #5738 (mesma proposta da #5753, com duas cópias da migration); #5802 (reescreve uma das migrations antigas que concedem permissão em massa); #5609 (rascunho: catálogo de 5 funções de gatilho órfãs).
- **Escopo — fazer:**
  1. Rodar, somente leitura, has_function_privilege e has_table_privilege para os papéis da aplicação sobre os objetos de public.
  2. Montar o estado esperado a partir das allowlists de .security/ e das migrations de permissão presentes no ledger.
  3. Comparar medido × esperado e entregar a lista nominal de diferenças ao dono em privado, com a causa provável de cada uma.
  4. Registrar no plano só a contagem de diferenças.
  5. Comparar com o anexo privado para fechar BD-062; sem o anexo, BD-062 permanece aberto.
- **Escopo — NÃO fazer:** Não mudar permissão; não publicar nome de objeto, papel ou diferença em arquivo, PR ou issue do repositório público.
- **Arquivos/objetos esperados:** `docs/security/RLS_MATRIX.md`; `.security/secdef-anon-allowlist.json`; `.security/anon-select-allowlist.json` ⚠ confirmar; `.security/anon-write-grants-allowlist.json` ⚠ confirmar; banco: catálogo do Postgres (somente leitura)
- **Checklist de conclusão:**
  - [ ] Consulta executada em modo somente leitura (data e hora registradas)
  - [ ] Estado esperado montado a partir de `.security/*allowlist*.json` e do ledger (fontes listadas)
  - [ ] Contagem N de diferenças registrada no plano; lista nominal entregue ao dono em privado (data registrada)
  - [ ] Lista de enums e extensões pedida em AUT-074 entregue ao dono em privado
  - [ ] Resultado registrado no plano + decisão de fluxo (N > 0 → seguir para E010 e E009; N = 0 → fechar os itens como já resolvidos)
  - [ ] Inventário atualizado: AUT-065 e AUT-074 → resolvido (E006); BD-062 → resolvido só com a matriz conferida contra o anexo privado
- **Evidência a anexar:** Saída das queries, contagens no plano, lista nominal entregue ao dono por canal privado.
- **Rollback:** Não se aplica (somente leitura).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E007 — Provar por execução que o preço do orçamento é o do servidor e que a variante escolhida não se perde ao salvar

- **Rastreio:** AX-03, ORC-051; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 1 · depois de: E004 · paralelizável com: E006, E008 a E019, E021 a E033, E035 a E037
- **Objetivo de negócio:** O dono passa a ter um teste que roda sozinho e falha se alguém conseguir gravar orçamento com preço adulterado ou se a variante do produto sumir ao salvar.
- **Tipo:** codigo-front · **Risco:** R1 · **Esforço:** M · **Aprovação humana:** não
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** AX-03 (P0 #61/#62, anexo A l.456): o código está no banco — create_quote_transactional e update_quote_transactional chamam fn_quote_assert_server_price (confirmado no retrato de 25/12) — mas o anexo C l.866-870 deixa 'NÃO VERIFICADO por execução' para o orçamento normal; só o kit tem prova executada (tests/sql/kit-quote, 7/7 em 13/12). ORC-051: docs/db/DECISAO_QUOTE_VARIANT_ROUNDTRIP_2026-09-22.md:30 segue '[ ]' e product_variant_id só aparece em tests/sql/kit-quote e tests/sql/quote-rpc-fixture.sql. Molde a copiar: tests/sql/kit-quote/run-tests.py (Postgres 17 descartável, sem rede, extrai a função real da migration) e o script test:kit-quote:postgres (package.json:107). Só arquivos de teste — nada de runtime muda. ⚠ confirmar na execução: assinaturas das duas RPCs e a migration mais recente que define fn_quote_assert_server_price (`rg -l "fn_quote_assert_server_price" supabase/migrations | sort | tail -1`). **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5528 (liga 10 suítes SQL no deploy-gates e mexe no mesmo bloco de scripts do package.json; rebasear e, depois, incluir a suíte nova lá).
- **Escopo — fazer:**
  1. Criar tests/sql/quote-server-price/ com fixture.sql, assert.sql, run-tests.py e README.md no molde de tests/sql/kit-quote, extraindo as funções reais das migrations (sem cópia no fixture).
  2. Casos de preço: (a) orçamento criado com preço unitário igual ao do servidor é aceito; (b) preço menor que o do servidor enviado por usuário sem papel de admin é recusado (registrar o SQLSTATE observado); (c) update_quote_transactional com preço adulterado é recusado; (d) subtotal gravado = soma dos itens depois do gatilho de recálculo.
  3. Casos de variante: criar com product_variant_id e ler o mesmo id; atualizar trocando a variante e ler o novo id; item sem variante continua NULL.
  4. Acrescentar 1 linha test:quote-server-price:postgres em package.json, no bloco das linhas 99-107 (rebasear sobre a #5528 se ela já tiver entrado).
  5. Marcar '[x]' na linha 30 de docs/db/DECISAO_QUOTE_VARIANT_ROUNDTRIP_2026-09-22.md, citando o caminho da suíte.
- **Escopo — NÃO fazer:** Não alterar funções nem migrations; não ligar a suíte em workflow (é da #5528); não rodar contra o banco de produção nem usar credencial Supabase.
- **Arquivos/objetos esperados:** `tests/sql/kit-quote/run-tests.py`; `tests/sql/quote-rpc-fixture.sql` ⚠ confirmar; `package.json`; `docs/db/DECISAO_QUOTE_VARIANT_ROUNDTRIP_2026-09-22.md`; `tests/sql/quote-server-price/run-tests.py` ⚠ confirmar; `tests/sql/quote-server-price/assert.sql` ⚠ confirmar; banco: função public.fn_quote_assert_server_price, função public.create_quote_transactional, função public.update_quote_transactional, trigger trg_quotes_recalc_from_items (public.quote_items)
- **Checklist de conclusão:**
  - [ ] `ls tests/sql/quote-server-price` lista fixture.sql, assert.sql, run-tests.py e README.md
  - [ ] `python3 tests/sql/quote-server-price/run-tests.py --output-dir work/quote-server-price-sql` termina com código 0 e relatório N/N casos aprovados
  - [ ] O relatório mostra aprovado o caso 'preço adulterado por usuário sem papel de admin → recusado', com o SQLSTATE registrado
  - [ ] O relatório mostra aprovados os 3 casos de variante (criar, trocar, sem variante)
  - [ ] `rg -n "test:quote-server-price:postgres" package.json` → 1 ocorrência
  - [ ] `sed -n '30p' docs/db/DECISAO_QUOTE_VARIANT_ROUNDTRIP_2026-09-22.md` contém '[x]'
  - [ ] CI da PR verde (id do run registrado)
  - [ ] PR mergeada na main
  - [ ] Inventário atualizado: AX-03 → resolvido (E007); ORC-051 → resolvido (E007)
- **Evidência a anexar:** Link da PR; relatório gravado em work/quote-server-price-sql; id do run de CI.
- **Rollback:** Reverter a PR (só arquivos de teste, 1 linha de package.json e 1 marca em documento).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E008 — Provar em produção que o estoque da SPOT mostrado ao vendedor está em dia

- **Rastreio:** EST-001, AX-09; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 1 · depois de: E002 · paralelizável com: E006, E007, E009 a E038
- **Objetivo de negócio:** O dono passa a ter prova de que o vendedor não está orçando com estoque velho da SPOT (era o P0 do domínio).
- **Tipo:** verificacao · **Risco:** R0 · **Esforço:** P · **Aprovação humana:** não
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** AX-09 (anexo A l.465): feed de estoque SPOT parado desde 23/06 e cron spot-stock-fast-sync falhando 24/24. EST-001 (P0): evidência omitida (segurança), não deduzida. Em 25/12, no retrato do banco: crons 265 spot-stock-fast-sync, 598 spot-stock-collect-dispatch e 599 spot-stock-collect-harvest com as 3 últimas execuções 'succeeded'; alerta 330 spot-estoque-parado-alerta ativo (fn_alerta_estoque_spot_parado compara variant_supplier_sources.last_synced_at com 3 h e avisa em workspace_notifications, kind 'spot_stock_stale'); o selo de frescor do front lê o Ouro (#5375). ⚠ confirmar na execução: o valor de max(last_synced_at) não consta do retrato. **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5754 (janela de leitura do harvest SPOT (mesmo fluxo); não mexer); #5603 (mesma migration, rascunho); #5684 (mesma migration + rotinas que falham); #5518 (mesma migration em lote com outras).
- **Escopo — fazer:**
  1. SQL A (somente leitura): select max(last_synced_at) as ouro, max(stock_synced_at) as carimbo, count(*) filter (where stock_synced_at > now() - interval '6 hours') as frescas, count(*) as total from public.variant_supplier_sources where supplier_id = 'bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0'
  2. SQL B: select jobid, status, count(*) from cron.job_run_details where jobid in (265, 598, 599, 330) and start_time > now() - interval '7 days' group by 1, 2
  3. SQL C: select phase, status, count(*), max(coalesce(finished_at, started_at)) from public.spot_stock_collect_log where started_at > now() - interval '7 days' group by 1, 2
  4. SQL D (o alerta pisca?): select metadata->>'kind' as kind, count(*) from public.workspace_notifications where metadata->>'kind' in ('spot_stock_stale', 'spot_stock_recovered') and created_at > now() - interval '7 days' group by 1
  5. Registrar as 4 saídas com horário e aplicar a decisão de fluxo do checklist
- **Escopo — NÃO fazer:** Não chamar fn_alerta_estoque_spot_parado (ela grava notificações); não alterar cron, função nem dado; não mexer nas PRs da janela do harvest.
- **Arquivos/objetos esperados:** `src/hooks/products/useStockFreshness.ts`; `src/components/products/StockFreshnessBadge.tsx`; banco: public.variant_supplier_sources, public.spot_stock_collect_log, public.workspace_notifications, cron 265 spot-stock-fast-sync, cron 598 spot-stock-collect-dispatch, cron 599 spot-stock-collect-harvest, cron 330 spot-estoque-parado-alerta, função fn_alerta_estoque_spot_parado
- **Checklist de conclusão:**
  - [ ] SQL A executada: 'ouro' >= now() - interval '3 hours' (sim/não e valor registrados)
  - [ ] SQL B executada: 0 linhas com status = 'failed' para os jobs 265, 598 e 599 em 7 dias (ou o número registrado)
  - [ ] SQL C executada: existe linha phase = 'stocks' e status = 'ok' com menos de 2 h
  - [ ] SQL D executada: quantidade de 'spot_stock_stale' em 7 dias registrada
  - [ ] Resultado registrado no plano + decisão de fluxo: A, B e C ok → Inventário atualizado: AX-09 → resolvido (E008) e EST-001 segue para D42; D > 0 ou B com falhas → seguir para E083; A com atraso > 3 h → incidente P0 e acionar E003
- **Evidência a anexar:** Saída das 4 consultas com data/hora UTC anexada ao plano.
- **Rollback:** Não se aplica (somente leitura).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E009 — Escrever a migration que alinha o acesso a tabelas nos itens AUT-001 e AUT-073

- **Rastreio:** AUT-001, AUT-073; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 1 · depois de: E003, E006 · paralelizável com: E007, E008, E010, E013 a E015, E018 a E024, E027 a E029, E032, E033, E035 a E038
- **Objetivo de negócio:** Tabelas internas e credenciais ficam acessíveis só a quem foi aprovado.
- **Tipo:** banco-migration · **Risco:** R3 · **Esforço:** M · **Aprovação humana:** sim
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Item de segurança com evidência omitida na auditoria. Os dois itens constam como tratados na auditoria e precisam de remedição (E006). Só é executada se E006 encontrar diferença em tabelas. **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5753 (propõe liberar leitura de tabela inteira em estoque e fornecedores; contraria a regra de informação restrita); #5738 (mesma proposta da #5753); #5746 (fecha uma regra de entrada em outra tabela sensível; conferir para não repetir).
- **Escopo — fazer:**
  1. Receber de E006 a lista de diferenças entre o permitido e o efetivo para tabelas (a de funções é de E010).
  2. Para cada tabela da lista, conferir em src/ e supabase/functions/ quais telas e funções a usam, para não cortar uso legítimo já registrado em .security/anon-write-grants-allowlist.json.
  3. Escrever uma migration nova, só de fechamento, com versão maior que a última do ledger e que a de qualquer PR aberta; cabeçalho `-- Rollback:` e arquivo em supabase/rollbacks/.
  4. Abrir a PR citando só os IDs e a quantidade de tabelas; a lista nominal vai ao dono em privado.
- **Escopo — NÃO fazer:** Não editar migrations já aplicadas; não mexer em permissão de função (E010) nem em views e backups (E088); não descrever a exposição na PR, no commit ou no recibo; não seguir as PRs #5753 e #5738, que vão no sentido contrário da regra do dono de 16/12.
- **Arquivos/objetos esperados:** `supabase/migrations/`; `supabase/rollbacks/`; `.security/anon-write-grants-allowlist.json`; banco: tabelas da lista privada de E006
- **Checklist de conclusão:**
  - [ ] Resultado de E006 com diferença em tabelas para AUT-001 ou AUT-073; se não houver, encerrar a etapa com a saída de E006
  - [ ] `ls supabase/migrations supabase/rollbacks | grep <versão>` → 2 arquivos
  - [ ] `node scripts/check-migrations-sync-log-gate.mjs` → sai com código 0
  - [ ] Ensaio da migration em Postgres descartável: aplica, rollback devolve o estado anterior, 0 erros (saída anexada)
  - [ ] Checks da PR: "Gate Final - Deploy Ready" = success
  - [ ] PR aberta com título e corpo sem nome de coluna, papel ou permissão além do que já é público; link registrado para E017
  - [ ] Aprovação humana registrada (quem/quando) antes de qualquer merge ou aplicação; sem ela, a PR fica aberta
  - [ ] Inventário atualizado: AUT-001, AUT-073 → parcial (E009); o fechamento depende de E017, E068, E069
- **Evidência a anexar:** Link da PR, saída do ensaio e lista nominal entregue ao dono em privado.
- **Rollback:** Fechar a PR; nada foi aplicado.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E010 — Escrever a migration que alinha as permissões de execução ao que já foi decidido

- **Rastreio:** BD-002, BD-045, BD-064, BD-027, AUT-026, AUT-066, AUT-071, AUT-088; origem 11/10: A11:AQ-017, A06:DB-068
- **Onda / ordem:** Onda 1 · depois de: E006 · paralelizável com: E007 a E009, E011 a E017, E019 a E038
- **Objetivo de negócio:** As funções internas do banco respondem só a quem foi aprovado.
- **Tipo:** banco-migration · **Risco:** R3 · **Esforço:** P · **Aprovação humana:** sim
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Item de segurança com evidência omitida na auditoria. Só é executada se E006 encontrar diferença. Migration nova, apenas de fechamento, com rollback, em PR aberta até a aprovação do dono. **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5801 (a 20261227150000 devolve EXECUTE a anon em 6 funções públicas de propósito — não revogar essas); #5609 (rascunho que cataloga funções de gatilho órfãs; mesmo terreno).
- **Escopo — fazer:**
  1. Pegar a lista de regressões de E006 restrita a EXECUTE de função.
  2. Para cada função, conferir que nenhuma tela ou edge function a chama com o papel que será cortado (busca do nome em src/ e supabase/functions/).
  3. Escrever a migration com versão maior que a maior do ledger e que a de qualquer PR aberta, com cabeçalho `-- Rollback:` e arquivo em supabase/rollbacks/ que devolve exatamente os privilégios de antes.
  4. Abrir a PR com a lista de funções só por contagem na descrição (a lista nominal segue por canal privado) e deixar aberta para o dono.
- **Escopo — NÃO fazer:** Não incluir GRANT/REVOKE de tabela, mudança de default privileges, nem a lista do anexo privado de BD-026 (é a E011); não editar as migrations de REVOKE já registradas; não aplicar.
- **Arquivos/objetos esperados:** `supabase/migrations/<nova versão>.sql` ⚠ confirmar; `supabase/rollbacks/<nova versão>_rollback.sql` ⚠ confirmar; `scripts/preflight-migration-apply.mjs`; banco: funções da lista privada de E006
- **Checklist de conclusão:**
  - [ ] Resultado de E006 com N > 0 para funções (se N = 0, fechar a etapa com a saída de E006)
  - [ ] Para cada função da lista: `rg -n "rpc\(['\"]<nome>" src/` e `rg -n '<nome>' supabase/functions/` → 0 chamadas com o papel revogado (ou a função sai da lista, com motivo registrado)
  - [ ] Arquivo da migration contém só REVOKE EXECUTE: `rg -n -i 'grant |create |drop |alter ' <arquivo>` → 0 ocorrências fora de comentário
  - [ ] Cabeçalho `-- Rollback:` presente e arquivo correspondente em supabase/rollbacks/ com um GRANT por REVOKE
  - [ ] CI da PR verde, incluindo o Gate 1.3 (preflight de migration) e check-migration-filename-contract
  - [ ] PR aberta (número registrado), sem merge, aguardando aprovação do dono
  - [ ] Aprovação humana registrada (quem/quando) antes de qualquer merge ou aplicação; sem ela, a PR fica aberta
  - [ ] Inventário atualizado: BD-002, BD-045, BD-064, BD-027, AUT-026, AUT-066, AUT-071, AUT-088 → parcial (E010); o fechamento depende de E018
- **Evidência a anexar:** Link da PR, saída das buscas, contagem de funções.
- **Rollback:** Fechar a PR; nada foi aplicado.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E011 — Escrever a migration que fecha a execução direta das funções internas descritas no anexo privado (BD-026)

- **Rastreio:** BD-026; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 1 · depois de: E003, E006 · paralelizável com: E007, E008, E010, E012 a E018, E020 a E025, E027 a E038
- **Objetivo de negócio:** Funções internas do banco deixam de poder ser chamadas por quem não precisa delas.
- **Tipo:** banco-migration · **Risco:** R3 · **Esforço:** M · **Aprovação humana:** sim
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Item de segurança com evidência omitida na auditoria. O que é público: a migration 20261213160000 já fechou parte do assunto e está no ledger. A lista e o critério do que falta vêm do anexo privado; o estado atual vem de E006. **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5609 (rascunho: catálogo de 5 funções de gatilho órfãs — conferir sobreposição com a lista).
- **Escopo — fazer:**
  1. Receber o anexo privado e cruzar a lista dele com o resultado de E006 (o que ainda está aberto hoje).
  2. Para cada função restante, conferir que não é chamada por tela/edge com o papel a cortar.
  3. Escrever migration só de REVOKE + rollback, numerada depois de todas as já aplicadas, e abrir a PR (lista nominal fora da descrição pública).
- **Escopo — NÃO fazer:** Não deduzir a lista a partir do código ou do retrato; não alterar corpo de função; não mexer em default privileges; não aplicar.
- **Arquivos/objetos esperados:** `supabase/migrations/<nova>_revoga_execute_funcoes_internas.sql` ⚠ confirmar; `supabase/rollbacks/<nova>_rollback.sql` ⚠ confirmar; `supabase/migrations/20261213160000_revoga_execute_secd_internal_authenticated.sql` ⚠ confirmar; banco: funções de public listadas no anexo privado (ACL)
- **Checklist de conclusão:**
  - [ ] Reconfirmar a evidência: lista do anexo privado × resultado de E006 → número de funções ainda abertas registrado (se 0: fechar como 'resolvido por terceiros' com a saída)
  - [ ] Para cada função: busca do nome em src/ e supabase/functions/ → 0 chamadas com o papel revogado
  - [ ] Migration contém só REVOKE EXECUTE; cabeçalho `-- Rollback:` e arquivo de rollback com um GRANT por REVOKE
  - [ ] CI da PR verde (Gate 1.3 e contrato de nome de arquivo)
  - [ ] PR aberta (número registrado), sem merge, aguardando aprovação do dono
  - [ ] Aprovação humana registrada (quem/quando) antes de qualquer merge ou aplicação; sem ela, a PR fica aberta
  - [ ] Inventário atualizado: BD-026 → parcial (E011); o fechamento depende de E019
- **Evidência a anexar:** Link da PR e contagem de funções; lista nominal por canal privado.
- **Rollback:** Fechar a PR; nada foi aplicado.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E012 — Conferir com o anexo privado os itens de kit, mockup e revista com evidência omitida e fixar o que ainda falta em cada um

- **Rastreio:** KIT-005, KIT-040, MOC-012, MAG-002, MAG-003, B-KIT-01, B-KIT-04, B-MOC-03; origem 11/10: A09:PCB-035, A05:MG-002, A05:MG-003, A05:ME-020, A05:ME-045
- **Onda / ordem:** Onda 1 · depois de: E002, E003 · paralelizável com: E006 a E008, E010, E011, E013 a E015, E017, E018, E021 a E025, E027 a E030, E032, E033, E037
- **Objetivo de negócio:** O P0 aberto do kit (limites comerciais do kit) e outros 7 itens deixam de depender de suposição: fica escrito, item a item, o que já fechou e o que falta.
- **Tipo:** verificacao · **Risco:** R0 · **Esforço:** P · **Aprovação humana:** não
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Dez itens de kit, mockup e revista têm a evidência omitida na auditoria pública (KIT-005, KIT-040, KIT-044, MOC-012, MAG-002, MAG-003, B-KIT-01, B-KIT-02, B-KIT-04, B-MOC-03). KIT-044/B-KIT-02 seguem pelas E025, E012, E030 e E031. Para os outros 8, o que foi medido em 25/12 por fonte pública é o seguinte: B-KIT-01 e B-KIT-04 parecem fechados em produção; KIT-040 parece reduzido ao dado de carga máxima; MOC-012 parece reduzido ao F-18 e às 6 decisões; B-MOC-03 depende só da publicação da edge (E046); KIT-005, MAG-002 e MAG-003 seguem abertos. Só o anexo privado diz se essa medição cobre toda a evidência.
- **Escopo — fazer:**
  1. Receber o anexo privado (E003) e ler as entradas destes 8 IDs.
  2. Para cada ID, comparar a evidência privada com o HEAD e com o banco (somente leitura) e classificar: fechado / falta X.
  3. B-KIT-01: confirmar que a função de produção cobre todos os casos da evidência, inclusive os casos de borda sem teste automático (detalhe só no canal privado do dono).
  4. Guardar o detalhe só no canal privado do dono; no plano público, apenas ID + 'fechado' ou 'segue para <etapa>'.
- **Escopo — NÃO fazer:** Não copiar trecho do anexo privado para repositório, PR, issue ou commit; não alterar código nem banco nesta etapa.
- **Arquivos/objetos esperados:** `docs/auditoria-planejado-nao-implementado-2026-11-28/revalidacao-2026-12-05/anexo-a-pendentes-p0-p1.md`; `supabase/migrations/20261207150000_valida_personalizacao_kit_servidor.sql`; `supabase/migrations/20260604000005_admin_rls_kit_write_policies.sql`; banco: public.fn_kit_quote_assert_server_price, public.create_kit_quote_transactional, policy kcpa_admin_delete, supabase_migrations.schema_migrations
- **Checklist de conclusão:**
  - [ ] Reconfirmar (leitura): `SELECT count(*) FROM supabase_migrations.schema_migrations WHERE version IN ('20261207150000','20260604000005');` → 2.
  - [ ] `SELECT pg_get_functiondef(p.oid) FROM pg_proc p WHERE p.proname = 'fn_kit_quote_assert_server_price';` comparado ao bloco da função em `supabase/migrations/20261207150000_valida_personalizacao_kit_servidor.sql` → sem diferença (em 25/12 o retrato batia por md5).
  - [ ] `SELECT count(*) FROM pg_policies WHERE policyname = 'kcpa_admin_delete';` → 1.
  - [ ] Tabela de 8 linhas (ID → fechado | segue para <etapa>) registrada no plano; nenhum trecho do anexo no repositório (`git diff --stat` da PR do plano sem arquivo novo além do plano).
  - [ ] Resultado registrado no plano + decisão de fluxo (seguir para E046, E051, E173, E112, E034 / fechar item).
  - [ ] Inventário atualizado: B-KIT-01 → resolvido (E012); B-KIT-04 → resolvido (E012) — ou reabertos com etapa nova se o anexo mostrar resto.
- **Evidência a anexar:** Tabela ID → situação no plano; detalhe entregue ao dono em privado.
- **Rollback:** Não se aplica (somente leitura).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E013 — Conferir, função por função, o que está publicado nas edge functions contra o repositório e os recibos

- **Rastreio:** EDG-012, AX-06, AX-16, B-X-12, EDG-004; origem 11/10: A11:AQ-006
- **Onda / ordem:** Onda 1 · depois de: E002 · paralelizável com: E006 a E012, E016 a E027, E029, E030, E032 a E038
- **Objetivo de negócio:** O dono passa a ter a lista exata do que está no ar diferente do código, do que nunca subiu e do que sobra em produção — e por qual caminho as últimas publicações foram feitas.
- **Tipo:** verificacao · **Risco:** R0 · **Esforço:** P · **Aprovação humana:** não
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Medido em 25/12: o drift-check agendado falha todo dia de 14/12 a 24/12 e a issue #4622 lista 101 divergências (24/12 21:11Z). inventario/estado/banco.json (21/12 12:55Z) mostra 111 publicadas; 9 do repo sem deploy (app-vitals-ingest, cart-concurrency, cart-limit, cart-rls, ci-vitality-monitor, dp-colaboradores-bridge, freight-quote, notify-quote-client-response, run-workflow); 8 publicadas sem pasta no HEAD (bitrix-sync, quote-sync, sync-quote-bitrix, test-cart-concurrency, test-cart-limit, test-cart-rls, test-contract-orchestrator, xbz-image-uploader). As versões subiram +4 entre 13/12 e 21/12 (webhook-dispatcher v318→v322) sem nenhum run success de deploy-edge-functions.yml (o último é de 08/12) e sem recibo em supabase/EDGE_FUNCTIONS_DEPLOY_LOG.md (último: l.1112, 08/12). O retrato docs/contexto/supabase/edge-functions.md está vazio ('Management API desabilitada'). ⚠ confirmar na execução: por qual caminho as versões subiram (o repositório só autoriza o workflow). **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5606 (mesmo assunto: cria supabase/EDGE_FUNCTIONS_INVENTARIO.json com a lista de órfãs; conferir antes para não duplicar); #5588 (recria contract-check); #5791 (recria contract-check (concorre com a #5588)).
- **Escopo — fazer:**
  1. Listar as publicadas com versão e updated_at pelo MCP SUPABASE - GESTÃO DE PRODUTOS (list_edge_functions, somente leitura).
  2. Comparar com ls supabase/functions (pastas com index.ts, fora _shared e tests): nunca publicadas e publicadas sem pasta.
  3. Baixar o artefato drift-report do último run agendado de edge-functions-drift-check.yml e anotar os slugs em DRIFT.
  4. Cruzar versão/updated_at de cada função com os recibos de supabase/EDGE_FUNCTIONS_DEPLOY_LOG.md e com os runs de deploy-edge-functions.yml; listar as publicações sem recibo e a data.
  5. Para as edges da #4389 (AX-16) e da 1a3a5fb3 (B-X-12): anotar se o slug está alinhado ou em DRIFT.
  6. Registrar a tabela final e a lista do lote piloto (E014) e do lote da frota (E074).
- **Escopo — NÃO fazer:** Não publicar, apagar nem alterar função; não usar deploy_edge_function do MCP; não abrir PR.
- **Arquivos/objetos esperados:** `supabase/EDGE_FUNCTIONS_DEPLOY_LOG.md`; `inventario/estado/banco.json`; `.github/workflows/edge-functions-drift-check.yml`
- **Checklist de conclusão:**
  - [ ] Reconfirmar: gh api 'repos/adm01-debug/Promo_Gifts_V4/issues?state=open&labels=drift-check' → issue aberta e nº de divergências do último comentário registrado (em 24/12: #4622, 101)
  - [ ] Tabela com as publicadas: slug, versão, updated_at, estado (alinhada / DRIFT / sem pasta no repo)
  - [ ] Lista das pastas do repo sem função publicada (em 21/12: 9) e das publicadas sem pasta (em 21/12: 8)
  - [ ] Lista das publicações posteriores a 2026-12-08T23:24Z sem recibo no EDGE_FUNCTIONS_DEPLOY_LOG.md, com a data de cada uma
  - [ ] Estado (alinhada/DRIFT) anotado para cada edge da #4389 e da 1a3a5fb3
  - [ ] Resultado registrado no plano + decisão de fluxo (seguir para E014 e E074 / fechar item se o drift-check já estiver verde)
  - [ ] Inventário atualizado: EDG-012, AX-06, AX-16, B-X-12, EDG-004 → parcial (E013); o fechamento depende de E014, E074, E181
- **Evidência a anexar:** Tabela registrada, id do run do drift-check usado e nº da issue de drift.
- **Rollback:** Não se aplica (somente leitura).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E014 — Publicar pela via oficial as 9 edge functions que estão no repositório e nunca subiram

- **Rastreio:** AX-06, EDG-006, EDG-004; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 1 · depois de: E013 · paralelizável com: E006 a E012, E016 a E022, E024 a E027, E029, E030, E034 a E038
- **Objetivo de negócio:** Telas que já chamam essas funções (cotação de frete, workflows de IA, coluna de cargo do RH, telemetria) param de bater em endereço inexistente, e o caminho oficial de publicação fica provado de ponta a ponta.
- **Tipo:** infra · **Risco:** R2 · **Esforço:** P · **Aprovação humana:** sim
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** inventario/estado/banco.json (21/12) lista como 'edge_no_repo_sem_deploy': app-vitals-ingest, cart-concurrency, cart-limit, cart-rls, ci-vitality-monitor, dp-colaboradores-bridge, freight-quote, notify-quote-client-response, run-workflow; as 9 têm index.ts e entrada no manifesto de autorização (conferido no HEAD). O front chama pelo menos freight-quote (src/services/freightQuoteService.ts), run-workflow (src/hooks/admin/useWorkflows.ts), dp-colaboradores-bridge (src/hooks/admin/useDpColaboradores.ts) e app-vitals-ingest (src/lib/telemetry/vitalsIngest.ts). O cron 765 ci-vitality-monitor falha toda hora (cron-runs.md de 25/12). deploy-edge-functions.yml: último run success em 08/12; os runs 48774179854 e 50212307866 esperaram 6,6 dias no job 'Aprovar deploy em produção' (environment production, l.205) e foram cancelados; com o grupo de concorrência atual (l.54) cada dispatch novo cancela o que está pendente. Desde a #5776 (ce0d3eb5e, 25/12) function_name aceita lista separada por vírgula. É o lote de menor risco para provar o caminho: nenhuma tem versão em produção para quebrar. ⚠ confirmar na execução: 7 das 9 não têm bloco em supabase/config.toml (valem os padrões). **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5607 (mesmo arquivo (deploy-edge-functions.yml) e mesmo problema: dispatch novo cancela o pendente; se entrar antes, o cuidado de 'um run só' deixa de ser necessário); #5606 (documenta as mesmas funções como mudas em produção); #5809 (trata o segredo CI_VITALITY_SECRET do cron do ci-vitality-monitor); #5810 (rotinas agendadas que falham; mesma área). A #5809 substituiu a #5737 em 25/12; A #5810 substituiu a #5782 em 25/12.
- **Escopo — fazer:**
  1. Reconfirmar a lista com a tabela de E013.
  2. Com o HEAD da main em Gate Final verde, disparar UM workflow_dispatch de deploy-edge-functions.yml com function_name = as 9 separadas por vírgula.
  3. Avisar o dono para aprovar o environment production desse run; não disparar outro run enquanto ele estiver pendente.
  4. Depois do deploy: conferir versão e status de cada uma pelo MCP (list_edge_functions) e a PR de recibo aberta pelo job 'Registrar recibo do deploy (E66)'.
  5. Fazer uma chamada sem credencial a cada função nova e registrar o status HTTP (esperado: resposta de recusa da própria função, não 404 de função inexistente).
- **Escopo — NÃO fazer:** Não usar deploy_edge_function do MCP, CLI local nem painel. Não publicar a frota inteira aqui (é E074). Não cadastrar segredo (Loggi, CI_VITALITY_SECRET) — é do dono e de outras PRs. Não alterar o workflow.
- **Arquivos/objetos esperados:** `.github/workflows/deploy-edge-functions.yml`; `supabase/EDGE_FUNCTIONS_DEPLOY_LOG.md`; `supabase/functions/freight-quote/index.ts`; `supabase/functions/_shared/edge-authz-manifest.ts`; `supabase/config.toml`; banco: cron.job 765 ci-vitality-monitor (somente leitura)
- **Checklist de conclusão:**
  - [ ] Reconfirmar: MCP list_edge_functions não lista nenhum dos 9 slugs (se algum já estiver publicado por terceiros, tirar do lote e registrar a prova)
  - [ ] check 'Gate Final - Deploy Ready' = success no SHA usado no dispatch
  - [ ] Aprovação humana registrada (quem/quando) no environment production do run
  - [ ] Run de deploy-edge-functions.yml = success, com os 9 jobs 'Deploy <fn>' verdes (id do run registrado)
  - [ ] MCP list_edge_functions lista os 9 slugs com status ACTIVE e versão registrada
  - [ ] PR 'docs: recibo de deploy de edge function(s) — run <id> (E66)' aberta com 9 linhas novas em supabase/EDGE_FUNCTIONS_DEPLOY_LOG.md
  - [ ] curl -s -o /dev/null -w '%{http_code}' -X POST https://doufsxqlfjyuvxuezpln.supabase.co/functions/v1/freight-quote sem Authorization → 401 (e não 404); mesmo teste registrado para as outras 8
  - [ ] Inventário atualizado: AX-06 → parcial (resta E074); EDG-006 → parcial (resta credencial D29); EDG-004 → parcial (resta E181)
- **Evidência a anexar:** Id do run, nome de quem aprovou, versões publicadas, nº da PR de recibo e os 9 status HTTP.
- **Rollback:** As funções são novas em produção: se alguma causar efeito indesejado, removê-la pelo workflow delete-orphan-edges.yml (dryRun primeiro), com aprovação do dono.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E015 — Confirmar com o anexo privado a função de repasse sem limite (AUT-021) e corrigi-la

- **Rastreio:** AUT-021; origem 11/10: A07:IN-004
- **Onda / ordem:** Onda 1 · depois de: E003, E014 · paralelizável com: E006 a E012, E016 a E038
- **Objetivo de negócio:** Uma função do servidor deixa de aceitar destino e volume sem controle.
- **Tipo:** codigo-edge · **Risco:** R3 · **Esforço:** M · **Aprovação humana:** sim
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Título público: 'Função que repassa (...) a qualquer host sem limite de carga' (A07 IN-004). Evidência omitida; o nome da função só está no relatório restrito. O repositório já tem as peças de defesa: _shared/url-allowlist.ts, _shared/ssrf-guard.ts e _shared/rate-limiter.ts, com testes. **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5730 (mexe em helpers compartilhados das edges de login).
- **Escopo — fazer:**
  1. Ler o anexo e localizar a função.
  2. Conferir no HEAD se já foi corrigida por outra entrega (a prova de 13/12 cobre só o webhook-dispatcher).
  3. Se ainda estiver aberta, aplicar as defesas que já existem em _shared (lista de destinos e limite de tamanho/tempo).
  4. Escrever o teste de recusa e publicar pela esteira.
- **Escopo — NÃO fazer:** Não criar mecanismo novo de defesa; não descrever a falha na PR; não mexer em outras funções.
- **Arquivos/objetos esperados:** `supabase/functions/_shared/url-allowlist.ts`; `supabase/functions/_shared/ssrf-guard.ts`
- **Checklist de conclusão:**
  - [ ] Reconfirmar com o anexo se o item segue aberto no HEAD; se já resolvido, encerrar com commit e arquivo registrados em privado
  - [ ] Teste novo com destino fora da lista → recusado, e corpo acima do limite → recusado (saída do teste)
  - [ ] Aprovação humana registrada (quem/quando)
  - [ ] PR mergeada na main
  - [ ] Run do deploy-edge-functions.yml = success (id registrado)
  - [ ] Produção: chamada com destino não permitido → HTTP 4xx; uso normal → HTTP 200
  - [ ] Inventário atualizado: AUT-021 → resolvido (E015)
- **Evidência a anexar:** Link da PR, id do deploy, status HTTP.
- **Rollback:** Reverter a PR e publicar de novo.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E016 — Aplicar pela esteira a única migration mergeada e ainda não aplicada (20261226110000) e zerar a fila

- **Rastreio:** B-BD-01, BD-065; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 1 · depois de: E002 · paralelizável com: E006 a E008, E010, E011, E013 a E015, E020 a E024, E029, E032 a E034, E037, E038
- **Objetivo de negócio:** As 36 fotos de área de gravação da SPOT passam a constar no tamanho certo e as demais etapas podem contar com a esteira de migration funcionando.
- **Tipo:** banco-aplicacao · **Risco:** R3 · **Esforço:** P · **Aprovação humana:** sim
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Anexo B, 'Migrations mergeadas em main que não chegaram a produção' (evidência da lista de 13/12 omitida; a fila de hoje foi recalculada do retrato). Única versão só-no-repo em 25/12: 20261226110000_foto_de_area_spot_nome_antigo_500.sql (PR #5631, mergeada em 21/12; migration de dados, grava os valores antigos em archive.foto_area_nome_antigo_20261221; cabeçalho registra aprovação do dono no chat em 21/12). As duas tentativas de 21/12 falharam por infraestrutura — run 50822567502: 'Consulta do pooler indisponível (HTTP 401)' no passo de guarda do Apply; run 50826969072: 'Management API indisponível para consulta live' no Preflight — e ninguém repetiu. O workflow voltou a concluir com sucesso em 21/12, 23/12 01:17 e 24/12 21:22 UTC. Recibo em MIGRATIONS_SYNC_LOG.md:3643 segue 'pendente'. O workflow sempre faz checkout da main (db-apply-migration.yml:81) e exige o campo approved_by (:105-114): a PR da migration precisa estar mergeada antes do disparo. **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5789 (mexe nas linhas de recibo do MIGRATIONS_SYNC_LOG.md; a PR de recibo desta etapa conflita se entrar depois); #5801 (traz 9 migrations novas; depois de mergeada, a fila deixa de ser zero até as 9 serem aplicadas em ordem). Estado conferido em 25/12: #5631 mergeada.
- **Escopo — fazer:**
  1. Reconfirmar que a versão não está no ledger e contar quantas das 36 fotos listadas na migration ainda estão com width_px = 190.
  2. Registrar a aprovação do dono para a aplicação (o conteúdo foi aprovado em 21/12; falta o registro de quem autoriza o disparo).
  3. Disparar db-apply-migration.yml com version=20261226110000 e approved_by preenchido (dono, ou agente com a aprovação registrada).
  4. Se a run falhar outra vez com erro de credencial/infra (HTTP 401 do pooler ou Management API indisponível): parar, registrar o id da run e levar ao dono — não contornar por outro caminho.
  5. Conferir ledger, dados e a PR de recibo aberta pelo workflow; mergear a PR de recibo.
  6. Recalcular a fila repositório × ledger e registrar que está em zero (ou listar as versões mergeadas depois de 25/12).
- **Escopo — NÃO fazer:** Não aplicar por MCP, painel, psql direto ou supabase db push; não usar o modo repair-only (a migration tem efeito de dados); não aplicar outras versões nesta etapa.
- **Arquivos/objetos esperados:** `supabase/migrations/20261226110000_foto_de_area_spot_nome_antigo_500.sql`; `supabase/rollbacks/20261226110000_rollback.sql`; `.github/workflows/db-apply-migration.yml`; `supabase/MIGRATIONS_SYNC_LOG.md`; banco: public.product_images, archive.foto_area_nome_antigo_20261221, supabase_migrations.schema_migrations
- **Checklist de conclusão:**
  - [ ] Reconfirmar a evidência: `select count(*) from supabase_migrations.schema_migrations where version='20261226110000'` → 0 (se já for 1: fechar como 'resolvido por terceiros' com o id da run/recibo)
  - [ ] Estado anterior/backup registrado: `select count(*) from public.product_images where width_px=190 and cloudflare_image_id in (<36 ids da migration>)` → valor anotado (esperado ≤ 36); a própria migration copia as linhas para archive.foto_area_nome_antigo_20261221
  - [ ] Aprovação humana registrada (quem/quando) e repetida no campo approved_by do disparo
  - [ ] Run de db-apply-migration.yml com version=20261226110000 → conclusion success (id registrado)
  - [ ] `select count(*) from supabase_migrations.schema_migrations where version='20261226110000'` → 1
  - [ ] `select count(*) from public.product_images where width_px=190 and cloudflare_image_id in (<36 ids da migration>)` → 0
  - [ ] MIGRATIONS_SYNC_LOG.md: `rg -n '20261226110000.*pendente' supabase/MIGRATIONS_SYNC_LOG.md` → 0 ocorrências na main
  - [ ] Fila recalculada: versões em supabase/migrations ausentes do ledger → 0 (ou lista das mergeadas após 25/12 registrada)
  - [ ] PR mergeada na main (PR de recibo gerada pelo workflow; a #5631 já está na main)
  - [ ] Deploy de produção confirmado (id/URL registrado): id da run do db-apply-migration.yml
  - [ ] Comportamento observado em produção: as 36 linhas com width_px = 500 (query do item 6)
  - [ ] Inventário atualizado: B-BD-01 → resolvido (E016); BD-065 → resolvido (E016)
- **Evidência a anexar:** Id da run, saída das queries antes/depois, link da PR de recibo mergeada.
- **Rollback:** supabase/rollbacks/20261226110000_rollback.sql (devolve os valores guardados em archive.foto_area_nome_antigo_20261221), aplicado como migration compensatória pela mesma esteira.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E017 — Aplicar a migration de acesso a tabelas (AUT-001 e AUT-073) e provar o efeito

- **Rastreio:** AUT-001, AUT-073; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 1 · depois de: E009, E016 · paralelizável com: E007, E008, E010 a E015, E020 a E026, E028, E029, E032 a E034, E036 a E038
- **Objetivo de negócio:** O fechamento passa a valer no sistema real, com prova.
- **Tipo:** banco-aplicacao · **Risco:** R3 · **Esforço:** P · **Aprovação humana:** sim
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Aplica a migration de E009 pelo workflow db-apply-migration.yml. Em AUT-001 resolve a parte de acesso; a ida para o cofre fica em E068 e E069. **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5753 (se for mergeada depois, desfaz parte do fechamento em outra tabela restrita).
- **Escopo — fazer:**
  1. Registrar o estado anterior das permissões das tabelas da lista (consulta somente leitura; saída guardada em privado).
  2. Pedir a aprovação do dono e mergear a PR de E009.
  3. Rodar o workflow db-apply-migration.yml com a versão.
  4. Repetir a consulta de E006 e abrir /admin/conexoes, o login e o catálogo público.
- **Escopo — NÃO fazer:** Não aplicar por MCP nem pelo painel; não aplicar junto com outra migration.
- **Arquivos/objetos esperados:** `.github/workflows/db-apply-migration.yml`; `supabase/MIGRATIONS_SYNC_LOG.md`; banco: tabelas da lista privada de E006
- **Checklist de conclusão:**
  - [ ] Estado anterior registrado (saída guardada em privado, data e hora no plano)
  - [ ] Aprovação humana registrada (quem/quando)
  - [ ] PR de E009 mergeada na main
  - [ ] Run do db-apply-migration.yml = success (id registrado)
  - [ ] `select version from supabase_migrations.schema_migrations where version = '<versão>'` → 1 linha
  - [ ] Consulta de E006 repetida: 0 diferenças para as tabelas da lista
  - [ ] Produção: /admin/conexoes lista as integrações com valor mascarado e o catálogo público abre sem login (captura ou status HTTP 200 registrado)
  - [ ] Inventário atualizado: AUT-073 → resolvido (E017); AUT-001 → parcial, falta o cofre (E069)
- **Evidência a anexar:** Id do run, versão no ledger, contagem antes/depois.
- **Rollback:** Arquivo de rollback da mesma versão, pelo mesmo workflow.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E018 — Aplicar a migration de permissões de execução e provar o efeito

- **Rastreio:** BD-002, BD-045, BD-064, BD-027, AUT-026, AUT-066, AUT-071, AUT-088; origem 11/10: A11:AQ-017, A06:DB-068
- **Onda / ordem:** Onda 1 · depois de: E010, E016 · paralelizável com: E007 a E009, E011 a E015, E020 a E026, E028, E029, E032 a E034, E036 a E038
- **Objetivo de negócio:** A correção de permissões passa a valer em produção, com recibo.
- **Tipo:** banco-aplicacao · **Risco:** R3 · **Esforço:** P · **Aprovação humana:** sim
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Aplica a migration da E010. O workflow sempre faz checkout da main (db-apply-migration.yml:81) e exige o campo approved_by (:105-114): a PR da migration precisa estar mergeada antes do disparo. **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5801 (se as 9 migrations dela forem aplicadas antes, respeitar a ordem de versão).
- **Escopo — fazer:**
  1. Com a aprovação do dono registrada, mergear a PR da E010.
  2. Disparar db-apply-migration.yml com a versão e approved_by.
  3. Repetir as queries de E006 para as funções da lista e conferir que o papel cortado não executa mais.
  4. Conferir, por 24 h, que nenhuma tela ou rotina passou a falhar por permissão negada (logs do Postgres/edge).
- **Escopo — NÃO fazer:** Não aplicar por MCP/painel; não aplicar junto de outra versão; não ampliar a lista na hora.
- **Arquivos/objetos esperados:** `.github/workflows/db-apply-migration.yml`; `supabase/MIGRATIONS_SYNC_LOG.md`; banco: funções da lista privada de E006
- **Checklist de conclusão:**
  - [ ] Estado anterior/backup registrado: saída de has_function_privilege para cada função da lista antes da aplicação
  - [ ] Aprovação humana registrada (quem/quando)
  - [ ] PR mergeada na main
  - [ ] Deploy de produção confirmado (id/URL registrado): run do db-apply-migration.yml com conclusion success
  - [ ] `select count(*) from supabase_migrations.schema_migrations where version='<nova>'` → 1 e recibo em MIGRATIONS_SYNC_LOG.md
  - [ ] Query de E006 para as funções da lista → 0 funções executáveis pelo papel cortado
  - [ ] Logs de 24 h: 0 erros 'permission denied for function' atribuíveis às funções da lista
  - [ ] Inventário atualizado: BD-002, BD-045, BD-064, BD-027, AUT-026, AUT-066, AUT-071 e AUT-088 → resolvido (E018)
- **Evidência a anexar:** Id da run, recibo, saída das queries antes/depois.
- **Rollback:** Arquivo de rollback da E010, aplicado como migration compensatória pela mesma esteira.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E019 — Aplicar o fechamento das funções internas (BD-026) e provar em produção

- **Rastreio:** BD-026; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 1 · depois de: E003, E011, E016 · paralelizável com: E007 a E010, E013 a E015, E020 a E024, E026, E028, E029, E032 a E034, E036 a E038
- **Objetivo de negócio:** O fechamento das funções internas passa a valer em produção, com recibo.
- **Tipo:** banco-aplicacao · **Risco:** R3 · **Esforço:** P · **Aprovação humana:** sim
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Aplica a migration da E011. O workflow sempre faz checkout da main (db-apply-migration.yml:81) e exige o campo approved_by (:105-114): a PR da migration precisa estar mergeada antes do disparo.
- **Escopo — fazer:**
  1. Com a aprovação do dono registrada, mergear a PR da E011 e disparar db-apply-migration.yml com a versão e approved_by.
  2. Repetir a medição de E006 para a lista do anexo privado.
  3. Acompanhar 24 h de logs por erro de permissão.
- **Escopo — NÃO fazer:** Não aplicar por MCP/painel; não ampliar a lista na hora da aplicação.
- **Arquivos/objetos esperados:** `.github/workflows/db-apply-migration.yml`; `supabase/MIGRATIONS_SYNC_LOG.md`; banco: funções de public listadas no anexo privado (ACL), supabase_migrations.schema_migrations
- **Checklist de conclusão:**
  - [ ] Estado anterior/backup registrado: has_function_privilege de cada função da lista antes da aplicação
  - [ ] Aprovação humana registrada (quem/quando)
  - [ ] PR mergeada na main
  - [ ] Deploy de produção confirmado (id/URL registrado): run do db-apply-migration.yml com conclusion success
  - [ ] Versão presente no ledger (query → 1) e recibo em MIGRATIONS_SYNC_LOG.md
  - [ ] Medição de E006 para a lista do anexo → 0 funções executáveis pelo papel cortado
  - [ ] Comportamento observado em produção: 0 erros 'permission denied for function' em 24 h de logs para telas e rotinas agendadas
  - [ ] Inventário atualizado: BD-026 → resolvido (E019)
- **Evidência a anexar:** Id da run, recibo, saída da medição antes/depois.
- **Rollback:** Arquivo de rollback da E011, aplicado como migration compensatória pela mesma esteira.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E020 — Concluir a PR #5528: bateria SQL do Kit Maker e mais 9 suítes de banco no Gate 2.5

- **Rastreio:** B-TST-02, TST-002; origem 11/10: A09:PC-100
- **Onda / ordem:** Onda 1 · depois de: E004 · paralelizável com: E006, E008 a E011, E013 a E019, E023 a E033, E036
- **Objetivo de negócio:** A prova de que o orçamento de kit não duplica e de que um vendedor não lê o kit do outro passa a rodar em toda PR, em vez de existir só no papel.
- **Tipo:** ci-workflow · **Risco:** R3 · **Esforço:** P · **Aprovação humana:** sim
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Anexo B l.257 (B-TST-02) e _p1-revalidado l.1277-1284: as suítes de tests/sql contra PostgreSQL descartável existem e nenhum workflow as executa. No HEAD, deploy-gates.yml:608-620 roda só quote-rpc, device-trust e depara-categoria. A PR #5528 (aberta desde 16/12) acrescenta 10 passos ao job do Gate 2.5 e 3 scripts npm. No último run dela (job 159283588510, 24/12): kit-quote, kit-fit-parity, quote-comments, spot-customization-ingest e custom-kits-rls (79/79) passaram; quote-status-transitions falhou com 'FAIL forbidden approved -> cancelled' e 'FAIL forbidden approved -> draft'; as 4 suítes seguintes ficaram skipped. O job levou 1m32s (limite `timeout-minutes: 10` em :577). **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5528 (é a PR a concluir); #5591 (mesmo arquivo; combinar ordem de merge); #5667 (mesmo arquivo); #5775 (mesmo arquivo); #5777 (mesmo arquivo); #5793 (mesmo arquivo); #5807 (acrescenta tests/sql/webhook-outbox, fora da lista da #5528).
- **Escopo — fazer:**
  1. Atualizar a PR #5528 com a main e reler o Gate 2.5.
  2. Se quote-status-transitions continuar falhando: registrar os 2 casos com a matriz esperada (src/lib/quote-status-config.ts) e a aplicada, e registrar o achado em "Achados fora de escopo" — é divergência de regra de status, não de CI.
  3. Enquanto a divergência não for resolvida pelo grupo dono, manter na PR as 9 suítes verdes e deixar o passo de quote-status-transitions fora, com comentário citando a etapa que o reintroduz.
  4. Conferir o tempo total do job contra o limite de 10 minutos.
  5. Levar a PR ao dono (regra 7 do Git: workflow fica aberto para aprovação).
- **Escopo — NÃO fazer:** Não alterar fixture nem asserção para 'passar'. Não reescrever os runners. Não incluir a bateria da revista (é E105). Não abrir segunda PR mexendo no Gate 2.5 enquanto a #5528 estiver aberta.
- **Arquivos/objetos esperados:** `.github/workflows/deploy-gates.yml`; `package.json`; `tests/sql/kit-quote/run-tests.py`; `tests/sql/custom-kits-rls/run-tests.py`; `tests/sql/quote-status-transitions/run-tests.py`; `src/lib/quote-status-config.ts`; banco: função public.create_kit_quote_transactional (exercitada em banco descartável), policies de public.custom_kits (idem)
- **Checklist de conclusão:**
  - [ ] Reconfirmar no HEAD: `grep -c 'test:kit-quote:postgres' .github/workflows/deploy-gates.yml` → se já for ≥ 1, fechar como 'resolvido por terceiros'.
  - [ ] `npx --yes actionlint .github/workflows/deploy-gates.yml` → exit 0 no head da PR.
  - [ ] Job 'Gate 2.5 - PostgreSQL Transactional Integrity' = success no head da PR, com os passos 'Validate kit quote transactional RPC' e 'Validate custom kits RLS' = success (id do job registrado) e duração < 10 min.
  - [ ] Se um passo foi retirado: achado registrado para o grupo de orçamentos com os 2 casos e o id do job que falhou.
  - [ ] Aprovação humana registrada (quem/quando).
  - [ ] PR mergeada na main.
  - [ ] Deploy de produção confirmado ou registrado como ignorado pelo porteiro (id do deployment).
  - [ ] Run push-main do Deploy Gates após o merge: Gate 2.5 = success com os passos novos executados.
  - [ ] Inventário atualizado: B-TST-02 → resolvido (E020)
  - [ ] Inventário atualizado: TST-002 → resolvido (E020)
- **Evidência a anexar:** Link da PR, id do job do Gate 2.5 (PR e push-main), saída do actionlint.
- **Rollback:** Reverter o commit: o Gate 2.5 volta a rodar 3 suítes; nada em produção muda.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E021 — Concluir a PR #5667: um Gate 3 por vez na conta de teste, para o login E2E parar de se derrubar

- **Rastreio:** CI-016; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 1 · depois de: E004 · paralelizável com: E006 a E019, E023 a E036
- **Objetivo de negócio:** O teste de tela obrigatório deixa de reprovar PRs boas por dois robôs entrarem com o mesmo usuário ao mesmo tempo.
- **Tipo:** ci-workflow · **Risco:** R3 · **Esforço:** P · **Aprovação humana:** sim
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Anexo A l.180 (CI-016, usuário E2E de CI; evidência omitida) — o catálogo pede 'workflows E2E com runs verdes'. A PR #5667 (aberta desde 23/12, Gate Final verde no head 1b6c58fb) documenta que N PRs rodavam N logins simultâneos com o mesmo usuário e o segundo revogava a sessão do primeiro (runs 51280462406 e 51280562313, erro 403 no storageState); ela põe `concurrency` de grupo único no job e2e-smoke. A #5591 também muda concurrency no mesmo arquivo (por job) e está com o Gate 1 vermelho. **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5667 (é a PR a concluir); #5591 (muda concurrency no mesmo arquivo; não mergear as duas sem conferir a soma); #5636 (retry de login em e2e/helpers/auth.ts); #5741 (isola o registro de login em e2e/helpers/auth.ts).
- **Escopo — fazer:**
  1. Reler o diff da #5667 contra a main atual e conferir que o grupo `e2e-smoke-shared-account` não é cancelado (`cancel-in-progress: false`).
  2. Conferir a sobreposição com a #5591 e registrar a ordem de merge recomendada ao dono (a #5667 é menor e está verde).
  3. Levar ao dono para aprovação e merge.
  4. Depois do merge, acompanhar 5 runs consecutivos do Gate 3 em PRs diferentes.
- **Escopo — NÃO fazer:** Não mudar o `concurrency` do workflow inteiro. Não trocar o usuário E2E. Não mergear sem o dono (regra 7).
- **Arquivos/objetos esperados:** `.github/workflows/deploy-gates.yml`
- **Checklist de conclusão:**
  - [ ] Reconfirmar no HEAD: `grep -n 'e2e-smoke-shared-account' .github/workflows/deploy-gates.yml` → se já existir, fechar como 'resolvido por terceiros'.
  - [ ] `npx --yes actionlint .github/workflows/deploy-gates.yml` → exit 0.
  - [ ] `node scripts/check-workflow-contracts.mjs --gate` → exit 0 no head da PR.
  - [ ] Aprovação humana registrada (quem/quando).
  - [ ] PR mergeada na main.
  - [ ] Deploy de produção confirmado ou registrado como ignorado pelo porteiro (id do deployment).
  - [ ] 5 runs seguidos do job 'Gate 3 - E2E Smoke' em PRs distintas, criados depois do merge, sem o erro 'access_token do storageState não é aceito' (ids registrados).
  - [ ] Resultado anotado no inventário: CI-016 → parte de concorrência fechada (E021); item segue aberto até E022.
  - [ ] Inventário atualizado: CI-016 → parcial (E021); o fechamento depende de E022, E143
- **Evidência a anexar:** Link da PR, saída do actionlint e ids dos 5 runs.
- **Rollback:** Reverter o commit: o Gate 3 volta a rodar em paralelo entre PRs.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E022 — Emitir o recibo da capacidade de testes: usuário E2E entra e as três suítes P0 rodam verdes em workflow ativo

- **Rastreio:** CI-016; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 1 · depois de: E020, E021 · paralelizável com: E006 a E019, E023 a E036
- **Objetivo de negócio:** As outras etapas passam a poder exigir 'teste P0 verde' como condição de pronto, com prova de que o robô realmente executa.
- **Tipo:** verificacao · **Risco:** R0 · **Esforço:** P · **Aprovação humana:** não
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Estado em 25/12: (1) tests/p0 roda em p0-suites.yml:50 e está verde; (2) e2e/flows/p0 roda em p0-suites.yml:76 e nightly-full.yml:145 — o agendado do p0-suites falhou de 14/12 a 24/12 e ficou verde pela 1ª vez em 25/12 (run 51723687171); (3) a bateria SQL do Kit Maker ainda não roda (depende de E020); (4) o usuário E2E padrão autentica (Gate 3 verde na main; e2e-critical-flows success em cdadf5b6). O workflow P0 Suites não entra no Gate Final: PR com P0 vermelho pode ser mergeada (a #5807 está assim). **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5724 (altera p0-suites.yml (para de empilhar runs) e ci.yml; conferir antes de ler os runs).
- **Escopo — fazer:**
  1. Ler os 3 runs agendados mais recentes do p0-suites e os 3 runs push-main mais recentes do Deploy Gates.
  2. Conferir no log do Gate 2.5 da main que o passo do kit-quote executou.
  3. Registrar no plano o recibo com os ids e dizer explicitamente o que a capacidade NÃO cobre: papel de administrador de teste (D40), specs de escrita (D01) e bloqueio de merge por P0 vermelho.
  4. Se algum dos três estiver vermelho, não emitir o recibo: abrir a causa como achado e apontar a etapa dona.
- **Escopo — NÃO fazer:** Não alterar workflow nem teste nesta etapa. Não tornar o P0 Suites obrigatório sem decisão do dono.
- **Arquivos/objetos esperados:** `.github/workflows/p0-suites.yml`; `.github/workflows/deploy-gates.yml`; `.github/workflows/nightly-full.yml`
- **Checklist de conclusão:**
  - [ ] `gh api 'repos/adm01-debug/Promo_Gifts_V4/actions/workflows/p0-suites.yml/runs?event=schedule&per_page=3'` → 3 runs com `conclusion: success` (ids registrados).
  - [ ] Nos 3 runs: jobs 'P0 — vitest (edge, RLS, webhooks)' e 'P0 — Playwright (fluxos críticos)' = success.
  - [ ] `gh api 'repos/adm01-debug/Promo_Gifts_V4/actions/workflows/deploy-gates.yml/runs?branch=main&event=push&per_page=3'` → nos 3, job 'Gate 3 - E2E Smoke' = success.
  - [ ] No run push-main mais recente: passo 'Validate kit quote transactional RPC on isolated PG17' do Gate 2.5 = success.
  - [ ] Recibo escrito no plano com os 7 ids de run e a lista do que fica fora da capacidade.
  - [ ] Resultado registrado no plano + decisão de fluxo (seguir para as etapas que dependem de E022 / devolver à etapa dona se algum item falhar)
  - [ ] Inventário atualizado: CI-016 → parcial: usuário padrão e runs verdes comprovados (E022); o papel de administrador segue em E143
- **Evidência a anexar:** Ids dos runs e o texto do recibo.
- **Rollback:** Não se aplica (somente leitura).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E023 — Conferir que a chave de serviço antiga do banco não vale mais e registrar o recibo

- **Rastreio:** AUT-003, AUT-006, AUT-018, AUT-020, AUT-044; origem 11/10: A05:MK-008, A07:IN-072, A08:CI-070, A08:CI-073, A08:CI-074, A11:AQ-013, A11:AQ-050
- **Onda / ordem:** Onda 1 · depois de: E002, E003 · paralelizável com: E006 a E013, E015 a E022, E025 a E038
- **Objetivo de negócio:** O dono tem prova de que nenhuma cópia antiga da chave abre o banco.
- **Tipo:** verificacao · **Risco:** R0 · **Esforço:** M · **Aprovação humana:** não
- **Decisão pendente:** D05
- **Contexto mínimo:** Cinco itens da auditoria pedem a mesma prova, de três origens (histórico do Git, projeto legado e scripts/kit-enrichment). As issues #2261 e #4242 foram fechadas sem recibo e o registro de rotações do banco (secret_rotation_log) está vazio no retrato. A PR #5774 (rascunho, 24/12) descreve como migrar para o formato novo e desligar as antigas de uma vez. A chave de IA de AUT-044 é medida em E044. **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5774 (roteiro da migração de formato das chaves; é o caminho recomendado em D05).
- **Escopo — fazer:**
  1. Receber do dono o recibo: o que foi trocado ou desligado, quando e por quem.
  2. Com o anexo privado, conferir se cada origem está coberta pelo recibo.
  3. Conferir com o anexo o que são as "propostas 4 a 7" (AUT-003 e AUT-020) e marcar, uma a uma, se já estão no ledger.
  4. Rodar as provas de fora (abaixo), sem nunca manusear a chave de serviço.
  5. Escrever o recibo em docs/SECURITY.md, só com nome, data e responsável.
- **Escopo — NÃO fazer:** Não pedir, colar, testar nem gravar valor de chave; não desligar nada; não escrever onde a chave apareceu.
- **Arquivos/objetos esperados:** `docs/SECURITY.md`; `docs/runbooks/SECRETS_ROTATION.md`; banco: public.secret_rotation_log, cron.job
- **Checklist de conclusão:**
  - [ ] Recibo do dono recebido com data e responsável para cada uma das 3 origens
  - [ ] Se a opção foi desligar as chaves antigas: chamada a /rest/v1/ com a chave PÚBLICA antiga (a que já está no código do site) → HTTP 401
  - [ ] `select count(*) from cron.job where active and command like '%eyJ%'` → 0
  - [ ] Primeira execução depois da troca com sucesso para db-apply-migration.yml, deploy-edge-functions.yml e uma edge agendada (ids registrados)
  - [ ] Propostas 4 a 7: tabela com 4 linhas, cada uma "no ledger (versão)" ou "falta"
  - [ ] Resultado registrado no plano + decisão de fluxo (tudo coberto → fechar os 5 itens; alguma origem fora do recibo → volta para D05; proposta faltando → nova etapa de banco)
  - [ ] Inventário atualizado: AUT-003, AUT-006, AUT-018, AUT-020 → resolvido (E023); AUT-044 → resolvido (E023 + E044)
- **Evidência a anexar:** Recibo em docs/SECURITY.md, status HTTP e ids das execuções.
- **Rollback:** Não se aplica (somente leitura; o recibo é reversível por PR).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E024 — Conferir a troca das credenciais de Asia, Só Marcas, Cloudflare e Higgsfield e que as rotinas continuam rodando

- **Rastreio:** AUT-013, AUT-014, AUT-024, AUT-045; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 1 · depois de: E002, E003 · paralelizável com: E006 a E022, E025 a E038
- **Objetivo de negócio:** Fornecedor e imagem continuam funcionando com credencial nova, e a antiga deixa de valer.
- **Tipo:** verificacao · **Risco:** R0 · **Esforço:** M · **Aprovação humana:** não
- **Decisão pendente:** D05
- **Contexto mínimo:** Quatro credenciais guardadas no próprio banco, então a prova é a mesma: data de atualização posterior ao recibo e rotina seguinte com sucesso. Asia e Só Marcas estão no cofre desde 13/12 (20261213140500). Dois dos itens também pedem tirar o valor de documento: conferir com o anexo privado.
- **Escopo — fazer:**
  1. Receber o recibo do dono por credencial.
  2. Ler só nome e data de atualização das entradas correspondentes (nunca o valor).
  3. Conferir a primeira execução das rotinas que usam cada credencial depois da troca.
  4. Com o anexo privado, confirmar se ainda há valor em documento no HEAD; se houver, abrir PR de remoção sem citar o local no título.
- **Escopo — NÃO fazer:** Não ler o valor do cofre; não chamar o fornecedor com a credencial antiga; não reescrever o histórico do Git.
- **Arquivos/objetos esperados:** `docs/SECURITY.md`; banco: vault.secrets (só name e updated_at), public.mcp_kv (só data), cron.job_run_details
- **Checklist de conclusão:**
  - [ ] Recibo do dono recebido para as 4 credenciais (data e responsável)
  - [ ] `select name, updated_at from vault.secrets` → updated_at posterior ao recibo nas entradas de Asia, Só Marcas e Cloudflare
  - [ ] Data de atualização da entrada da Higgsfield em public.mcp_kv posterior a 2026-06-16 e ao recibo (⚠ confirmar o nome da coluna de data)
  - [ ] cron.job_run_details: primeira execução depois da troca com status succeeded em 1 rotina da Asia, 1 da Só Marcas e 1 de imagens
  - [ ] Conferência do anexo: 0 valores restantes em arquivo versionado no HEAD, ou link da PR de remoção
  - [ ] Resultado registrado no plano + decisão de fluxo (4 confirmadas → fechar; alguma sem recibo → volta para D05)
  - [ ] Inventário atualizado: AUT-013, AUT-014, AUT-024, AUT-045 → resolvido (E024)
- **Evidência a anexar:** Tabela credencial × data × execução seguinte.
- **Rollback:** Não se aplica (somente leitura).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E025 — Dar parecer sobre as duas PRs abertas da arte por dono (#5747 × #5751) antes de qualquer merge

- **Rastreio:** KIT-044, B-KIT-02, AUT-055; origem 11/10: A03:KM2-123
- **Onda / ordem:** Onda 1 · depois de: E002 · paralelizável com: E006 a E008, E010 a E015, E017, E018, E020 a E024, E027 a E029, E032 a E034, E036 a E038
- **Objetivo de negócio:** A arte que o cliente envia para personalizar o kit fica visível só para quem deve, e o dono recebe uma recomendação única em vez de duas PRs concorrentes.
- **Tipo:** verificacao · **Risco:** R0 · **Esforço:** P · **Aprovação humana:** não
- **Decisão pendente:** D09
- **Contexto mínimo:** A auditoria omite a evidência (anexo A l.307; anexo B l.175-177). Em 25/12 a correção não está na main: a version 20261221140000 não consta em `migrations.md` do retrato. Quatro PRs trataram o assunto: #5640 e #5672 foram fechadas sem merge em 24/12; seguem abertas a #5747 (6 arquivos: `supabase/functions/secure-upload/index.ts` +9/-2, a migration, 2 testes, SYNC LOG e `docs/coordenacao/conflitos-semanticos.md`; mergeable_state=dirty) e a #5751 (4 arquivos: a migration, 2 testes e conflitos-semanticos.md, sem a mudança da edge; mergeable_state=behind). As duas usam a mesma version. O retrato lista objetos de storage só em art-files (3) e mockup-assets (4): o bucket da arte de personalização parece vazio ⚠ confirmar na execução. bloqueada_por_anexo_privado=false porque o parecer usa só fonte pública; a conferência de cobertura com o anexo privado é da E030. **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5747 (Traz a correção completa (edge secure-upload + migration + testes); em conflito com a main.); #5751 (Mesma migration e testes, sem a mudança da edge; atrás da main.).
- **Escopo — fazer:**
  1. Reler estado, arquivos e checks das PRs #5747 e #5751 (gh, só leitura).
  2. Comparar o arquivo de migration das duas PRs e registrar se são idênticos.
  3. Ler no log dos checks da #5751 se o teste `index.path-por-dono.test.ts` passa sem a mudança da edge.
  4. Contar os objetos do bucket da arte de personalização (SQL de leitura) para saber se há arte antiga a migrar.
  5. Registrar o parecer (qual PR segue, ordem edge → migration, existência de arte antiga) e levar ao dono em D09.
- **Escopo — NÃO fazer:** Não fazer merge, rebase, push nem fechar PR; não aplicar migration; não escrever em arquivo, PR ou issue como a falha funciona.
- **Arquivos/objetos esperados:** `supabase/functions/secure-upload/index.ts`; `supabase/migrations/20261221140000_personalization_images_leitura_por_dono.sql` ⚠ confirmar; `docs/coordenacao/conflitos-semanticos.md`; banco: storage.objects (bucket personalization-images), supabase_migrations.schema_migrations
- **Checklist de conclusão:**
  - [ ] Reconfirmar no HEAD: `ls supabase/migrations | grep -c 20261221140000` → 0 (se 1, a correção entrou na main: fechar esta etapa com o sha e seguir para E031).
  - [ ] `gh pr view 5747 --repo adm01-debug/Promo_Gifts_V4 --json state,mergeStateStatus,statusCheckRollup` e o mesmo para 5751 → saídas anexadas ao plano.
  - [ ] `gh api repos/adm01-debug/Promo_Gifts_V4/pulls/5747/files --jq '.[]|select(.filename|test("20261221140000"))|.sha'` = mesmo comando para 5751 (sha igual → migration idêntica; se diferente, registrar).
  - [ ] SQL (leitura): `SELECT count(*) FROM storage.objects WHERE bucket_id = 'personalization-images';` → número registrado.
  - [ ] Parecer registrado no plano com: PR recomendada, ordem de publicação e se há arte antiga.
  - [ ] Resultado registrado no plano + decisão de fluxo (seguir para E030 / fechar item).
  - [ ] Inventário atualizado: KIT-044, B-KIT-02, AUT-055 → parcial (E025); o fechamento depende de E030, E031
- **Evidência a anexar:** Parecer com as saídas dos 4 comandos e a recomendação enviada ao dono.
- **Rollback:** Não se aplica (somente leitura).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E026 — Concluir a PR #5816 (que substituiu a #5561): trava do segundo fator no servidor para supervisor ou acima

- **Rastreio:** AUT-002; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 1 · depois de: E003 · paralelizável com: E006 a E008, E010, E013 a E015, E017 a E024, E029, E033, E035 a E038
- **Objetivo de negócio:** Quem administra o sistema só mexe em dado sensível depois de confirmar o código do celular.
- **Tipo:** banco-migration · **Risco:** R3 · **Esforço:** G · **Aprovação humana:** sim
- **Decisão pendente:** D04
- **Contexto mínimo:** A #5561 foi fechada em 25/12 e o conteúdo dela está na PR #5816 (tela de pendências, rota /admin/mfa-pendencias e migration). Três pontos a conferir antes de aprovar: (1) a versão 20261226090000 já está no ledger com outro conteúdo (indice_hash_das_fotos_volta) e precisa ser renumerada; (2) criar função, lista de exceções e lista de pendentes não fecha o item se nenhuma regra de acesso chamar a função; (3) docs/coordenacao/conflitos-semanticos.md l.109 pede leitura restrita da lista de pendentes. **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5816 (é a PR desta etapa; pertence a outra sessão); #5805 (registro do conflito entre as PRs de segundo fator; mesmo arquivo de documentação). A #5816 substituiu a #5561 em 25/12. Estado conferido em 25/12: #5561 fechada sem merge.
- **Escopo — fazer:**
  1. Combinar com o autor da #5816: ou ele ajusta a branch, ou abre-se PR nova citando a #5816 (nunca escrever na branch alheia).
  2. Renumerar para uma versão livre e maior que a última do ledger.
  3. Conferir com a decisão do dono e o anexo privado quais papéis e quais tabelas entram na trava.
  4. Aplicar a função às regras de escrita das tabelas administrativas citadas no catálogo (user_roles, admin_audit_log e as demais do anexo).
  5. Restringir a lista de pendentes conforme o registro de conflito e provar que a tela MfaPendenciasPage da PR lê o que precisa.
  6. Gravar na tabela de exceções a data-limite do prazo decidido pelo dono.
- **Escopo — NÃO fazer:** Não ligar trava sem lista de exceções; não incluir vendedores (parte (B) de D04); não mudar a tela de cadastro do segundo fator; não mexer nas edges (E028).
- **Arquivos/objetos esperados:** `supabase/migrations/`; `src/components/layout/AdminRoute.tsx`; `src/pages/admin/MfaPendenciasPage.tsx` ⚠ confirmar; `docs/coordenacao/conflitos-semanticos.md`; banco: public.user_roles, public.admin_audit_log, função e tabela de exceções criadas pela PR
- **Checklist de conclusão:**
  - [ ] Versão da migration não existe no ledger: `select version from supabase_migrations.schema_migrations where version = '<versão>'` → 0 linhas
  - [ ] Ensaio em Postgres descartável com a tabela de cenários da PR (administrador com e sem código, exceção, vendedor, visitante) → todos com o resultado esperado
  - [ ] `rg -c "require_mfa_for_role" <arquivo da migration>` → maior que o número de linhas que só definem a função (ao menos 1 regra por tabela decidida)
  - [ ] Lista de pendentes não é legível por conta de vendedor no ensaio → 0 linhas ou erro de permissão
  - [ ] Arquivo de rollback devolve as regras anteriores no ensaio
  - [ ] "Gate Final - Deploy Ready" = success na PR; PR aberta para o dono e link registrado para E027
  - [ ] Aprovação humana registrada (quem/quando) antes de qualquer merge ou aplicação; sem ela, a PR fica aberta
  - [ ] Inventário atualizado: AUT-002 → parcial (E026); o fechamento depende de E027, E028
- **Evidência a anexar:** Link da PR e saída do ensaio.
- **Rollback:** Fechar a PR; nada foi aplicado.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E027 — Aplicar a trava do segundo fator e conferir que ninguém ficou trancado

- **Rastreio:** AUT-002; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 1 · depois de: E016, E026 · paralelizável com: E006 a E015, E020 a E025, E029, E032 a E034, E036 a E038
- **Objetivo de negócio:** A proteção passa a valer sem derrubar quem administra o sistema.
- **Tipo:** banco-aplicacao · **Risco:** R3 · **Esforço:** M · **Aprovação humana:** sim
- **Decisão pendente:** D04
- **Contexto mínimo:** A migration semeia as exceções com quem falta; o prazo vem de D04. **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5816 (origem da migration). A #5816 substituiu a #5561 em 25/12.
- **Escopo — fazer:**
  1. Registrar quem é supervisor ou acima e quem já tem o código (contagem no plano, nomes em privado).
  2. Pedir aprovação do dono, mergear a PR de E026 e aplicar pelo workflow.
  3. Avisar as pessoas pendentes com a data-limite.
  4. Na data-limite, conferir a lista de pendentes e registrar.
- **Escopo — NÃO fazer:** Não apagar exceção de ninguém antes do prazo; não aplicar em horário comercial de pico.
- **Arquivos/objetos esperados:** `.github/workflows/db-apply-migration.yml`; `supabase/MIGRATIONS_SYNC_LOG.md`; banco: lista de exceções e de pendentes criadas pela migration
- **Checklist de conclusão:**
  - [ ] Contagem anterior registrada: pessoas com papel de supervisor ou acima e quantas com fator verificado
  - [ ] Aprovação humana registrada (quem/quando)
  - [ ] PR de E026 mergeada na main
  - [ ] Run do db-apply-migration.yml = success (id registrado) e versão no ledger
  - [ ] `select count(*) from pg_policies where coalesce(qual,'')||coalesce(with_check,'') ilike '%require_mfa_for_role%'` → número de regras previsto na PR (maior que 0)
  - [ ] Produção: conta administrativa com o código confirmado grava uma alteração de teste reversível; a mesma conta sem o código recebe recusa do servidor (403/42501 registrado)
  - [ ] Na data-limite: lista de pendentes = 0 ou exceções prorrogadas por escrito pelo dono
  - [ ] Inventário atualizado: AUT-002 → parcial até E028
- **Evidência a anexar:** Id do run, contagens antes/depois, resposta 403/42501.
- **Rollback:** Rollback da versão pelo mesmo workflow; como alívio imediato, incluir a pessoa na lista de exceções.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E028 — Exigir o segundo fator nas funções de servidor usadas por supervisor ou acima

- **Rastreio:** AUT-002; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 1 · depois de: E003, E014, E027 · paralelizável com: E006 a E012, E015, E017 a E025, E029 a E038
- **Objetivo de negócio:** As ações administrativas feitas por função de servidor seguem a mesma regra do banco.
- **Tipo:** codigo-edge · **Risco:** R3 · **Esforço:** M · **Aprovação humana:** sim
- **Decisão pendente:** D04
- **Contexto mínimo:** Segunda metade do que o catálogo pede em AUT-002: 'tornar requireAal2 padrão nos endpoints de supervisor+'. O alcance atual, função por função, sai da primeira tarefa desta etapa e vai ao dono em privado. O helper já existe em _shared/authorize.ts. **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5730 (altera manage-users e outras 5 edges de login); #5701 (altera log-login-attempt).
- **Escopo — fazer:**
  1. Listar as edges cujo papel mínimo é supervisor ou acima a partir de _shared/edge-authz-manifest.ts.
  2. Marcar, com o anexo privado, quais são chamadas por rotina automática (ficam de fora) e quais por pessoa.
  3. Ligar requireAal2 nas chamadas por pessoa, respeitando a mesma lista de exceções de E027.
  4. Acrescentar ao teste de inventário de autorização a regra "papel de supervisor ou acima exige requireAal2 ou justificativa".
  5. Publicar pela esteira oficial.
- **Escopo — NÃO fazer:** Não mexer em edge pública nem de rotina; não duplicar a regra de exceção; não alterar as que já tratam o assunto.
- **Arquivos/objetos esperados:** `supabase/functions/_shared/authorize.ts`; `supabase/functions/_shared/edge-authz-manifest.ts`; `tests/security/edge-authz-inventory.test.ts`
- **Checklist de conclusão:**
  - [ ] `npx vitest run tests/security/edge-authz-inventory.test.ts` → 0 falhas, com a regra nova incluída
  - [ ] Lista "edge × exige segundo fator × motivo se não" entregue ao dono em privado, 0 linhas sem classificação
  - [ ] Aprovação humana registrada (quem/quando)
  - [ ] PR mergeada na main
  - [ ] Run do deploy-edge-functions.yml = success para cada edge alterada (id registrado)
  - [ ] Produção: chamada a uma das edges alteradas com sessão sem o segundo fator → HTTP 403; com o segundo fator → HTTP 200
  - [ ] Inventário atualizado: AUT-002 → resolvido (E028)
- **Evidência a anexar:** Link da PR, id do deploy, status 403 e 200.
- **Rollback:** Reverter a PR e publicar de novo pela esteira.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E029 — Apagar os artefatos antigos dos testes de tela e provar que as senhas de teste foram trocadas

- **Rastreio:** AUT-011, AX-17; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 1 · depois de: E002 · paralelizável com: E006 a E028, E030 a E038
- **Objetivo de negócio:** Nada antigo guardado no GitHub serve mais para entrar no sistema.
- **Tipo:** dados · **Risco:** R3 · **Esforço:** P · **Aprovação humana:** sim
- **Decisão pendente:** D05
- **Contexto mínimo:** A parte de código já está na main (PR #4421, de 04/12: playwright.config.ts:83-85 desliga trace e vídeo no CI, com teste de guarda). Faltam a troca das senhas pelo dono e a limpeza dos artefatos gerados antes. Ordem obrigatória: trocar a senha primeiro. **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5667 (mexe no login E2E do Gate 3; a execução verde depende dele). Estado conferido em 25/12: #4421 mergeada.
- **Escopo — fazer:**
  1. Receber o recibo da troca das senhas E2E (dono).
  2. Listar os artefatos de testes de tela criados antes do merge da #4421 e guardar só a contagem.
  3. Pedir aprovação e apagar esses artefatos pela API do GitHub, em lote, com registro dos ids.
  4. Repetir a listagem.
- **Escopo — NÃO fazer:** Não baixar nem abrir artefato; não apagar artefato de outro tipo (relatórios, recibos de migration, SBOM); não religar trace no CI.
- **Arquivos/objetos esperados:** `playwright.config.ts`; `tests/config/playwright-trace-secrets.test.ts`
- **Checklist de conclusão:**
  - [ ] Recibo do dono com a data da troca das senhas E2E
  - [ ] `npx vitest run tests/config/playwright-trace-secrets.test.ts` → 0 falhas
  - [ ] Contagem anterior de artefatos no recorte registrada
  - [ ] Aprovação humana registrada (quem/quando)
  - [ ] `gh api "repos/adm01-debug/Promo_Gifts_V4/actions/artifacts" --paginate` filtrado por nome de teste de tela e criação anterior ao merge da #4421 → 0
  - [ ] Login E2E verde com a senha nova em 1 execução do deploy-gates.yml (id registrado)
  - [ ] Inventário atualizado: AUT-011 e AX-17 → resolvido (E029)
- **Evidência a anexar:** Contagem antes/depois, id da execução verde.
- **Rollback:** Artefato apagado não volta; não há perda de negócio (são relatórios de teste vencidos).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E030 — Deixar uma única PR da arte por dono atualizada com a main (edge + migration + testes), verde e aberta para o dono

- **Rastreio:** KIT-044, B-KIT-02, AUT-055; origem 11/10: A03:KM2-123
- **Onda / ordem:** Onda 1 · depois de: E003, E025 · paralelizável com: E006 a E008, E010 a E015, E020 a E024, E028, E029, E032 a E034, E036 a E038
- **Objetivo de negócio:** A correção de privacidade da arte do cliente sai de duas PRs paradas e fica pronta para um único 'sim' do dono.
- **Tipo:** codigo-edge · **Risco:** R3 · **Esforço:** P · **Aprovação humana:** sim
- **Decisão pendente:** D09
- **Contexto mínimo:** Parte do parecer da E025. A #5747 (branch `fix/arte-por-dono-completo-261224-0600`) já contém edge + migration + testes + linha no SYNC LOG e está em conflito com a main; a #5751 não tem a edge. O corpo da #5747 registra que a edge precisa estar publicada antes da migration e que arte antiga, se existir, precisa de migração de caminho ⚠ confirmar na execução. A migration mexe em policy de storage: é R3 e a PR fica aberta para o dono. **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5747 (Traz a correção completa (edge secure-upload + migration + testes); em conflito com a main.); #5751 (Mesma migration e testes, sem a mudança da edge; atrás da main.).
- **Escopo — fazer:**
  1. Com a resposta de D09 (ou, sem resposta, pela opção recomendada): atualizar a branch da #5747 com a main resolvendo o conflito, ou abrir PR nova com o mesmo conteúdo a partir da main.
  2. Conferir com o anexo privado que edge e migration cobrem toda a evidência; ajustar se faltar.
  3. Manter a version 20261221140000 só se não colidir com outra migration da main ou de PR aberta; senão renumerar conforme `docs/agentes/banco-migrations.md`.
  4. Garantir na PR o bloco de rollback da migration e, se a E025 achou arte antiga, o plano de migração de caminho (sem executá-lo).
  5. Deixar a PR verde e aberta; comentar nela qual PR ficou duplicada, para o dono fechar.
- **Escopo — NÃO fazer:** Não fazer merge; não aplicar a migration; não publicar a edge fora do workflow; não fechar PR de terceiros; não descrever a falha além do título já público.
- **Arquivos/objetos esperados:** `supabase/functions/secure-upload/index.ts`; `supabase/functions/secure-upload/index.path-por-dono.test.ts` ⚠ confirmar; `tests/edge-functions/secure-upload.path-por-dono.test.ts` ⚠ confirmar; `supabase/migrations/20261221140000_personalization_images_leitura_por_dono.sql` ⚠ confirmar; `supabase/MIGRATIONS_SYNC_LOG.md`; `docs/coordenacao/conflitos-semanticos.md`; banco: storage.objects (policies do bucket personalization-images)
- **Checklist de conclusão:**
  - [ ] Reconfirmar: `gh pr view 5747 --repo adm01-debug/Promo_Gifts_V4 --json state --jq .state` e o mesmo para 5751 → OPEN e OPEN (se alguma estiver MERGED, fechar como 'resolvido por terceiros' com o sha e seguir para E031).
  - [ ] `gh pr view <PR escolhida> --json mergeStateStatus --jq .mergeStateStatus` → diferente de DIRTY e de BEHIND.
  - [ ] `gh pr checks <PR escolhida>` → 'Gate Final - Deploy Ready' = pass.
  - [ ] `gh api repos/adm01-debug/Promo_Gifts_V4/pulls/<PR>/files --jq '.[].filename'` lista `supabase/functions/secure-upload/index.ts`, a migration 20261221140000 (ou a renumerada) e os 2 testes.
  - [ ] `grep -c -i rollback <arquivo da migration na PR>` → ≥ 1.
  - [ ] Comentário na PR escolhida apontando a PR duplicada (link do comentário registrado).
  - [ ] PR aberta para o dono (número registrado no plano); nada mergeado nem aplicado.
  - [ ] Aprovação humana registrada (quem/quando) antes de qualquer merge ou aplicação; sem ela, a PR fica aberta
  - [ ] Inventário atualizado: KIT-044, B-KIT-02, AUT-055 → parcial (E030); o fechamento depende de E031
- **Evidência a anexar:** Número da PR única, verde e sem conflito, registrado no plano.
- **Rollback:** Fechar a PR nova (se aberta) sem merge; nada foi aplicado.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E031 — Publicar a edge de upload e aplicar a migration 20261221140000 (arte legível só pelo dono), nessa ordem

- **Rastreio:** KIT-044, B-KIT-02, AUT-055; origem 11/10: A03:KM2-123
- **Onda / ordem:** Onda 1 · depois de: E003, E014, E016, E030 · paralelizável com: E006 a E008, E010, E011, E015, E020 a E024, E028, E029, E032 a E034, E036 a E038
- **Objetivo de negócio:** A arte que um cliente manda para personalização deixa de poder ser aberta por quem não é o dono dela.
- **Tipo:** banco-aplicacao · **Risco:** R3 · **Esforço:** P · **Aprovação humana:** sim
- **Decisão pendente:** D09
- **Contexto mínimo:** Depende da PR única da E030 aprovada pelo dono. Ordem registrada no corpo da #5747: primeiro a edge `secure-upload` em produção, depois a migration ⚠ confirmar na execução. O deploy oficial de edges não conclui desde 08/12 (os runs de 11, 13 e 18/12 de `deploy-edge-functions.yml` foram cancelados), por isso E014. A migration só entra por `db-apply-migration.yml` (entradas: version, revisor, modo apply). **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5747 (Traz a correção completa (edge secure-upload + migration + testes); em conflito com a main.); #5751 (Mesma migration e testes, sem a mudança da edge; atrás da main.).
- **Escopo — fazer:**
  1. Registrar a aprovação do dono (quem/quando) e fazer o merge da PR da E030.
  2. Registrar o estado anterior: policies atuais do bucket em `storage.objects` e contagem de objetos.
  3. Disparar `deploy-edge-functions.yml` com functions=secure-upload e aguardar success.
  4. Disparar `db-apply-migration.yml` com version=20261221140000 (modo apply), aguardar success e conferir o recibo no SYNC LOG.
  5. Se havia arte antiga (E025), executar o plano de migração de caminho aprovado na PR.
  6. Provar em produção com a conta de teste: o dono abre a própria arte; outro usuário não abre.
- **Escopo — NÃO fazer:** Não aplicar por MCP, painel ou `supabase db push`; não inverter a ordem; não usar o modo repair-only; não apagar objeto do bucket.
- **Arquivos/objetos esperados:** `supabase/migrations/20261221140000_personalization_images_leitura_por_dono.sql` ⚠ confirmar; `supabase/MIGRATIONS_SYNC_LOG.md`; `supabase/EDGE_FUNCTIONS_DEPLOY_LOG.md`; `.github/workflows/db-apply-migration.yml`; `.github/workflows/deploy-edge-functions.yml`; banco: storage.objects (policies do bucket personalization-images), supabase_migrations.schema_migrations
- **Checklist de conclusão:**
  - [ ] Reconfirmar: `SELECT count(*) FROM supabase_migrations.schema_migrations WHERE version = '20261221140000';` → 0 (se 1, fechar como 'resolvido por terceiros' com o recibo do SYNC LOG).
  - [ ] Aprovação humana registrada (quem/quando).
  - [ ] Estado anterior/backup registrado: saída de `SELECT policyname, cmd, roles FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects';` e de `SELECT count(*) FROM storage.objects WHERE bucket_id = 'personalization-images';` guardadas fora do repositório.
  - [ ] PR mergeada na main (sha registrado).
  - [ ] Run de `deploy-edge-functions.yml` (functions=secure-upload) com conclusion=success (id registrado) e linha nova em `supabase/EDGE_FUNCTIONS_DEPLOY_LOG.md`.
  - [ ] Run de `db-apply-migration.yml` (version=20261221140000) com conclusion=success (id registrado).
  - [ ] `SELECT count(*) FROM supabase_migrations.schema_migrations WHERE version = '20261221140000';` → 1 e `grep -c 20261221140000 supabase/MIGRATIONS_SYNC_LOG.md` → ≥ 1.
  - [ ] Deploy de produção confirmado (id/URL registrado).
  - [ ] Em produção, com a conta de teste: arte enviada no Kit Maker é aberta pelo dono (HTTP 200) e a mesma arte pedida por outro usuário autenticado é negada (HTTP 400/403/404) — as duas respostas registradas.
  - [ ] Inventário atualizado: KIT-044 → resolvido (E031); B-KIT-02 → resolvido (E031).
- **Evidência a anexar:** Ids dos 2 runs, linha do ledger, recibo no SYNC LOG e as duas respostas HTTP (dono 200; terceiro negado).
- **Rollback:** Aplicar o bloco de rollback da própria migration pelo `db-apply-migration.yml` e republicar a versão anterior da edge pelo `deploy-edge-functions.yml` a partir do commit anterior ⚠ confirmar na execução.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E032 — Conferir a configuração real do login e provar que toda conta nasce com perfil, papel e organização

- **Rastreio:** AUT-025, AUT-051, AUT-052, AUT-078, AUT-090, AUT-091; origem 11/10: A02:FD-145, A06:DB-065, A11:AQ-007, A09:PC-006
- **Onda / ordem:** Onda 1 · depois de: E002 · paralelizável com: E006 a E013, E015 a E025, E027 a E031, E033 a E038
- **Objetivo de negócio:** O dono fica sabendo quem pode criar conta, por onde se entra e que nenhuma conta está pela metade.
- **Tipo:** verificacao · **Risco:** R0 · **Esforço:** M · **Aprovação humana:** não
- **Decisão pendente:** D14
- **Contexto mínimo:** Seis itens dependem da mesma leitura. No repositório, supabase/config.toml ([auth]) diz cadastro e anônimo desligados, mas isso é só o valor local. A lista do que deveria estar no painel está em docs/SUPABASE_PANEL_CONFIG.md §1 e §2 (11/10). Em produção a função de cadastro é a versão segura e a versão rejeitada (20260920120000) só foi registrada no ledger, sem efeito. Vínculo com organização: preenchido pela 20261206111500; o retrato mostra ~90 perfis e ~90 vínculos, contagem aproximada. **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5730 (muda a identificação de origem no login; reler AUT-090 depois do merge).
- **Escopo — fazer:**
  1. Ler a parte pública da configuração (endpoint /auth/v1/settings, o mesmo que o site usa).
  2. Com o token ou os prints de D14, ler limites, sessão, senhas vazadas, endereços de retorno e a regra do Cloudflare; comparar linha a linha com docs/SUPABASE_PANEL_CONFIG.md.
  3. Rodar as contagens de contas incompletas.
  4. Escrever a tabela "esperado × real" e atualizar o documento do painel por PR de documentação.
- **Escopo — NÃO fazer:** Não mudar nada no painel; não criar conta de teste; não publicar valor de limite de tentativas nem de segredo — essas linhas vão ao dono em privado.
- **Arquivos/objetos esperados:** `docs/SUPABASE_PANEL_CONFIG.md`; `supabase/config.toml`; banco: auth.users, public.profiles, public.user_roles, public.user_organizations, função public.handle_new_user
- **Checklist de conclusão:**
  - [ ] GET https://doufsxqlfjyuvxuezpln.supabase.co/auth/v1/settings → HTTP 200; valores de disable_signup, external.anonymous_users e external.google registrados
  - [ ] `select pg_get_functiondef('public.handle_new_user()'::regprocedure) ilike '%todo cadastro inicia como vendedor%'` → true
  - [ ] `select count(*) from auth.users u left join public.profiles p on p.user_id=u.id left join public.user_roles r on r.user_id=u.id where p.id is null or r.user_id is null` → 0
  - [ ] `select count(*) from public.profiles p where not exists (select 1 from public.user_organizations o where o.user_id=p.user_id)` → 0
  - [ ] `select count(*) from public.profiles where organization_id is null` → 0
  - [ ] Tabela "esperado × real" com todas as linhas de docs/SUPABASE_PANEL_CONFIG.md §1, cada uma marcada igual, diferente ou não lida
  - [ ] Resultado registrado no plano + decisão de fluxo (diferente do esperado → ação do dono em D14; órfãos > 0 → nova migration de dados; Google desligado → E049)
  - [ ] Inventário atualizado: AUT-025, AUT-051, AUT-052, AUT-078, AUT-090, AUT-091 → resolvido ou com a pendência exata (E032)
- **Evidência a anexar:** Resposta do endpoint, saída das 4 consultas, tabela comparativa.
- **Rollback:** Não se aplica (somente leitura).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E033 — Conferir que a prova da fila de reenvio de webhooks entrou na main e roda sozinha, e fechar o P0 #41

- **Rastreio:** AX-01, B-X-03; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 1 · depois de: E004 · paralelizável com: E006 a E013, E015 a E032, E034 a E038
- **Objetivo de negócio:** O P0 de webhooks deixa de estar 'parcial': fica registrado que o reenvio de avisos que falham é testado automaticamente.
- **Tipo:** verificacao · **Risco:** R0 · **Esforço:** P · **Aprovação humana:** não
- **Decisão pendente:** D15
- **Contexto mínimo:** AX-01 / B-X-03 (P0 #41; evidência omitida — só o título público: webhooks com 2 testes pendentes). Em 25/12: tests/p0/webhooks-resilience.test.ts tem 5 casos e nenhum it.todo (os 2 pendentes saíram com as funções Bitrix em b5d92bbb, #5657). O caminho atual é gatilho → webhook_outbox → cron 635 webhook-outbox-processor (ativo; últimas 3 execuções succeeded) → edge webhook-dispatcher; webhook_outbox e webhook_deliveries têm 0 linhas (stats.md) e não há assinante ativo desde 20261224220000, então não existe prova por tráfego real. A prova por teste (tests/sql/webhook-outbox/*) está em três PRs abertas com os mesmos arquivos: #5807, #5691 e #5560. Bloqueada até o dono escolher qual entra. **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5807 (traz tests/sql/webhook-outbox/* (a mais recente das três)); #5560 (mesmos arquivos da #5807); #5528 (liga suítes SQL no deploy-gates). Estado conferido em 25/12: #5691 fechada sem merge.
- **Escopo — fazer:**
  1. Depois do merge escolhido: `ls tests/sql/webhook-outbox` na main e registrar os arquivos.
  2. Rodar a suíte em Postgres descartável (comando do README da própria suíte) e registrar N/N.
  3. Conferir em qual workflow ativo a suíte roda; se em nenhum, registrar e pedir a inclusão ao dono de E022 (a #5528 liga suítes SQL no deploy-gates).
  4. Conferir pela API (GET) que as duas PRs duplicadas foram fechadas.
- **Escopo — NÃO fazer:** Não mergear nem fechar PR; não escrever em webhook_outbox de produção; não descrever a falha original do P0 #41.
- **Arquivos/objetos esperados:** `tests/p0/webhooks-resilience.test.ts`; `tests/sql/webhook-outbox/` ⚠ confirmar; banco: public.webhook_outbox, public.webhook_deliveries, cron.job 635 (webhook-outbox-processor), função public.dispatch_quote_webhook_event
- **Checklist de conclusão:**
  - [ ] `ls tests/sql/webhook-outbox` na main lista 1 ou mais arquivos (lista registrada)
  - [ ] Execução local da suíte: N/N casos aprovados, código 0 (saída registrada)
  - [ ] Nome do workflow ativo que executa a suíte e id de 1 run verde registrados, ou 'não roda em workflow' registrado com o pedido a E022
  - [ ] GET da lista de PRs abertas não traz mais as duas duplicadas (números registrados)
  - [ ] Resultado registrado no plano + decisão de fluxo (seguir para E022 / fechar item)
  - [ ] Inventário atualizado: AX-01 e B-X-03 → resolvido (E033), só se a suíte roda em workflow ativo; senão, mantidos 'parcial' com o motivo
- **Evidência a anexar:** Lista de arquivos, saída da suíte, id do run, números das PRs fechadas.
- **Rollback:** Nada a desfazer (somente leitura).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E034 — Regras comerciais do kit — preparar a migration (múltiplo por produto e faixas por quantidade) conforme a decisão do dono

- **Rastreio:** KIT-005, KIT-042, KIT-023; origem 11/10: A03:KM2-134
- **Onda / ordem:** Onda 1 · depois de: E003, E012 · paralelizável com: E006, E008, E010, E011, E013 a E019, E021 a E025, E027 a E033, E037
- **Objetivo de negócio:** O kit passa a respeitar no servidor o múltiplo de venda e a tabela de preço por quantidade que o dono definir, em vez de depender da memória do vendedor.
- **Tipo:** banco-migration · **Risco:** R3 · **Esforço:** M · **Aprovação humana:** sim
- **Decisão pendente:** D03
- **Contexto mínimo:** Só existe se a decisão for A ou C. Hoje: mínimo por item validado no navegador e no servidor (`vw_products_min_quantity`, migration 20261201060002); `products` tem `min_quantity` e `lead_time_days` e não tem coluna de múltiplo; não há tabela de faixa por quantidade para kit; preço e personalização do kit são recalculados no servidor (`fn_kit_quote_assert_server_price`). A evidência do P0 KIT-005 é omitida: o escopo exato sai da E012. **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5804 (Simulador/upsell: mexe em preço por quantidade do simulador (`src/components/pricing/simulator/upsell/`); conceito vizinho, arquivos diferentes.); #5528 (Suítes SQL no gate.).
- **Escopo — fazer:**
  1. Ler o resultado da E012 para KIT-005 e a resposta do dono (múltiplos e tabela de faixas).
  2. Escrever a migration: campo de múltiplo de venda por produto (nulo = sem múltiplo) e tabela de faixas por quantidade do kit, com RLS; `create_kit_quote_transactional` passa a recusar quantidade fora do múltiplo e a aplicar a faixa no servidor.
  3. Expor ao front só as colunas necessárias, pela view pública que o kit já usa, sem custo de fornecedor.
  4. Bloco de rollback, casos novos no harness `tests/sql/kit-quote` e PR aberta para o dono.
- **Escopo — NÃO fazer:** Não inventar múltiplo nem percentual; não dar GRANT de tabela inteira; não aplicar; não mexer no desconto do orçamento normal (D12 de outra etapa).
- **Arquivos/objetos esperados:** `supabase/migrations/<nova>_kit_regras_comerciais.sql` ⚠ confirmar; `tests/sql/kit-quote/run-tests.py`; `supabase/migrations/20261201060002_kit_quote_server_fit_weight_min_qty.sql`; `docs/pendencias/_regras-de-negocio.md`; banco: public.products, public.vw_products_min_quantity, public.create_kit_quote_transactional, public.fn_kit_quote_assert_server_price, tabela nova de faixas por quantidade (nome a definir)
- **Checklist de conclusão:**
  - [ ] Reconfirmar: `SELECT count(*) FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'products' AND column_name ILIKE '%multipl%';` → 0 (se > 0, ajustar o escopo com a prova).
  - [ ] Regra registrada com data em `docs/pendencias/_regras-de-negocio.md`: `grep -c -i 'múltiplo de venda' docs/pendencias/_regras-de-negocio.md` → ≥ 1.
  - [ ] `ls supabase/migrations | grep -c kit_regras_comerciais` → 1 e `grep -c -i rollback supabase/migrations/*kit_regras_comerciais*.sql` → ≥ 1.
  - [ ] `npm run test:kit-quote:postgres` → todos os casos PASS, incluindo 'quantidade fora do múltiplo recusada' e 'faixa aplicada'.
  - [ ] `gh pr checks <PR>` → 'Gate Final - Deploy Ready' = pass.
  - [ ] PR aberta para o dono (número registrado); nada aplicado.
  - [ ] Aprovação humana registrada (quem/quando) antes de qualquer merge ou aplicação; sem ela, a PR fica aberta
  - [ ] Inventário atualizado: KIT-005, KIT-042, KIT-023 → parcial (E034); o fechamento depende de E035, E036
- **Evidência a anexar:** Número da PR verde com migration, rollback e casos novos do harness.
- **Rollback:** Fechar a PR sem merge.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E035 — Regras comerciais do kit — aplicar a migration e carregar múltiplos e faixas entregues pelo dono

- **Rastreio:** KIT-005, KIT-042, KIT-023; origem 11/10: A03:KM2-134
- **Onda / ordem:** Onda 1 · depois de: E003, E016, E034 · paralelizável com: E006 a E011, E013 a E015, E021 a E024, E026, E028, E029, E032, E033, E037
- **Objetivo de negócio:** A regra comercial aprovada passa a valer em produção para todo orçamento de kit.
- **Tipo:** banco-aplicacao · **Risco:** R3 · **Esforço:** P · **Aprovação humana:** sim
- **Decisão pendente:** D03
- **Contexto mínimo:** Aplicação da PR da E034. Os valores (múltiplo por produto, faixas) vêm do dono; a carga entra por migration de dados na mesma esteira, com recibo.
- **Escopo — fazer:**
  1. Registrar a aprovação do dono e fazer o merge da PR da E034.
  2. Guardar a definição atual de `create_kit_quote_transactional` fora do repositório.
  3. Aplicar a migration de estrutura pelo `db-apply-migration.yml`; depois a migration de dados com os valores do dono.
  4. Conferir ledger, recibos e a recusa de quantidade fora do múltiplo.
- **Escopo — NÃO fazer:** Não carregar valor que o dono não entregou; não aplicar por MCP, painel ou `supabase db push`; não usar repair-only.
- **Arquivos/objetos esperados:** `supabase/migrations/<nova>_kit_regras_comerciais.sql` ⚠ confirmar; `supabase/MIGRATIONS_SYNC_LOG.md`; `.github/workflows/db-apply-migration.yml`; banco: public.products, public.create_kit_quote_transactional, tabela nova de faixas por quantidade, supabase_migrations.schema_migrations
- **Checklist de conclusão:**
  - [ ] Aprovação humana registrada (quem/quando).
  - [ ] Estado anterior/backup registrado: `SELECT pg_get_functiondef(p.oid) FROM pg_proc p WHERE p.proname = 'create_kit_quote_transactional';` guardado fora do repositório.
  - [ ] PR mergeada na main (sha registrado).
  - [ ] Runs de `db-apply-migration.yml` (estrutura e dados) com conclusion=success (ids registrados).
  - [ ] `SELECT count(*) FROM supabase_migrations.schema_migrations WHERE version IN ('<estrutura>','<dados>');` → 2 e recibos no `supabase/MIGRATIONS_SYNC_LOG.md` (`grep -c` de cada version ≥ 1).
  - [ ] `SELECT count(*) FROM <tabela de faixas>;` → igual ao número de linhas entregue pelo dono.
  - [ ] Deploy de produção confirmado (id/URL registrado).
  - [ ] Em produção, pela conta de teste: chamada da RPC com quantidade fora do múltiplo → recusada com a mensagem nova, e `SELECT count(*) FROM public.kit_quote_requests;` inalterado.
  - [ ] Inventário atualizado: KIT-042 → resolvido (E035); KIT-023 → resolvido (E035); KIT-005 segue aberto até a E036.
- **Evidência a anexar:** Ids dos runs, linhas do ledger, recibos e a resposta de recusa da RPC.
- **Rollback:** Aplicar o bloco de rollback pelo mesmo workflow; os valores carregados ficam na migration de dados para reaplicar.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E036 — Regras comerciais do kit — mostrar mínimo, múltiplo, prazo e preço por faixa ao vendedor durante a montagem

- **Rastreio:** KIT-005, KIT-041, KIT-029; origem 11/10: A03:KM2-139
- **Onda / ordem:** Onda 1 · depois de: E003, E012, E035 · paralelizável com: E006 a E011, E013 a E015, E017 a E033, E037, E038
- **Objetivo de negócio:** O vendedor vê as regras comerciais enquanto monta o kit e deixa de prometer ao cliente quantidade, prazo ou desconto que o sistema não sustenta.
- **Tipo:** codigo-front · **Risco:** R1 · **Esforço:** M · **Aprovação humana:** não
- **Decisão pendente:** D03
- **Contexto mínimo:** Hoje o vendedor só descobre o mínimo ao gerar o orçamento (`validateKitMinQuantityForQuote` em `src/pages/kit-builder/useKitBuilderQuote.ts:366`; `src/hooks/kit-builder/useKitMinQuantityValidation.ts:19-41`); a lista de itens (`SelectedItemsBadges.tsx`) não mostra mínimo nem múltiplo; o prazo aparece só no resumo (`KitSummary.tsx:307`); o bloco 'Preço por Quantidade' (`KitPricingCard.tsx:175-181`) repete o mesmo preço unitário para 50/100/200/500/1000. Se a decisão for B (acerto manual), as E034 e E035 são canceladas e esta etapa roda sozinha, reduzida a: mostrar mínimo e prazo na montagem e tirar ou reescrever o bloco 'Preço por Quantidade'. A evidência do P0 KIT-005 é omitida: o que mais ele exige sai da E012. **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5590 (Mexe em `ItemCard` do kit-builder e em `e2e/kit-builder.spec.ts`.); #5804 (Simulador/upsell; conceito vizinho de preço por quantidade.).
- **Escopo — fazer:**
  1. Mostrar, por item, mínimo e (se houver) múltiplo já na lista de itens; avisar antes do orçamento quando a quantidade não atende.
  2. Mostrar o prazo de produção durante a montagem (mesmo dado do `ProductionLeadTimeCard`).
  3. Bloco 'Preço por Quantidade': usar as faixas reais devolvidas pelo servidor (decisão A) ou remover/reescrever (decisão B).
  4. Testes de componente e ajuste das specs e2e do kit.
- **Escopo — NÃO fazer:** Não calcular desconto no navegador como verdade (quem decide é o servidor); não esconder erro de validação do servidor; não mostrar custo.
- **Arquivos/objetos esperados:** `src/components/kit-builder/kit-summary/KitPricingCard.tsx`; `src/components/kit-builder/SelectedItemsBadges.tsx`; `src/hooks/kit-builder/useKitMinQuantityValidation.ts`; `src/components/kit-builder/KitSummary.tsx`; `src/pages/kit-builder/useKitBuilderQuote.ts`
- **Checklist de conclusão:**
  - [ ] Reconfirmar no HEAD: `grep -c '\[50, 100, 200, 500, 1000\]' src/components/kit-builder/kit-summary/KitPricingCard.tsx` → 1 (se 0, conferir e ajustar o escopo com a prova).
  - [ ] Depois da mudança: o mesmo grep → 0.
  - [ ] `npx vitest run src/components/kit-builder` → 0 falhas, com os casos novos (mínimo/múltiplo visíveis na lista; faixa por quantidade).
  - [ ] `npm run typecheck` → exit 0.
  - [ ] PR mergeada na main.
  - [ ] Deploy de produção confirmado (id/URL registrado).
  - [ ] Em produção, em /montar-kit: item com quantidade abaixo do mínimo mostra o aviso na lista antes de gerar orçamento; o resumo mostra preço por faixa vindo do servidor (decisão A) ou não mostra a tabela (decisão B) — trace registrado.
  - [ ] Inventário atualizado: KIT-041 → resolvido (E036); KIT-029 → resolvido (E036); KIT-005 → resolvido (E036).
- **Evidência a anexar:** PR mergeada, id do deploy e trace da montagem em produção.
- **Rollback:** Reverter a PR (o servidor continua validando).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E037 — Preparar a execução manual e autorizada do teste ponta a ponta do orçamento de kit

- **Rastreio:** TST-010, TST-005, ORC-003; origem 11/10: A04:KMX-043, A04:KMF-005, A04:KMM-094
- **Onda / ordem:** Onda 1 · depois de: E022 · paralelizável com: E006 a E019, E023 a E036
- **Objetivo de negócio:** Passa a existir um botão controlado para provar que 'Criar Orçamento' no Kit Maker grava o orçamento certo.
- **Tipo:** ci-workflow · **Risco:** R3 · **Esforço:** P · **Aprovação humana:** sim
- **Decisão pendente:** D01
- **Contexto mínimo:** Anexo A l.418 (TST-010, órfão: o teste existe e nenhum robô o executa) e l.447 (TST-005). e2e/flows/06b-kit-quote-end-to-end.spec.ts:38,134 e 06c-kit-box-first-quote.spec.ts:35,113 só rodam com a variável de opt-in, que não aparece em .github (`grep -rn` → 0). O spec grava 1 orçamento real preso por FK RESTRICT, com limpeza manual descrita no cabeçalho. Só se executa com D01 respondida (A: aponta para staging; B: produção, uma execução por vez). **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5590 (altera e2e/kit-builder.spec.ts).
- **Escopo — fazer:**
  1. Criar um workflow só de `workflow_dispatch`, com confirmação digitada, que roda os dois specs no projeto autenticado com a variável de opt-in definida no step.
  2. Usar `environment` com aprovador (o dono) para que cada execução peça autorização.
  3. Apontar para o ambiente decidido em D01 e documentar os segredos em docs/ci/SEGREDOS.md.
  4. PR fica aberta para o dono.
- **Escopo — NÃO fazer:** Não pôr gatilho de push, PR ou cron. Não definir a variável de opt-in em nível de repositório. Não subir trace/vídeo como artefato.
- **Arquivos/objetos esperados:** `e2e/flows/06b-kit-quote-end-to-end.spec.ts`; `e2e/flows/06c-kit-box-first-quote.spec.ts`; `e2e/helpers/kit-quote-rest.ts`; `docs/ci/SEGREDOS.md`; `.github/workflows/e2e-kit-quote-manual.yml` ⚠ confirmar
- **Checklist de conclusão:**
  - [ ] Reconfirmar no HEAD: `grep -rln 'E2E_ALLOW_PROD_KIT_QUOTE' .github` → se houver arquivo, fechar como 'resolvido por terceiros'.
  - [ ] No workflow novo: `grep -cE '^\s+(push|pull_request|schedule):' <arquivo>` → 0.
  - [ ] `npx --yes actionlint <arquivo>` → exit 0, `node scripts/check-workflow-contracts.mjs --gate` → exit 0 e `node scripts/check-secrets-inventory.mjs --gate` → exit 0.
  - [ ] Aprovação humana registrada (quem/quando).
  - [ ] PR mergeada na main.
  - [ ] Deploy de produção confirmado ou registrado como ignorado pelo porteiro (id do deployment).
  - [ ] Workflow aparece como `active` em `gh api repos/adm01-debug/Promo_Gifts_V4/actions/workflows` com 0 runs.
  - [ ] Resultado anotado no inventário: TST-010 e TST-005 seguem abertos até E038.
  - [ ] Inventário atualizado: TST-010, TST-005, ORC-003 → parcial (E037); o fechamento depende de E038
- **Evidência a anexar:** Link da PR e saída dos gates.
- **Rollback:** Reverter o commit (apaga o workflow).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E038 — Executar uma vez, com autorização, os dois percursos do orçamento de kit e registrar o recibo

- **Rastreio:** ORC-003, KIT-009, KIT-052, KIT-011, TST-010, TST-011, TST-005, TST-007; origem 11/10: A04:KMX-043, A04:KMF-005, A04:KMM-094, A09:PCB-037, A03:KM2-150, A03:KM2-185, A03:KM2-186, A04:KMX-047, A04:KMF-003, A04:KMF-004 e mais 3 no mapa
- **Onda / ordem:** Onda 1 · depois de: E037 · paralelizável com: E006, E008 a E011, E013 a E019, E023 a E033, E036
- **Objetivo de negócio:** Pela primeira vez fica comprovado, com orçamento gravado, que montar kit pelos itens e pela caixa termina em orçamento correto.
- **Tipo:** dados · **Risco:** R3 · **Esforço:** P · **Aprovação humana:** sim
- **Decisão pendente:** D01
- **Contexto mínimo:** Anexo A l.419, l.447 e l.449: os dois percursos têm spec (06b itens primeiro; 06c caixa primeiro) e nenhum foi executado; public.kit_quote_requests tem 0 linhas no retrato de 25/12 (stats.md:351). Cada execução grava 1 orçamento por spec no ambiente decidido. Não muda código; grava dado de teste no ambiente decidido, por isso é R3 com aprovação a cada execução. ORC-003 (P0) pede a mesma prova. A prova de arte, mockup e IA fica em E121.
- **Escopo — fazer:**
  1. Registrar a contagem de kit_quote_requests e de quotes antes.
  2. Disparar o workflow de E037 uma vez; o dono aprova no `environment`.
  3. Conferir no banco as linhas criadas (ledger, itens, total) contra o que o spec afirma.
  4. Seguir a limpeza manual descrita no cabeçalho do spec se o ambiente for a produção, com o dono ciente.
- **Escopo — NÃO fazer:** Não repetir a execução para 'ver se passa'. Não apagar orçamento sem seguir o procedimento do cabeçalho do spec. Não rodar sem a aprovação do environment.
- **Arquivos/objetos esperados:** `e2e/flows/06b-kit-quote-end-to-end.spec.ts`; `e2e/flows/06c-kit-box-first-quote.spec.ts`; banco: public.kit_quote_requests, public.quotes, public.quote_items, função public.create_kit_quote_transactional
- **Checklist de conclusão:**
  - [ ] Estado anterior/backup registrado: `select count(*) from public.kit_quote_requests` e `select count(*) from public.quotes` antes da execução.
  - [ ] Aprovação humana registrada (quem/quando) no environment do workflow.
  - [ ] Run do workflow manual: os dois specs = passed (id registrado).
  - [ ] `select count(*) from public.kit_quote_requests` → valor anterior + 2.
  - [ ] Para cada orçamento criado: `select q.total, (select count(*) from public.quote_items i where i.quote_id = q.id) from public.quotes q where q.id = '<id>'` → total e nº de itens iguais aos do log do spec.
  - [ ] Limpeza registrada (ids dos orçamentos de teste e o que foi feito com cada um).
  - [ ] Resultado registrado no plano + decisão de fluxo (fechar itens / abrir defeito do Kit Maker para o grupo dono se algum spec falhar)
  - [ ] Cada orçamento criado pertence ao usuário E2E e o total gravado é igual ao do relatório do teste
  - [ ] Inventário atualizado: ORC-003, KIT-009, KIT-052, TST-010, TST-011, TST-005 e TST-007 → resolvido (E038); KIT-011 → resolvido se a execução foi no staging, senão segue em D01
- **Evidência a anexar:** Id do run, contagens antes/depois e os ids dos orçamentos.
- **Rollback:** Seguir o procedimento de limpeza manual do cabeçalho de 06b (o orçamento de teste é identificável e fica registrado).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E039 — Verificação da onda 1: dinheiro e acesso

- **Rastreio:** 73 IDs — AUT-001, AUT-002, AUT-003, AUT-006, AUT-011, AUT-013, AUT-014, AUT-018, AUT-020, AUT-021, AUT-024, AUT-025, AUT-026, AUT-044, AUT-045, AUT-051, AUT-052, AUT-055, AUT-065, AUT-066, AUT-071, AUT-073, AUT-074, AUT-078, AUT-088, AUT-090, AUT-091, AX-01, AX-03, AX-06, AX-09, AX-16, AX-17, B-BD-01, B-KIT-01, B-KIT-02, B-KIT-04, B-MOC-03, B-TST-02, B-X-03, B-X-12, BD-002, BD-026, BD-027, BD-045, BD-062, BD-064, BD-065, CI-016, EDG-004, EDG-006, EDG-012, EST-001, KIT-005, KIT-009, KIT-011, KIT-023, KIT-029, KIT-040, KIT-041, KIT-042, KIT-044, KIT-052, MAG-002, MAG-003, MOC-012, ORC-003, ORC-051, TST-002, TST-005, TST-007, TST-010, TST-011
- **Onda / ordem:** Onda 1 · depois de: E006 a E038 (concluídas ou marcadas ⛔) · paralelizável com: nenhuma
- **Objetivo de negócio:** O dono sabe o que a onda 1 entregou de verdade, com prova, e o que ficou parado e por quê.
- **Tipo:** verificacao · **Risco:** R0 · **Esforço:** P · **Aprovação humana:** não
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Fecha a onda 1 (E006 a E038). Etapa bloqueada por decisão, por anexo privado ou por PR de terceiro não segura a onda: ela entra no relatório como ⛔, com o motivo, e a onda seguinte começa.
- **Escopo — fazer:**
  1. Para cada etapa concluída de E006 a E038, repetir o último item de comportamento do checklist dela.
  2. Conferir se a linha da etapa no CSV e os IDs na matriz estão com o mesmo estado.
  3. Escrever o resumo da onda em até 10 linhas, em linguagem de negócio.
- **Escopo — NÃO fazer:** Não corrigir falha encontrada: reabrir a etapa como ↩ ou registrar em "Achados fora de escopo".
- **Arquivos/objetos esperados:** `docs/plano-execucao-2026-12-25/PLANO_200_ETAPAS.md`; `docs/plano-execucao-2026-12-25/plano_200_etapas.csv`
- **Checklist de conclusão:**
  - [ ] Tabela E006 a E038 × estado × prova sem célula vazia
  - [ ] `awk -F, 'NR>1' docs/plano-execucao-2026-12-25/plano_200_etapas.csv` das etapas da onda → 0 com status "pendente" ou "em andamento"
  - [ ] Loja em produção responde: `curl -s -o /dev/null -w "%{http_code}" https://www.promogifts.com.br` → 200 (data e hora registradas)
  - [ ] Falhas encontradas: 0, ou cada uma ligada à etapa reaberta
  - [ ] Resultado registrado no plano + decisão de fluxo (seguir para a onda seguinte / reabrir etapa)
  - [ ] Inventário atualizado: cada ID da linha de rastreio com o estado final da onda
- **Evidência a anexar:** Tabela da onda e resumo de até 10 linhas.
- **Rollback:** Não se aplica (somente leitura).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### Onda 2 — O que o cliente e o vendedor veem

_Tirar da frente do cliente e do vendedor tela que promete e não cumpre._

### E040 — Conferir que o projeto na Vercel não guarda segredo de servidor ao alcance do site

- **Rastreio:** AUT-089; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 2 · depois de: E002 · paralelizável com: E041 a E051
- **Objetivo de negócio:** Nenhuma chave de servidor vai parar no navegador do cliente.
- **Tipo:** verificacao · **Risco:** R0 · **Esforço:** P · **Aprovação humana:** não
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Item 'não verificável' da auditoria, que indica a leitura pela própria ferramenta da Vercel. Tudo que começa com VITE_ entra no código do site. A PR #5774 registra que em 24/12 o projeto não listava variável de produção (⚠ confirmar). **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5774 (o passo 1 do roteiro cria uma variável pública de produção na Vercel).
- **Escopo — fazer:**
  1. Listar nome, ambiente e tipo das variáveis do projeto (nunca o valor).
  2. Marcar cada uma: pública por desenho ou de servidor.
  3. Baixar os arquivos .js publicados e procurar padrões de chave de servidor.
- **Escopo — NÃO fazer:** Não ler valores; não criar, editar ou apagar variável.
- **Arquivos/objetos esperados:** `.vercel/project.json`; `.env.example`
- **Checklist de conclusão:**
  - [ ] Lista de variáveis do projeto prj_9UfugNYCuboH2R0XB04Jv8PpjDpZ registrada só com nome, ambiente e tipo
  - [ ] Variáveis com prefixo VITE_ cujo nome indica segredo (SERVICE_ROLE, SECRET, TOKEN, PASSWORD) → 0
  - [ ] Busca nos arquivos .js publicados por "service_role" decodificado de JWT, "sb_secret_" e "PRIVATE KEY" → 0 ocorrências
  - [ ] Resultado registrado no plano + decisão de fluxo (0 ocorrências → fechar; alguma → avisar o dono em privado e incluir em D05)
  - [ ] Inventário atualizado: AUT-089 → resolvido (E040)
- **Evidência a anexar:** Lista de nomes e saída da busca.
- **Rollback:** Não se aplica (somente leitura).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E041 — Medir por que nenhum vendedor está vinculado ao CRM e entregar ao dono a lista de vínculos a fazer

- **Rastreio:** CRM-018; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 2 · depois de: E002 · paralelizável com: E040, E042 a E047, E049 a E051
- **Objetivo de negócio:** O dono recebe a lista de quais vendedores estão sem vínculo com o CRM (e por isso podem estar sem ver a carteira de clientes) e o que falta para cada um.
- **Tipo:** verificacao · **Risco:** R0 · **Esforço:** P · **Aprovação humana:** não
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** CRM-018 (anexo A: nao_verificavel/dono). Em 25/12: crm_seller_identity_links com ~0 linhas (retrato stats.md:345); a tela /admin/vinculos-vendedor-crm existe (src/routes/admin-routes.tsx:96) e a função fn_admin_link_crm_seller também (retrato functions.md:237). Não dá para ver do retrato a taxa de recusa da ponte crm-db-bridge nem se os e-mails dos vendedores existem no banco do CRM. O vínculo em si é ação do dono (D57); esta etapa só mede e lista. A PR #5798 cria um módulo compartilhado de identidade de vendedor no CRM. **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5798 (cria supabase/functions/_shared/crm-seller-identity.ts (identidade do vendedor no CRM); conferir se muda a regra de vínculo antes de medir).
- **Escopo — fazer:**
  1. Banco do app (conector SUPABASE - GESTÃO DE PRODUTOS, execute_sql só leitura): `select count(*) from public.crm_seller_identity_links;` e total de usuários com papel 'vendedor' (enum public.app_role; ⚠ confirmar na execução a tabela — user_roles).
  2. Banco do CRM (conector SUPABASE - GESTÃO DE CLIENTES, só leitura): para cada e-mail de vendedor, contar correspondências no cadastro de vendedores do CRM (0, 1 ou mais de 1). ⚠ confirmar na execução a tabela e a coluna de e-mail.
  3. Logs da edge crm-db-bridge nas últimas 24 h: contar respostas por status (200, 403, 5xx).
  4. Montar a lista vendedor → situação (sem correspondência / 1 correspondência / ambíguo) e entregá-la ao dono em canal privado; no plano público, só os totais.
- **Escopo — NÃO fazer:** Não criar vínculo; não publicar e-mail nem nome de vendedor no repositório; nenhuma escrita em nenhum dos dois bancos; não alterar a ponte.
- **Arquivos/objetos esperados:** `src/routes/admin-routes.tsx`; banco: public.crm_seller_identity_links, função public.fn_admin_link_crm_seller, enum public.app_role
- **Checklist de conclusão:**
  - [ ] Resultado de `select count(*) from public.crm_seller_identity_links` registrado
  - [ ] Total de usuários com papel 'vendedor' registrado (query e número)
  - [ ] Totais de correspondência no CRM registrados: sem correspondência = N1, 1 correspondência = N2, ambíguo = N3 (N1+N2+N3 = total de vendedores)
  - [ ] Contagem de respostas da crm-db-bridge em 24 h por status (200/403/5xx) registrada
  - [ ] Lista nominal entregue ao dono em canal privado (data e hora registradas); `rg -n "@" <registro desta etapa no plano>` → 0 e-mails de pessoas
  - [ ] Resultado registrado no plano + decisão de fluxo (seguir para D57 / fechar item se vínculos > 0 e 403 = 0)
  - [ ] Inventário atualizado: CRM-018 → parcial (E041); fecha com o resultado registrado nesta etapa
- **Evidência a anexar:** Queries e números no registro da etapa; comprovante de entrega da lista ao dono.
- **Rollback:** Nada a desfazer (somente leitura).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E042 — Concluir a PR #5807: fluxos P0 de 'sistema fora do ar' com as 4 specs vermelhas corrigidas

- **Rastreio:** TST-001, B-X-23, TST-023; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 2 · depois de: E004 · paralelizável com: E040, E041, E043 a E051
- **Objetivo de negócio:** Quando o banco ou uma edge cai, o vendedor passa a ver um aviso claro em vez de erro cru, e isso fica provado por teste a cada mudança.
- **Tipo:** codigo-front · **Risco:** R1 · **Esforço:** M · **Aprovação humana:** não
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Catálogo testes-qa-e2e.md:22 e _achados-2026-12-02.md item 7 (P0 #63): os specs e2e/flows/p0/01–05 estavam 100% em skip. Em 25/12, no HEAD: 01 = 4 ativos, 03 = 1 ativo, e 02/04/05 = 0 ativos (10 `test.skip`, 3 `expect(true).toBe(true)`). A PR #5807 (aberta em 25/12, resgate da #5560/#5565) reescreve 02–05, ajusta src/components/system/CloudStatusBanner.tsx e inclui tests/sql/webhook-outbox; o job 'P0 — Playwright' do run 51734899605 nela terminou com 4 failed / 29 passed / 1 skipped: 02-catalog-degraded:22, 03-quote-blocked:35, 04-checkout-blocked:16 e 05-admin-down:15 (todos `expect(locator).toBeVisible()` → element(s) not found). ⚠ confirmar na execução se a falha é do seletor do banner ou do componente não montado na rota. **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5807 (é a PR a concluir); #5560 (mesma mudança, CONFLICTING; fechar depois); #5697 (toca e2e/flows/p0/critical-audit-validation.spec.ts); #5764 (toca e2e/flows/p0/critical-audit-validation.spec.ts). Estado conferido em 25/12: #5561 fechada sem merge, #5691 fechada sem merge.
- **Escopo — fazer:**
  1. Ler o log do job 'P0 — Playwright (fluxos críticos)' do último run do p0-suites na PR #5807 e identificar, para cada uma das 4 specs, qual locator não apareceu.
  2. Corrigir a causa (componente/seletor/rota) na própria PR se a branch `claude/resgata-r5565-261225-0730` for da sessão executora; se não for, pedir ao dono para a sessão dona corrigir ou abrir uma PR de resgate que a substitua, fechando a #5807 antes (nunca duas abertas nos mesmos arquivos).
  3. Fechar como duplicadas as PRs #5560 e #5691 depois do merge (a parte de MFA da #5691 pertence à #5816, de outra etapa — não levar junto).
  4. Conferir que nenhum `expect(true).toBe(true)` sobra em e2e/flows/p0/0*.spec.ts.
  5. Mergear com CI verde (escopo comum: e2e + componente de front) e conferir o run agendado seguinte do p0-suites na main.
- **Escopo — NÃO fazer:** Não reintroduzir testes do Bitrix (a main removeu a edge bitrix-sync na #5657). Não tocar .github/**. Não levar a migration de MFA da #5691. Não desmarcar skip sem rodar a spec.
- **Arquivos/objetos esperados:** `e2e/flows/p0/02-catalog-degraded.spec.ts`; `e2e/flows/p0/03-quote-blocked.spec.ts`; `e2e/flows/p0/04-checkout-blocked.spec.ts`; `e2e/flows/p0/05-admin-down.spec.ts`; `e2e/flows/p0/_mocks.ts`; `e2e/flows/p0/README.md`; `src/components/system/CloudStatusBanner.tsx`; `tests/components/CloudStatusBanner.test.tsx`
- **Checklist de conclusão:**
  - [ ] Reconfirmar no HEAD: `grep -cE '^\s*test\(' e2e/flows/p0/02-catalog-degraded.spec.ts e2e/flows/p0/04-checkout-blocked.spec.ts e2e/flows/p0/05-admin-down.spec.ts` → se os três forem > 0, a etapa fecha como 'resolvido por terceiros' com o número da PR mergeada.
  - [ ] `grep -rn 'expect(true).toBe(true)' e2e/flows/p0/0*.spec.ts` → 0 ocorrências.
  - [ ] `grep -rcE 'test\.(skip|fixme)\(' e2e/flows/p0/02-catalog-degraded.spec.ts e2e/flows/p0/04-checkout-blocked.spec.ts e2e/flows/p0/05-admin-down.spec.ts` → 0 em cada arquivo, ou cada skip restante com condição de ambiente escrita na mesma linha.
  - [ ] Run do workflow 'P0 Suites' no head da PR: jobs 'P0 — vitest' e 'P0 — Playwright' = success (id do run registrado).
  - [ ] PRs #5560 e #5691 fechadas com comentário apontando a PR mergeada (a #5691 só depois de confirmar que a #5816 cobre o MFA).
  - [ ] PR mergeada na main.
  - [ ] Deploy de produção confirmado (id/URL registrado).
  - [ ] Run agendado seguinte do p0-suites na main (cron 04:17 UTC): os dois jobs success, com as specs 02, 04 e 05 listadas como executadas no log (não skipped).
  - [ ] Inventário atualizado: TST-001 → resolvido (E042)
  - [ ] Inventário atualizado: B-X-23 → resolvido (E042)
  - [ ] Inventário atualizado: TST-023 → resolvido (E042)
- **Evidência a anexar:** Link da PR mergeada, id do deploy, ids dos runs do p0-suites (PR e agendado) e a saída dos três greps.
- **Rollback:** Reverter o commit de merge (as specs voltam a skip e o banner ao estado anterior); nenhum dado é alterado.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E043 — Medir e registrar as quedas da loja (erro 503) e os deploys recusados pela Vercel em 17, 22 e 24–25/12

- **Rastreio:** INF-002, INF-011, INF-015, B-INF-01; origem 11/10: A11:AQ-008, A11:AQ-009, A07:IN-078
- **Onda / ordem:** Onda 2 · depois de: E002 · paralelizável com: E040 a E042, E044 a E051
- **Objetivo de negócio:** O dono passa a saber, com horário e duração, quando a loja ficou fora do ar e o que a Vercel recusou — base para decidir o plano da Vercel e para o pós-mortem.
- **Tipo:** verificacao · **Risco:** R0 · **Esforço:** P · **Aprovação humana:** não
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Medido em 25/12 (06:20–07:10 UTC). uptime-monitor.yml: probe 'site' = HTTP 503 com health-check, check-login e auth-health = 200 em 24/12 20:32→25/12 03:06Z (12 runs; issue #5778), 22/12 01:05→09:05Z (16 runs; issue #5653) e 17/12 em 3 janelas (issues #5562, #5563, #5566). Nas mesmas janelas a Vercel marcou deploys como BLOCKED: produção f9e04a967, 35e1b9a67, ce0d3eb5e (25/12 00:47–02:58Z) e 1f5feabe2, 5dfd3cad8, f1e68867d (22/12 03:03–06:31Z); Preview 22 de 22 desde 14/12. O MCP da Vercel devolve readyState=BLOCKED sem motivo e sem eventos (dpl_8DYMrLAtSnrsDGzmiu7o6v8ZM3Z7). Autor, co-autor e quem mergeou não explicam o bloqueio. ⚠ confirmar na execução: motivo do BLOCKED (só no painel da Vercel) e commit servido em /api/health (host inacessível pelo proxy desta sessão).
- **Escopo — fazer:**
  1. Listar os 100 últimos deployments e seus statuses: gh api repos/adm01-debug/Promo_Gifts_V4/deployments?per_page=100 e /deployments/<id>/statuses; montar a tabela SHA × ambiente × último estado × horário.
  2. Listar as falhas do monitor: gh api 'repos/adm01-debug/Promo_Gifts_V4/actions/workflows/uptime-monitor.yml/runs?status=failure&per_page=100'; no log de um run por janela, copiar a tabela 'Probe | HTTP | curl exit'.
  3. Pelo MCP da Vercel (somente leitura): list_deployments (target=production) e get_deployment de cada BLOCKED; anotar id, SHA, horário e o que a API expõe.
  4. Cruzar as janelas de 503 com as de BLOCKED e, para cada push da main dos últimos 7 dias, anotar estado do deploy × conclusão do check 'Gate Final - Deploy Ready'.
  5. Ler o commit em produção: curl -s https://www.promogifts.com.br/api/health | jq -r .commit, e comparar com o HEAD da main.
  6. Entregar ao dono a pergunta D17 com as três janelas e a contagem de previews bloqueados.
- **Escopo — NÃO fazer:** Não alterar vercel.json nem o projeto na Vercel, não redisparar deploy, não abrir nem fechar issue; é só leitura.
- **Arquivos/objetos esperados:** `.github/workflows/uptime-monitor.yml`; `scripts/uptime-probe.sh`
- **Checklist de conclusão:**
  - [ ] Reconfirmar no dia: gh api repos/adm01-debug/Promo_Gifts_V4/deployments?per_page=100 + statuses → contagem por ambiente e descrição registrada (em 25/12: Production 72 'Deployment has completed' + 5 'Deployment was blocked'; Preview 22 'Deployment was blocked')
  - [ ] Janelas de falha do uptime-monitor desde 14/12 registradas com probe e HTTP (em 25/12: site=503 em 17/12, 22/12 01:05–09:05Z e 24/12 20:32–25/12 03:06Z)
  - [ ] Cada deploy de produção BLOCKED registrado com id da Vercel, SHA e horário, e com o motivo copiado do painel OU a anotação 'motivo não exposto pela API'
  - [ ] Tabela push da main × estado do deploy × conclusão do 'Gate Final - Deploy Ready' dos últimos 7 dias, com a contagem de commits promovidos com gate diferente de success
  - [ ] Saída de curl -s https://www.promogifts.com.br/api/health | jq -r .commit registrada ao lado de git rev-parse origin/main
  - [ ] Pergunta D17 enviada ao dono com os números acima
  - [ ] Resultado registrado no plano + decisão de fluxo (seguir para E086 e E142 / fechar item se nada se reproduzir em 7 dias)
  - [ ] Inventário atualizado: INF-002, INF-011, INF-015, B-INF-01 → parcial (E043); o fechamento depende de E086, E142
- **Evidência a anexar:** Tabelas acima com os ids de run e de deployment consultados e o texto da pergunta enviada ao dono.
- **Rollback:** Não se aplica (somente leitura).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E044 — Medir se as funções de IA e de voz respondem em produção e registrar quais falham por chave

- **Rastreio:** INF-008, EDG-022, AUT-044; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 2 · depois de: E002 · paralelizável com: E040 a E043, E045, E046, E048 a E051
- **Objetivo de negócio:** O dono passa a saber, com data e contagem, quais recursos de IA e de voz o vendedor vê falhar hoje e qual chave precisa trocar.
- **Tipo:** verificacao · **Risco:** R0 · **Esforço:** P · **Aprovação humana:** não
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Os dois itens têm evidência omitida no anexo A (l.268 e l.227) e são 'dono'. A revalidação pública de 02/12 registrou que as chamadas de IA terminavam em erro de autenticação do provedor e que a chave de voz estava cadastrada vazia (docs/pendencias/_p1-revalidado-2026-12-02.md:2136-2143 e :1682-1689). Em 25/12 o retrato do banco não traz linhas dessas tabelas (ai_usage_logs: est_rows=210), então o estado de hoje é ⚠ confirmar na execução.
- **Escopo — fazer:**
  1. Pelo MCP SUPABASE - GESTÃO DE PRODUTOS (execute_sql, somente leitura): contar ai_usage_logs dos últimos 30 dias por function_name e status, e a data do último status de sucesso.
  2. Consultar integration_credentials só por provider, secret_name, is_active e length(secret_value) — nunca o valor.
  3. Registrar a tabela e entregar ao dono as perguntas D05 (IA) e D60 (voz) com os números.
- **Escopo — NÃO fazer:** Não ler nem imprimir valor de segredo, não chamar provedor de IA, não alterar integration_credentials, não invocar edge function.
- **Arquivos/objetos esperados:** `supabase/functions/elevenlabs-tts/index.ts`; banco: public.ai_usage_logs (somente leitura), public.integration_credentials (só metadados, somente leitura)
- **Checklist de conclusão:**
  - [ ] Reconfirmar: SELECT function_name, status, count(*), max(created_at) FROM public.ai_usage_logs WHERE created_at > now() - interval '30 days' GROUP BY 1,2 → resultado registrado (colunas conferidas no retrato de 25/12)
  - [ ] Data do último registro de sucesso de qualquer função de IA registrada (ou 'nenhum nos últimos 30 dias')
  - [ ] SELECT provider, secret_name, is_active, "length", updated_at FROM public.integration_credentials WHERE secret_name ILIKE '%ELEVEN%' → linha registrada (a coluna "length" é o tamanho gravado por trigger; a coluna secret_value não entra na consulta)
  - [ ] Perguntas D05 e D60 entregues ao dono com os números
  - [ ] Resultado registrado no plano + decisão de fluxo (seguir para a ação do dono em D05 / D60; fechar INF-008 se houver sucesso recente em todas as funções)
  - [ ] Inventário atualizado: INF-008, EDG-022, AUT-044 → parcial (E044); fecha com o resultado registrado nesta etapa
- **Evidência a anexar:** Saída das duas consultas (sem valores de segredo) e o texto das perguntas enviadas.
- **Rollback:** Não se aplica (somente leitura).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E045 — Mostrar 'Sob consulta' no lugar de R$ 0,00 nas telas que ainda formatam preço ausente

- **Rastreio:** B-CAT-05, CAT-020; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 2 · depois de: E004 · paralelizável com: E040 a E044, E046 a E051
- **Objetivo de negócio:** Cliente e vendedor deixam de ver produto 'de graça' na ficha, no comparador, nas exportações e na oferta lida por buscadores.
- **Tipo:** codigo-front · **Risco:** R1 · **Esforço:** M · **Aprovação humana:** não
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** CAT-020 (anexo A l.162) fechou card e lista; B-CAT-05 segue aberto no CSV de 14/12 (l.275; evidência omitida no anexo B, mas o mesmo defeito é público em _p1-revalidado l.1396-1401). Confirmado em 25/12: ProductCard.tsx:906 e ProductListItem.tsx:766 mostram 'Preço a consultar'; ProductDetailHero.tsx:285 faz formatCurrency(product.price) sem guarda; buildProductJsonLd.ts:32 emite price ?? 0; ProductHoverPreview.tsx:74 formata product.price direto; product-mapper.ts:146 mantém '?? 0' (contrato do tipo Product). A PR #5817 (aberta em 25/12, 29 arquivos) cria formatProductPrice e corrige cerca de 22 superfícies; mede 23 produtos sem sale_price em v_products_public. A PR #5806 (25/12) também altera src/pages/products/ProductDetail.tsx. **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5817 (é a correção deste item; não trabalhar por cima); #5806 (também altera src/pages/products/ProductDetail.tsx); #5769 (outra origem de R$ 0,00 (view v_site_price_bands); DDL aguardando o dono; fora desta etapa). A #5817 substituiu a #5637 em 25/12. Estado conferido em 25/12: #5637 fechada sem merge.
- **Escopo — fazer:**
  1. Reconfirmar: gh pr view 5817 --json state,mergedAt,mergeStateStatus; se MERGED, ir direto aos itens de verificação
  2. Se aberta: não escrever na branch dela. Avisar o dono e obter uma das duas saídas: (a) a #5817 é atualizada e mergeada pelo autor; (b) autorização para resgate em branch nova sobre a main atual, fechando a #5817 (prática já usada no repo)
  3. No resgate: helper formatProductPrice em src/lib/format.ts (valor finito > 0 formata; senão 'Sob consulta') aplicado às superfícies listadas na #5817 (ficha, comparador, favoritos e coleções com exportação, prévia ao passar o mouse, busca visual, seletor do mockup, busca de produto no orçamento, simulador, match); JSON-LD sem preço quando não houver; 'melhor preço' ignora preço ausente
  4. Coordenar com a #5806 o arquivo ProductDetail.tsx (quem entrar depois faz rebase)
  5. Typecheck, lint e testes dos arquivos tocados; PR; merge com CI verde
  6. Verificar em produção com um produto sem preço
- **Escopo — NÃO fazer:** Não alterar product-mapper.ts:146 nem os campos do tipo Product (Gate 1.1); não esconder os produtos sem preço; não tocar v_products_public nem v_site_price_bands (PR #5769, DDL do dono).
- **Arquivos/objetos esperados:** `src/pages/products/product-detail/ProductDetailHero.tsx`; `src/pages/products/product-detail/buildProductJsonLd.ts`; `src/components/products/ProductHoverPreview.tsx`; `src/lib/format.ts`; `src/utils/product-mapper.ts`; banco: public.v_products_public (somente leitura)
- **Checklist de conclusão:**
  - [ ] Reconfirmação: gh pr view 5817 --json state registrado; se MERGED por terceiros, a etapa fecha como 'resolvido por terceiros' depois dos itens de produção abaixo
  - [ ] rg -nF 'formatCurrency(product.price)' src/pages/products/product-detail/ProductDetailHero.tsx → 0 ocorrências
  - [ ] rg -nF 'price: product.price ?? 0' src/pages/products/product-detail/buildProductJsonLd.ts → 0 ocorrências
  - [ ] rg -n 'formatProductPrice' src/lib/format.ts → 1 definição, com teste unitário cobrindo valor 0, nulo e positivo passando no CI
  - [ ] Gate Final - Deploy Ready verde na PR
  - [ ] PR mergeada na main
  - [ ] Deploy de produção confirmado (id/URL registrado)
  - [ ] Produção: select id from public.v_products_public where sale_price is null limit 1 devolve um id; o DOM de /produto/<id> (sessão do usuário E2E) contém 'Sob consulta' e não contém 'R$ 0,00'
  - [ ] Inventário atualizado: B-CAT-05 → resolvido (E045); CAT-020 → resolvido (E045)
- **Evidência a anexar:** Link da PR (ou da #5817 mergeada), id do deploy, saída dos rg e trecho do DOM da ficha.
- **Rollback:** Reverter o commit de merge (revert) e confirmar o novo deploy.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E046 — Verificar se as edges `run-workflow` e `generate-ad-image` de produção são as da main

- **Rastreio:** MOC-017, B-MOC-03, MOC-065, MOC-005; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 2 · depois de: E002 · paralelizável com: E040 a E045, E048 a E051
- **Objetivo de negócio:** Confirmar que a tela /admin/workflows executa de verdade e que a geração paga do Magic Up não cobra duas vezes quando o vendedor repete o pedido.
- **Tipo:** verificacao · **Risco:** R0 · **Esforço:** P · **Aprovação humana:** não
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** A auditoria deu MOC-017 e MOC-005 como resolvidos em 13/12 olhando código e banco. Falta a prova de publicação: o retrato de 25/12 não lista edges (Management API desabilitada); o último run com sucesso de `deploy-edge-functions.yml` é de 08/12 e os de 11, 13 e 18/12 foram cancelados; `run-workflow` foi criada em 11-12/12 e a idempotência de `generate-ad-image` entrou na main em 13/12 07:25Z; o lote manual de 18 edges de 13/12 01:13-01:15Z não inclui nenhuma das duas. A issue #4622 (comparação diária repositório × produção, falhando de 20 a 24/12) lista 101 edges divergentes em 24/12, entre elas `generate-ad-image`, `magic-up-score` e `mockup-assistant`; `run-workflow` não aparece (alinhada ou ausente — daqui não dá para saber). Em produção `ai_workflows` e `ai_workflow_runs` têm 0 linhas. B-MOC-03 tem evidência omitida; esta etapa usa só fonte pública. **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5705 (Rascunho que toca arquivos do Magic Up (`useMagicUpState.ts`); não muda as edges.).
- **Escopo — fazer:**
  1. Listar as edges de produção (MCP `SUPABASE - GESTÃO DE PRODUTOS`, list_edge_functions, leitura) e anotar versão e data de `run-workflow` e `generate-ad-image`.
  2. Ler o código publicado das duas (get_edge_function) e comparar com o HEAD: `generate-ad-image` deve importar `./idempotency.ts`.
  3. Ler o último comentário da issue #4622 e anotar se as duas constam como divergentes.
  4. Registrar por edge: publicada e igual / publicada e antiga / ausente.
- **Escopo — NÃO fazer:** Não fazer deploy; não invocar `generate-ad-image` nem `run-workflow` (geram custo de IA); não criar workflow de teste em produção.
- **Arquivos/objetos esperados:** `supabase/functions/run-workflow/index.ts`; `supabase/functions/generate-ad-image/index.ts`; `supabase/functions/generate-ad-image/idempotency.ts`; `src/hooks/admin/useWorkflows.ts`; `.github/workflows/edge-functions-drift-check.yml`; banco: public.ai_workflows, public.ai_workflow_runs
- **Checklist de conclusão:**
  - [ ] Reconfirmar no HEAD: `grep -c createIdempotencyStore supabase/functions/generate-ad-image/index.ts` → ≥ 1 e `test -f supabase/functions/run-workflow/index.ts` → existe.
  - [ ] list_edge_functions → `run-workflow` presente com status ACTIVE (ou ausência registrada).
  - [ ] get_edge_function('generate-ad-image') → código publicado contém `idempotency` (sim/não registrado).
  - [ ] `gh api repos/adm01-debug/Promo_Gifts_V4/issues/4622/comments --jq '.[-1].body' | grep -c -E 'run-workflow|generate-ad-image'` → número registrado.
  - [ ] `gh run list --repo adm01-debug/Promo_Gifts_V4 --workflow deploy-edge-functions.yml --status success --limit 1 --json createdAt` → data registrada (em 25/12: 08/12).
  - [ ] Resultado registrado no plano + decisão de fluxo (seguir para E047 / fechar item).
  - [ ] Inventário atualizado (só se as duas estiverem publicadas e iguais): MOC-017, B-MOC-03, MOC-065 e MOC-005 → resolvido (E046).
- **Evidência a anexar:** Tabela com versão e data publicada das duas edges e a classificação de cada uma.
- **Rollback:** Não se aplica (somente leitura).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E047 — Publicar `run-workflow` e `generate-ad-image` pela esteira oficial e provar em produção

- **Rastreio:** MOC-017, B-MOC-03, MOC-065, MOC-005; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 2 · depois de: E014, E046 · paralelizável com: E040 a E043, E045, E048 a E051
- **Objetivo de negócio:** A tela de workflows de IA passa a executar de fato e o Magic Up deixa de gerar (e cobrar) duas imagens para o mesmo pedido repetido.
- **Tipo:** codigo-edge · **Risco:** R2 · **Esforço:** P · **Aprovação humana:** sim
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Só roda se a E046 mostrar edge ausente ou antiga. Não há mudança de código: é publicar o que já está na main. Depende de a esteira de deploy voltar a concluir (E014). A prova em produção consome IA paga: 1 execução de workflow e 2 chamadas de geração com a mesma `Idempotency-Key` (a segunda não pode gerar nova cobrança); por isso o teto da prova precisa do aval do dono. A proteção atual vale dentro de uma instância (guarda em memória, 5 min); o dedupe durável está em D71.
- **Escopo — fazer:**
  1. Disparar `deploy-edge-functions.yml` com functions=run-workflow,generate-ad-image (uma aprovação).
  2. Conferir a versão nova em produção e a linha no log de deploy.
  3. Com conta supervisor de teste: criar 1 workflow em /admin/workflows, executar 1 vez, conferir a linha em `ai_workflow_runs` e arquivar o workflow de teste.
  4. No Magic Up: 1 geração e a repetição do mesmo pedido com a mesma chave; conferir a resposta repetida.
- **Escopo — NÃO fazer:** Não publicar por CLI ou MCP; não incluir outras edges no mesmo disparo; não passar do teto de IA aprovado; não deixar workflow de teste ativo.
- **Arquivos/objetos esperados:** `supabase/functions/run-workflow/index.ts`; `supabase/functions/generate-ad-image/index.ts`; `supabase/EDGE_FUNCTIONS_DEPLOY_LOG.md`; `.github/workflows/deploy-edge-functions.yml`; banco: public.ai_workflows, public.ai_workflow_runs, public.ai_usage_logs
- **Checklist de conclusão:**
  - [ ] Reconfirmar: resultado da E046 = 'ausente' ou 'antiga' para ao menos uma das duas (se 'publicadas e iguais', a etapa é cancelada com essa prova).
  - [ ] Aprovação humana registrada (quem/quando), com o teto de chamadas de IA da prova.
  - [ ] Código já na main, sem PR nova: `git log -1 --format=%h -- supabase/functions/run-workflow/index.ts supabase/functions/generate-ad-image/index.ts` → sha registrado.
  - [ ] Run de `deploy-edge-functions.yml` (functions=run-workflow,generate-ad-image) com conclusion=success (id registrado).
  - [ ] `grep -c -E 'run-workflow|generate-ad-image' supabase/EDGE_FUNCTIONS_DEPLOY_LOG.md` maior que o valor anterior (antes e depois registrados).
  - [ ] Deploy de produção confirmado (id do run e versão publicada de cada edge registrados).
  - [ ] `SELECT count(*) FROM public.ai_workflow_runs;` → ≥ 1 depois da execução de teste (em 25/12: 0).
  - [ ] Segunda chamada a `generate-ad-image` com a mesma `Idempotency-Key` → resposta com header `Idempotency-Replayed` (ou HTTP 409 `generation_in_progress`), registrada.
  - [ ] Inventário atualizado: MOC-017, B-MOC-03, MOC-065 e MOC-005 → resolvido (E047).
- **Evidência a anexar:** Id do run, versões publicadas, linha de `ai_workflow_runs` e a resposta repetida do Magic Up.
- **Rollback:** Republicar a versão anterior pelo mesmo workflow a partir do commit anterior; arquivar o workflow de teste.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E048 — Fazer o PDF de comparação sair com a marca do cliente lida do CRM

- **Rastreio:** CRM-015; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 2 · depois de: E041 · paralelizável com: E040, E042 a E047, E049 a E051
- **Objetivo de negócio:** O PDF de comparação que o vendedor exporta passa a sair com o logo e a cor do cliente — hoje sai sempre sem marca.
- **Tipo:** codigo-front · **Risco:** R1 · **Esforço:** P · **Aprovação humana:** não
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** CRM-015 (anexo A: órfão/decisao). Em 12/12 o botão foi ligado (a72b449e, #5100: src/pages/products/ComparePage.tsx:284-288 → src/components/compare/ExportComparisonButton.tsx:96). Confirmado em 25/12: fetchClientBranding (src/lib/pdf/whitelabel-comparison.ts:15-33) lê name, brand_logo_url e brand_color da tabela local companies, que tem 0 linhas (stats.md:502) — a marca nunca sai. Os dados de marca existem no CRM e já chegam ao app pela ponte: src/types/crm.ts:46-52 (logo_url, brand_colors/cores_marca), src/hooks/crm/useCrmCompanies.ts:94 e o extrator extrairHexesDaMarca em src/hooks/assistant/useClientBrandSignals.ts. Na prática depende de os vendedores estarem vinculados ao CRM (E041): se a ponte recusar, o PDF segue neutro.
- **Escopo — fazer:**
  1. Em whitelabel-comparison.ts, trocar a leitura de companies pela leitura da empresa no CRM pela mesma via que useCrmCompanies usa, mapeando logo_url → logo e a primeira cor válida de brand_colors → cor (reusar extrairHexesDaMarca).
  2. Manter PDF neutro quando o cliente não tem marca no CRM e quando a ponte falha (com log), sem travar a exportação.
  3. Teste unitário de fetchClientBranding com 3 casos: com marca, sem marca, erro da ponte.
  4. Conferir em ExportComparisonButton.tsx que o id passado é o id do cliente no CRM (⚠ confirmar na execução qual id a tela de comparação tem em mãos).
- **Escopo — NÃO fazer:** Não popular a tabela local companies; não redesenhar o PDF; não alterar a ponte crm-db-bridge.
- **Arquivos/objetos esperados:** `src/lib/pdf/whitelabel-comparison.ts`; `src/components/compare/ExportComparisonButton.tsx`; `src/pages/products/ComparePage.tsx`; `src/types/crm.ts`; `src/hooks/crm/useCrmCompanies.ts`; `src/hooks/assistant/useClientBrandSignals.ts`; banco: public.companies (0 linhas; deixa de ser lida por este fluxo)
- **Checklist de conclusão:**
  - [ ] Evidência reconfirmada no HEAD: `rg -n "companies" src/lib/pdf/whitelabel-comparison.ts` → 1 ou mais ocorrências; se 0, fechar como 'resolvido por terceiros' com o commit
  - [ ] Depois da mudança: `rg -n "from\('companies'\)" src/lib/pdf/whitelabel-comparison.ts` → 0 ocorrências
  - [ ] `npx vitest run src/lib/pdf` → os 3 casos novos de fetchClientBranding aprovados
  - [ ] CI da PR verde (id do run registrado)
  - [ ] PR mergeada na main
  - [ ] Deploy de produção confirmado (id/URL registrado)
  - [ ] Em produção, para 1 cliente com logo_url preenchido no CRM: a chamada da ponte responde 200 com logo_url não nulo e o PDF exportado traz o logo no cabeçalho (captura anexada, sem nome do cliente no repositório)
  - [ ] Inventário atualizado: CRM-015 → resolvido (E048)
- **Evidência a anexar:** Link da PR, id do deploy, saída do vitest, captura do PDF.
- **Rollback:** Reverter a PR.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E049 — Mostrar o botão "Entrar com Google" só quando o login com Google estiver ligado

- **Rastreio:** AUT-039, AUT-051; origem 11/10: A01:RP-027, A02:FD-033, A06:DB-065
- **Onda / ordem:** Onda 2 · depois de: E032 · paralelizável com: E040 a E048, E050, E051
- **Objetivo de negócio:** O vendedor deixa de clicar num botão que termina em erro na primeira tela do sistema.
- **Tipo:** codigo-front · **Risco:** R1 · **Esforço:** P · **Aprovação humana:** não
- **Decisão pendente:** D21
- **Contexto mínimo:** src/pages/auth/Auth.tsx:694 monta <SocialLoginButtons> sem condição; o componente (src/components/auth/SocialLoginButtons.tsx) já trata o erro 'provider is not enabled', ou seja, só avisa depois do clique. O catálogo registra 0 contas Google em produção. AUT-051 pede um teste ligando provedor habilitado a botão exibido.
- **Escopo — fazer:**
  1. Ler external.google do endpoint público de configuração do login, com cache na sessão.
  2. Exibir o botão e o separador "ou" só quando o valor for verdadeiro; em falha de leitura, não exibir.
  3. Escrever o teste de contrato: provedor desligado → sem botão; ligado → com botão.
- **Escopo — NÃO fazer:** Não remover o componente nem a página de retorno do SSO; não ligar o provedor; não mexer no login por senha.
- **Arquivos/objetos esperados:** `src/pages/auth/Auth.tsx`; `src/components/auth/SocialLoginButtons.tsx`; `src/components/auth/__tests__/SocialLoginButtons.test.tsx`
- **Checklist de conclusão:**
  - [ ] Resultado de external.google registrado em E032; se já for true e o dono confirmar o uso, fechar como "resolvido por terceiros" com 1 login Google de prova
  - [ ] `npx vitest run src/components/auth src/pages/auth` → 0 falhas, com os 2 casos novos
  - [ ] PR mergeada na main
  - [ ] Deploy de produção confirmado (id/URL registrado)
  - [ ] Produção: /auth sem o botão do Google enquanto external.google = false (captura registrada) e login por e-mail e senha funcionando
  - [ ] Inventário atualizado: AUT-039 → resolvido (E049); AUT-051 → resolvido (E032 + E049)
- **Evidência a anexar:** Link da PR, id do deploy, captura da tela.
- **Rollback:** Reverter a PR.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E050 — Provar uma vez, com conta descartável, que o pedido de exclusão de dados (LGPD) funciona

- **Rastreio:** AUT-019; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 2 · depois de: E004 · paralelizável com: E040 a E049, E051
- **Objetivo de negócio:** A empresa consegue mostrar que atende o pedido de um titular de dados.
- **Tipo:** dados · **Risco:** R3 · **Esforço:** P · **Aprovação humana:** sim
- **Decisão pendente:** D01
- **Contexto mínimo:** A edge anonymize-user (supabase/functions/anonymize-user/index.ts) limpa perfil, tentativas de login e consentimentos, troca os dados da conta, bane e encerra sessões; o botão está no menu do usuário (src/components/layout/Header.tsx:51). A auditoria dá como fechado no código e sem nenhuma execução registrada.
- **Escopo — fazer:**
  1. Criar uma conta descartável sem dado de negócio, com autorização do dono.
  2. Entrar, aceitar os termos (gera linha de consentimento) e pedir a exclusão pela tela.
  3. Conferir o banco e tentar entrar de novo.
  4. Registrar o recibo em docs/LGPD.md, sem dado pessoal.
- **Escopo — NÃO fazer:** Não usar conta de pessoa real; não apagar a linha de auditoria; não alterar a função.
- **Arquivos/objetos esperados:** `supabase/functions/anonymize-user/index.ts`; `src/components/privacy/AnonymizeAccountDialog.tsx`; `docs/LGPD.md`; banco: auth.users, public.profiles, public.login_attempts, public.consent_logs, public.admin_audit_log
- **Checklist de conclusão:**
  - [ ] Estado anterior registrado (saída da consulta de conferência antes da mudança)
  - [ ] Aprovação humana registrada (quem/quando)
  - [ ] Identificador interno da conta descartável registrado (sem e-mail)
  - [ ] Resposta da função → HTTP 200 com "anonymized": true
  - [ ] Perfil da conta: is_active = false e nome, e-mail e telefone originais ausentes
  - [ ] `select count(*) from public.login_attempts where user_id = <id>` → 0 e `select count(*) from public.consent_logs where user_id = <id>` → 0
  - [ ] `select banned_until > now() from auth.users where id = <id>` → true e `select count(*) from auth.sessions where user_id = <id>` → 0
  - [ ] Nova tentativa de login com a mesma senha → recusada
  - [ ] Linha da operação presente em admin_audit_log
  - [ ] Recibo em docs/LGPD.md com data; PR mergeada na main
  - [ ] Inventário atualizado: AUT-019 → resolvido (E050)
- **Evidência a anexar:** Resposta da função, saída das consultas, recibo.
- **Rollback:** A conta descartável fica anonimizada; não há dado real a desfazer.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E051 — Fazer os botões 'PDF' da revista dizerem o que fazem (abrem a impressão do navegador)

- **Rastreio:** MAG-003; origem 11/10: A05:MG-002, A05:MG-003, A05:ME-020, A05:ME-045
- **Onda / ordem:** Onda 2 · depois de: E004 · paralelizável com: E040 a E050
- **Objetivo de negócio:** Quem clica em 'PDF' ou 'Baixar PDF' na revista deixa de esperar um arquivo e passa a saber que vai abrir a impressão para salvar como PDF.
- **Tipo:** codigo-front · **Risco:** R1 · **Esforço:** P · **Aprovação humana:** não
- **Decisão pendente:** D36
- **Contexto mínimo:** Não existe PDF de revista gerado no servidor (título público de MAG-003; a evidência da auditoria é omitida e é conferida na E012). No HEAD: `src/pages/magazine/MagazineEditorPage.tsx:310` (`openPrint`), `:484-488` e `:571-575` (botão 'PDF' com ícone de download); `src/pages/magazine/PublicMagazineView.tsx:376` e `:500-501` ('Baixar PDF' → `/magazine/print?token=`); `src/pages/magazine/MagazinePrintPage.tsx:60` chama `window.print()` e `:112` já diz 'Salvar como PDF'. D36 decide se haverá PDF no servidor (projeto à parte); esta etapa só corrige o texto e, pela regra de `se_sem_resposta`, roda mesmo sem resposta. **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5815 (Toca `src/routes/__tests__/magazine-print-public.integration.test.tsx`; pode precisar do texto novo.); #5599 (Rascunho que toca o mesmo teste de impressão pública da revista.); #5701 (Rascunho que toca `supabase/functions/magazine-public-view/index.ts`; sem sobreposição de arquivo.). A #5815 substituiu a #5592 em 25/12.
- **Escopo — fazer:**
  1. Trocar rótulo e ícone dos botões do editor e da vista pública para 'Imprimir / salvar PDF' (ícone de impressora), com `aria-label` igual.
  2. Atualizar os testes que procuram o texto antigo.
- **Escopo — NÃO fazer:** Não criar edge, bucket nem serviço de PDF; não mudar a página de impressão; não mexer nas permissões da revista.
- **Arquivos/objetos esperados:** `src/pages/magazine/MagazineEditorPage.tsx`; `src/pages/magazine/PublicMagazineView.tsx`; `src/pages/magazine/MagazinePrintPage.tsx`
- **Checklist de conclusão:**
  - [ ] Reconfirmar no HEAD: `grep -c 'Baixar PDF' src/pages/magazine/PublicMagazineView.tsx` → ≥ 1 (se 0, fechar como 'resolvido por terceiros' com o sha).
  - [ ] Depois da mudança: `grep -rl 'Baixar PDF' src/pages/magazine | wc -l` → 0.
  - [ ] `npx vitest run src/pages/magazine` → 0 falhas.
  - [ ] `npm run typecheck` → exit 0.
  - [ ] PR mergeada na main.
  - [ ] Deploy de produção confirmado (id/URL registrado).
  - [ ] Em produção, na vista pública de uma revista publicada: o botão mostra 'Imprimir / salvar PDF' e o clique abre `/magazine/print` (trace registrado).
  - [ ] Inventário atualizado: MAG-003 → resolvido (E051) se o dono respondeu B em D36; sem resposta, MAG-003 → parcial (rótulo corrigido; PDF no servidor aguarda D36).
- **Evidência a anexar:** PR mergeada, id do deploy e trace do botão em produção.
- **Rollback:** Reverter a PR.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E052 — Verificação da onda 2: o que o cliente e o vendedor veem

- **Rastreio:** 23 IDs — AUT-019, AUT-039, AUT-044, AUT-051, AUT-089, B-CAT-05, B-INF-01, B-MOC-03, B-X-23, CAT-020, CRM-015, CRM-018, EDG-022, INF-002, INF-008, INF-011, INF-015, MAG-003, MOC-005, MOC-017, MOC-065, TST-001, TST-023
- **Onda / ordem:** Onda 2 · depois de: E040 a E051 (concluídas ou marcadas ⛔) · paralelizável com: nenhuma
- **Objetivo de negócio:** O dono sabe o que a onda 2 entregou de verdade, com prova, e o que ficou parado e por quê.
- **Tipo:** verificacao · **Risco:** R0 · **Esforço:** P · **Aprovação humana:** não
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Fecha a onda 2 (E040 a E051). Etapa bloqueada por decisão, por anexo privado ou por PR de terceiro não segura a onda: ela entra no relatório como ⛔, com o motivo, e a onda seguinte começa.
- **Escopo — fazer:**
  1. Para cada etapa concluída de E040 a E051, repetir o último item de comportamento do checklist dela.
  2. Conferir se a linha da etapa no CSV e os IDs na matriz estão com o mesmo estado.
  3. Escrever o resumo da onda em até 10 linhas, em linguagem de negócio.
- **Escopo — NÃO fazer:** Não corrigir falha encontrada: reabrir a etapa como ↩ ou registrar em "Achados fora de escopo".
- **Arquivos/objetos esperados:** `docs/plano-execucao-2026-12-25/PLANO_200_ETAPAS.md`; `docs/plano-execucao-2026-12-25/plano_200_etapas.csv`
- **Checklist de conclusão:**
  - [ ] Tabela E040 a E051 × estado × prova sem célula vazia
  - [ ] `awk -F, 'NR>1' docs/plano-execucao-2026-12-25/plano_200_etapas.csv` das etapas da onda → 0 com status "pendente" ou "em andamento"
  - [ ] Loja em produção responde: `curl -s -o /dev/null -w "%{http_code}" https://www.promogifts.com.br` → 200 (data e hora registradas)
  - [ ] Falhas encontradas: 0, ou cada uma ligada à etapa reaberta
  - [ ] Resultado registrado no plano + decisão de fluxo (seguir para a onda seguinte / reabrir etapa)
  - [ ] Inventário atualizado: cada ID da linha de rastreio com o estado final da onda
- **Evidência a anexar:** Tabela da onda e resumo de até 10 linhas.
- **Rollback:** Não se aplica (somente leitura).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### Onda 3 — Dado certo na tela

_Parar de mostrar dado simulado, vazio ou errado como se fosse real._

### E053 — Avisar no topo do Cliente 360 quando score e sugestões são simulados

- **Rastreio:** BI-001; origem 11/10: A01:RP-042, A10:CD-005, A10:CD-024
- **Onda / ordem:** Onda 3 · depois de: E004 · paralelizável com: E054 a E066
- **Objetivo de negócio:** O vendedor deixa de ler score de saúde e sugestões de exemplo como se fossem o histórico real do cliente.
- **Tipo:** codigo-front · **Risco:** R1 · **Esforço:** P · **Aprovação humana:** não
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Anexo A l.145: ClientHealthHero.tsx sem isMock enquanto os hooks caem no mock. Confirmado em 25/12: rg isMock em src/components/bi/ClientHealthHero.tsx = 0; o hero consome useClientAffinity (:81) e useClientCategoryAffinity (:83); os hooks devolvem isMock: true no fallback (useClientAffinity.ts:126,182; useClientCategoryAffinity.ts:88,113); os irmãos já avisam (ClientSeasonalityHeatmap.tsx:118-122, ClientAffinityProducts.tsx:44-56, ClientCategoryRadar.tsx:168,231). Regra do PO já registrada: docs/pendencias/_regras-de-negocio.md item 6. É o caminho 'se sem resposta' da D51; não depende dela. **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5589 (mesmo domínio (BI), outros arquivos (Opportunities, CommercialIntelligencePage); sem sobreposição).
- **Escopo — fazer:**
  1. Em ClientHealthHero.tsx, derivar um único sinal de dado simulado a partir do retorno dos dois hooks (⚠ confirmar na execução o formato: affinity.data?.isMock e clientCats.isMock) e renderizar um Badge 'Dados simulados (cliente sem histórico)' no cabeçalho do hero
  2. Teste de componente com 2 casos: hooks com isMock true mostram o selo; com isMock false não mostram
  3. Typecheck, lint, teste; PR; merge; conferir deploy
- **Escopo — NÃO fazer:** Não trocar o mock por tela vazia (é a opção B da decisão); não alterar os 3 hooks nem src/lib/bi/mockData.ts; não tocar CommercialIntelligencePage.tsx (PR #5589).
- **Arquivos/objetos esperados:** `src/components/bi/ClientHealthHero.tsx`; `src/hooks/bi/useClientAffinity.ts`; `src/hooks/bi/useClientCategoryAffinity.ts`
- **Checklist de conclusão:**
  - [ ] rg -n 'isMock' src/components/bi/ClientHealthHero.tsx → 1 ocorrência ou mais
  - [ ] npx vitest run src/components/bi → 0 falhas, incluindo os 2 casos novos
  - [ ] npm run qa:typecheck sem erro novo nos arquivos tocados
  - [ ] PR mergeada na main
  - [ ] Deploy de produção confirmado (id/URL registrado)
  - [ ] Produção: em /ferramentas/bi (sessão do usuário E2E), para um cliente sem histórico, o DOM do hero contém 'Dados simulados'
  - [ ] Inventário atualizado: BI-001 → selo entregue (E053); o item só fecha com a resposta de D51
- **Evidência a anexar:** Link da PR, id do deploy, saída do vitest e trecho do DOM.
- **Rollback:** Revert do commit de merge.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E054 — Medir as pendências fiscais do catálogo: NCM sem IPI, produto ativo sem NCM e alerta de divergência de schema

- **Rastreio:** CAT-008, CAT-009; origem 11/10: A07:IN-040
- **Onda / ordem:** Onda 3 · depois de: E002 · paralelizável com: E053, E055 a E057, E060 a E066
- **Objetivo de negócio:** O dono e o contador recebem a lista exata do que falta de dado fiscal, em vez de um número de dezembro.
- **Tipo:** verificacao · **Risco:** R0 · **Esforço:** P · **Aprovação humana:** não
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** CAT-008 (anexo A l.168): 215 de 261 códigos NCM sem ipi_rate e nenhum com fonte TIPI. CAT-009 (anexo A l.169; evidência omitida no catálogo; medição pública em _p1-revalidado l.1531-1536): alerta PRODUCTS_NO_NCM (critical) com 71 a 74 produtos ativos e SCHEMA_DRIFT_DETECTED contra a baseline certificada. Em 25/12 o retrato confirma a estrutura (ncm_codes.ipi_rate e .source; products.ncm_id e .ipi_rate; view v_system_alerts com colunas codigo, severidade, mensagem, detalhe), mas não os números. Mudança desde 14/12: 20261225200000 (IPI por variação segue o fornecedor) — pode reduzir o impacto do NCM sem IPI; medir.
- **Escopo — fazer:**
  1. SQL A: select count(*) as total, count(*) filter (where ipi_rate is null) as sem_ipi, count(*) filter (where source like 'tipi_%') as fonte_tipi from public.ncm_codes
  2. SQL B: select n.code, count(*) as produtos_ativos from public.products p join public.ncm_codes n on n.id = p.ncm_id where p.is_active and n.ipi_rate is null and p.ipi_rate is null group by 1 order by 2 desc
  3. SQL C: select count(*) from public.products where is_active and ncm_id is null
  4. SQL D: select codigo, severidade, detalhe from public.v_system_alerts where codigo in ('PRODUCTS_NO_NCM', 'SCHEMA_DRIFT_DETECTED')
  5. Exportar a lista da SQL B (NCM x quantidade de produtos) e a lista de ids da SQL C para o dono/contador
- **Escopo — NÃO fazer:** Não gravar alíquota nem NCM; não recertificar baseline; não ler nem expor preço de custo.
- **Arquivos/objetos esperados:** nenhum arquivo do repositório (etapa somente leitura no banco ou em painel); banco: public.ncm_codes, public.products (ncm_id, ipi_rate, is_active), view public.v_system_alerts, public.schema_signature_drift_log
- **Checklist de conclusão:**
  - [ ] SQL A, B, C e D executadas e saídas registradas
  - [ ] Lista 'NCM sem IPI com produto ativo' entregue ao dono (arquivo anexado ao plano)
  - [ ] Lista de produtos ativos sem NCM entregue ao dono (ids e nomes)
  - [ ] Resultado registrado no plano + decisão de fluxo: sem_ipi com produto ativo > 0 → D13 e E169; ativos sem NCM > 0 ou drift aceso → D52; tudo zerado → Inventário atualizado: CAT-008 e CAT-009 → resolvido (E054)
- **Evidência a anexar:** Saída das 4 consultas e os dois arquivos de lista.
- **Rollback:** Não se aplica (somente leitura).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E055 — Procurar sinais de uso indevido passado nas 4 rotinas de AUT-034

- **Rastreio:** AUT-034; origem 11/10: A06:DB-069
- **Onda / ordem:** Onda 3 · depois de: E003 · paralelizável com: E053, E054, E056 a E066
- **Objetivo de negócio:** O dono sabe se houve uso fora do padrão antes da correção.
- **Tipo:** verificacao · **Risco:** R0 · **Esforço:** P · **Aprovação humana:** não
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Título público: 'auditoria retroativa de abuso nas 4 RPCs authenticated' (A06 DB-069). A correção foi tratada em item próprio; ninguém olhou para trás. O roteiro exato está no anexo privado.
- **Escopo — fazer:**
  1. Com o anexo, montar as consultas somente leitura das 4 rotinas no período anterior à correção.
  2. Contar registros que fogem do padrão (autor diferente da sessão, volume, horário).
  3. Entregar os achados ao dono em privado.
- **Escopo — NÃO fazer:** Não publicar nome de usuário, rotina nem forma de uso; não corrigir dado nesta etapa.
- **Arquivos/objetos esperados:** nenhum arquivo do repositório (etapa somente leitura no banco ou em painel); banco: objetos indicados no anexo privado, public.admin_audit_log
- **Checklist de conclusão:**
  - [ ] 4 consultas executadas, uma por rotina, com contagem total e contagem suspeita registradas
  - [ ] Período coberto registrado (início e data da correção de cada rotina; se alguma ainda não foi corrigida, parar e avisar o dono)
  - [ ] Achados nominais entregues ao dono em privado (data registrada)
  - [ ] Resultado registrado no plano + decisão de fluxo (0 suspeitos → fechar item; suspeitos > 0 → decisão do dono sobre correção do dado)
  - [ ] Inventário atualizado: AUT-034 → resolvido (E055)
- **Evidência a anexar:** Contagens por rotina.
- **Rollback:** Não se aplica (somente leitura).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E056 — Fazer as funções de servidor registrarem log só pelo registrador que esconde dado pessoal

- **Rastreio:** AUT-057; origem 11/10: A09:PC-033
- **Onda / ordem:** Onda 3 · depois de: E014 · paralelizável com: E053 a E055, E057 a E066
- **Objetivo de negócio:** E-mail, CPF e telefone de cliente deixam de poder aparecer nos registros técnicos.
- **Tipo:** codigo-edge · **Risco:** R2 · **Esforço:** M · **Aprovação humana:** não
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** O registrador central (_shared/structured-logger.ts) mascara tudo desde 13/12, com 10 testes. Fora dele, contei em 25/12 300 chamadas de console.* em 64 edges (sem testes e sem _shared); as maiores: expert-chat 28, crm-db-bridge 22, cleanup-novelties 17, generate-ad-image 12. O anexo A dizia 110 em 68, com outro critério. **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5730 (altera 6 edges de login e um helper); #5701 (altera log-login-attempt); #5798 (altera expert-chat/index.ts).
- **Escopo — fazer:**
  1. Trocar as chamadas por createStructuredLogger, mantendo nível e mensagem.
  2. Começar pelas que recebem pessoa ou cliente (expert-chat, crm-db-bridge, webhook-dispatcher, visual-search) e seguir com o resto na mesma PR.
  3. Criar o teste que falha se uma edge usar console.* direto.
  4. Publicar em lote pela esteira.
- **Escopo — NÃO fazer:** Não mudar comportamento, resposta ou nível de log; não mexer no registrador; não tocar nas edges das PRs #5730 e #5701 enquanto estiverem abertas (entram numa segunda rodada da mesma PR).
- **Arquivos/objetos esperados:** `supabase/functions/_shared/structured-logger.ts`; `supabase/functions/expert-chat/index.ts`; `supabase/functions/crm-db-bridge/index.ts`
- **Checklist de conclusão:**
  - [ ] Reconfirmar a contagem no HEAD: `rg -c "console\.(log|error|warn|info|debug)" supabase/functions --glob "!**/*test*" --glob "!**/_shared/**" --glob "!**/tests/**"` (25/12: 300 em 64 pastas)
  - [ ] Mesmo comando depois da mudança → 0 ocorrências (ou só as edges com PR aberta, listadas)
  - [ ] `deno test supabase/functions/_shared/structured-logger.test.ts` → 0 falhas; teste novo da trava → 0 falhas
  - [ ] PR mergeada na main
  - [ ] Run do deploy-edge-functions.yml = success para as edges alteradas (id registrado)
  - [ ] Produção: log de 1 chamada do expert-chat com e-mail no texto mostra [masked:email]
  - [ ] Inventário atualizado: AUT-057 → resolvido (E056)
- **Evidência a anexar:** Contagem antes/depois, id do deploy, linha de log mascarada.
- **Rollback:** Reverter a PR e publicar de novo.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E057 — Contar o que o Bloco 0 deixou por fazer nos dados (vínculo de padronização, categoria principal, link de aprovação)

- **Rastreio:** BD-003, BD-048, BD-053, BD-057, BD-069; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 3 · depois de: E002 · paralelizável com: E053 a E056, E060 a E063, E065, E066
- **Objetivo de negócio:** Fica medido se os produtos sem vínculo de padronização e sem categoria principal foram mesmo corrigidos — é o que faz produto sumir do filtro por categoria.
- **Tipo:** verificacao · **Risco:** R0 · **Esforço:** P · **Aprovação humana:** não
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Anexo A l.122 (BD-048: 867 produtos sem vínculo em 13/12), l.125 (BD-053: metas 6 e 0, medidos 867 e 583), l.129 (BD-057) e l.88 (BD-003). Em 25/12 as versões 20260928212000, 20260928213000, 20261008230000 e 20261221090000 estão no ledger; fn_promote_padronizacao do retrato grava padronizacao_id no INSERT e no UPDATE; mockup_approval_links não tem policy para anon; existe public._bkp_products_padronizacao_id_20261209150000 com cerca de 870 linhas e _bkp_products_padronizacao_id_20261221 com 0 (stats.md). A 20260928213000 consta no ledger com statements vazios (registrada no lote) — não há prova de que o UPDATE rodou. O retrato não traz contagem de dados: ⚠ medir ao vivo. **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5802 (reescreve 20260928213000 e outras migrations do Bloco 0 já registradas); #5770 (colunas de products no replay; mesma tabela); #5736 (idem).
- **Escopo — fazer:**
  1. Contar produtos com padronizacao_id nulo e, desses, quantos têm padronização promovida apontando para eles (meta do Bloco 0: 6 e 0).
  2. Contar produtos com main_category_id nulo e category_id preenchido (meta: 0).
  3. Conferir que fn_promote_padronizacao ao vivo contém as duas gravações de padronizacao_id.
  4. Conferir que mockup_approval_links segue sem policy para anon.
  5. Registrar os números e decidir: se alguma contagem ficou acima da meta, seguir para E058; senão fechar os itens.
- **Escopo — NÃO fazer:** Não executar UPDATE; não reaplicar as migrations de setembro; não apagar as tabelas _bkp_.
- **Arquivos/objetos esperados:** `supabase/migrations/20260928212000_fix_products_padronizacao_backlink.sql`; `supabase/migrations/20260928213000_backfill_products_main_category_id.sql`; `supabase/migrations/20261221090000_fn_promote_padronizacao_backlink_restaurado.sql`; `supabase/migrations/20261008230000_restringir_anon_mockup_approval_links.sql` ⚠ confirmar; banco: public.products, public.produtos_padronizacao, função fn_promote_padronizacao, public.mockup_approval_links (policies)
- **Checklist de conclusão:**
  - [ ] Reconfirmar a evidência: `select count(*) from public.products where padronizacao_id is null` → valor registrado (13/12: 867; meta: 6)
  - [ ] `select count(*) from public.products p join public.produtos_padronizacao pp on pp.product_id=p.id where p.padronizacao_id is null` → valor registrado (meta: 0; ⚠ acrescentar o filtro de status 'promoted' com o nome real da coluna)
  - [ ] `select count(*) from public.products where main_category_id is null and category_id is not null` → valor registrado (13/12: 583; meta: 0)
  - [ ] `select pg_get_functiondef('public.fn_promote_padronizacao'::regproc) like '%padronizacao_id%'` → true (⚠ usar a assinatura completa se houver sobrecarga)
  - [ ] `select count(*) from pg_policies where schemaname='public' and tablename='mockup_approval_links' and 'anon'=any(roles)` → 0
  - [ ] Resultado registrado no plano + decisão de fluxo (alguma contagem acima da meta → seguir para E058 / todas na meta → fechar itens)
  - [ ] Inventário atualizado: BD-003 → resolvido (E057); BD-057 → resolvido (E057); e, se as metas estiverem atingidas, BD-048 → resolvido (E057); BD-053 → resolvido (E057); BD-069 → resolvido (E057)
- **Evidência a anexar:** Saída das 5 queries registrada no plano.
- **Rollback:** Não se aplica (somente leitura).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E058 — Se a contagem do Bloco 0 ficou acima da meta: escrever a correção de dados que faltou, com versão nova

- **Rastreio:** BD-048, BD-053, BD-069; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 3 · depois de: E057 · paralelizável com: E053, E055, E056, E060 a E063, E065, E066
- **Objetivo de negócio:** Produtos que ficaram sem categoria principal ou sem vínculo de padronização voltam a aparecer certo no filtro e no SEO.
- **Tipo:** banco-migration · **Risco:** R3 · **Esforço:** P · **Aprovação humana:** sim
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Etapa condicional ao resultado de E057. As migrations de setembro (20260928212000 e 20260928213000) já estão no ledger e não podem ser reaplicadas nem editadas ('Nunca reeditar este arquivo', nos dois cabeçalhos). Se o UPDATE não rodou, a correção é uma migration nova com o mesmo WHERE, backup das linhas afetadas e pós-checagem que aborta se sobrar resíduo. **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5802 (reescreve as migrations de setembro que esta etapa proíbe editar).
- **Escopo — fazer:**
  1. Usar os números de E057 para delimitar o que falta (categoria principal e/ou vínculo de padronização).
  2. Escrever migration nova que: grava as linhas afetadas numa tabela de arquivo em archive (sem acesso para anon/authenticated), aplica o mesmo UPDATE das migrations de setembro com app.write_source='pipeline' e app.bulk_import_mode='true', e aborta se sobrar resíduo.
  3. Escrever o rollback a partir da tabela de arquivo e abrir a PR.
- **Escopo — NÃO fazer:** Não editar nem reaplicar 20260928212000/20260928213000; não mudar o corpo de fn_promote_padronizacao; não tocar nos 6 produtos anteriores ao Medallion que a migration de setembro deixa de fora de propósito; não aplicar.
- **Arquivos/objetos esperados:** `supabase/migrations/<nova>_bloco0_dados_que_faltaram.sql` ⚠ confirmar; `supabase/rollbacks/<nova>_rollback.sql` ⚠ confirmar; `supabase/migrations/20260928212000_fix_products_padronizacao_backlink.sql`; `supabase/migrations/20260928213000_backfill_products_main_category_id.sql`; banco: public.products, public.produtos_padronizacao, archive.<tabela de arquivo nova>
- **Checklist de conclusão:**
  - [ ] Reconfirmar a evidência: contagens de E057 repetidas no dia → alguma acima da meta (se todas na meta: fechar como 'resolvido por terceiros' com a saída)
  - [ ] Migration nova contém backup em archive antes do UPDATE e REVOKE ALL da tabela de arquivo para PUBLIC, anon e authenticated
  - [ ] Migration nova contém pós-checagem que faz RAISE se a contagem pós-UPDATE for maior que a meta
  - [ ] `git diff --stat origin/main -- supabase/migrations/20260928212000_fix_products_padronizacao_backlink.sql supabase/migrations/20260928213000_backfill_products_main_category_id.sql` → vazio
  - [ ] Cabeçalho `-- Rollback:` e arquivo de rollback presentes; CI da PR verde (Gate 1.3)
  - [ ] PR aberta (número registrado), sem merge, aguardando aprovação do dono
  - [ ] Aprovação humana registrada (quem/quando) antes de qualquer merge ou aplicação; sem ela, a PR fica aberta
  - [ ] Inventário atualizado: BD-048, BD-053, BD-069 → parcial (E058); o fechamento depende de E059
- **Evidência a anexar:** Link da PR e contagens que a justificam.
- **Rollback:** Fechar a PR; nada foi aplicado.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E059 — Aplicar a correção de dados do Bloco 0 e conferir as metas 6 e 0

- **Rastreio:** BD-048, BD-053, BD-069; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 3 · depois de: E016, E058 · paralelizável com: E053, E055, E056, E060, E062 a E064, E066
- **Objetivo de negócio:** As metas do Bloco 0 ficam atingidas e registradas.
- **Tipo:** banco-aplicacao · **Risco:** R3 · **Esforço:** P · **Aprovação humana:** sim
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Etapa condicional: só existe se a E058 abriu PR. O workflow sempre faz checkout da main (db-apply-migration.yml:81) e exige o campo approved_by (:105-114): a PR da migration precisa estar mergeada antes do disparo.
- **Escopo — fazer:**
  1. Com a aprovação do dono, mergear a PR da E058 e disparar db-apply-migration.yml com a versão e approved_by.
  2. Repetir as contagens de E057.
  3. Abrir o filtro por categoria do catálogo para uma categoria que tinha produto sem categoria principal e conferir que ele aparece.
- **Escopo — NÃO fazer:** Não aplicar por MCP/painel; não rodar UPDATE manual para 'completar'.
- **Arquivos/objetos esperados:** `.github/workflows/db-apply-migration.yml`; `supabase/MIGRATIONS_SYNC_LOG.md`; banco: public.products, archive.<tabela de arquivo nova>, supabase_migrations.schema_migrations
- **Checklist de conclusão:**
  - [ ] Estado anterior/backup registrado: contagens de E057 imediatamente antes e nome da tabela de arquivo criada pela migration
  - [ ] Aprovação humana registrada (quem/quando)
  - [ ] PR mergeada na main
  - [ ] Deploy de produção confirmado (id/URL registrado): run do db-apply-migration.yml com conclusion success
  - [ ] Versão no ledger (query → 1) e recibo em MIGRATIONS_SYNC_LOG.md
  - [ ] `select count(*) from public.products where main_category_id is null and category_id is not null` → 0
  - [ ] `select count(*) from public.products where padronizacao_id is null` → 6 (ou o número justificado na PR)
  - [ ] Comportamento observado em produção: chamada do filtro por categoria devolve um dos produtos corrigidos (id registrado)
  - [ ] Inventário atualizado: BD-048 → resolvido (E059); BD-053 → resolvido (E059); BD-069 → resolvido (E059)
- **Evidência a anexar:** Id da run, recibo, contagens antes/depois.
- **Rollback:** Arquivo de rollback da E058 (restaura a partir da tabela de arquivo), como migration compensatória pela mesma esteira.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E060 — Escrever a migration que faz o banco calcular o acréscimo do orçamento linha a linha, igual à tela

- **Rastreio:** ORC-024; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 3 · depois de: E004 · paralelizável com: E053 a E059, E062, E064 a E066
- **Objetivo de negócio:** O total gravado no banco passa a bater, centavo por centavo, com o total que o vendedor vê na tela e que sai no PDF.
- **Tipo:** banco-migration · **Risco:** R3 · **Esforço:** M · **Aprovação humana:** sim
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** ORC-024 foi dado como resolvido em 13/12 pela entrega do relatório, mas o próprio relatório deixa a causa em aberto: docs/quotes/relatorio-total-divergente.md:73 'Aberto: alinhar fn_quotes_recalc_subtotal_from_items'. Confirmado em 25/12 no retrato do banco: a função aplica o acréscimo sobre a soma (`_new_subtotal := ROUND(_real_subtotal * (1 + _markup / 100.0), 2)`, com teto `LEAST(50, …)`), enquanto a tela arredonda linha a linha (src/hooks/quotes/quoteHelpers.ts:62-74, calculateMarkedSubtotal com roundMoney/sumMoney). A diferença aparece em orçamento com acréscimo e mais de 1 item. public.quotes tem 8 linhas (stats.md). **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5528 (liga suítes SQL no deploy-gates; a suíte nova de paridade deve entrar lá depois).
- **Escopo — fazer:**
  1. Localizar a definição vigente da função: `rg -l "fn_quotes_recalc_subtotal_from_items" supabase/migrations | sort | tail -1` e conferir com o corpo em produção (SQL só leitura, pg_get_functiondef).
  2. Nova migration em supabase/migrations/ (nome sugerido: <timestamp>_quotes_recalc_markup_linha_a_linha.sql): CREATE OR REPLACE com a mesma assinatura, mesmo dono, SECURITY e search_path, mantendo o teto LEAST(50, …); trocar só o cálculo do subtotal com acréscimo pela soma de ROUND(total_da_linha * (1 + _markup / 100.0), 2) por item.
  3. Arquivo de rollback com o corpo anterior copiado do passo 1, no padrão de docs/agentes/banco-migrations.md.
  4. Teste de paridade em Postgres descartável (molde tests/sql/quote-discount-invariant): 3 orçamentos sintéticos — 1 item; 3 itens com acréscimo de 7,5%; 3 itens com acréscimo acima do teto — com o subtotal esperado fixo no teste, calculado pela regra da tela.
  5. Abrir a PR com migration + rollback + teste e deixá-la para aprovação do dono; não aplicar.
- **Escopo — NÃO fazer:** Não alterar o cálculo do desconto nem o teto de 50; não mexer no front; não recalcular orçamentos já gravados dentro da migration; não aplicar por MCP nem painel.
- **Arquivos/objetos esperados:** `docs/quotes/relatorio-total-divergente.md`; `src/hooks/quotes/quoteHelpers.ts`; `scripts/audit-quote-totals.sql`; `docs/agentes/banco-migrations.md`; `supabase/migrations/<timestamp>_quotes_recalc_markup_linha_a_linha.sql` ⚠ confirmar; `tests/sql/quote-recalc-parity/run-tests.py` ⚠ confirmar; banco: função public.fn_quotes_recalc_subtotal_from_items, trigger trg_quotes_recalc_from_items (public.quote_items), public.quotes
- **Checklist de conclusão:**
  - [ ] `rg -n "LEAST\(50" <migration nova>` → 1 ocorrência (teto preservado)
  - [ ] `rg -c "ROUND\(" <migration nova>` ≥ 1 dentro de um agregado por item (SUM sobre quote_items) — trecho citado na PR
  - [ ] Arquivo de rollback presente e com o cálculo antigo: `rg -n "_real_subtotal \* \(1 \+ _markup" <rollback>` → 1 ocorrência
  - [ ] `python3 tests/sql/quote-recalc-parity/run-tests.py --output-dir work/quote-recalc-parity-sql` → 3/3 casos, código 0
  - [ ] Portões de migration da PR verdes (id do run registrado)
  - [ ] Aprovação humana registrada (quem/quando) na PR
  - [ ] PR mergeada na main
  - [ ] Decisão de fluxo registrada: seguir para E061 (aplicação)
  - [ ] Inventário atualizado: ORC-024 → parcial (E060); o fechamento depende de E061
- **Evidência a anexar:** Link da PR; relatório do teste de paridade; id do run dos portões.
- **Rollback:** Antes de aplicada: reverter a PR. Depois de aplicada: ver rollback de E061.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E061 — Aplicar em produção a migration do acréscimo linha a linha e conferir os totais gravados

- **Rastreio:** ORC-024; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 3 · depois de: E016, E060 · paralelizável com: E053 a E058, E062, E064, E066
- **Objetivo de negócio:** A correção do total do orçamento passa a valer em produção, com recibo e conferência dos orçamentos gravados.
- **Tipo:** banco-aplicacao · **Risco:** R3 · **Esforço:** P · **Aprovação humana:** sim
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Aplicação da migration preparada em E060. Regra do repositório: produção só pelo workflow db-apply-migration.yml, com recibo em supabase/MIGRATIONS_SYNC_LOG.md. A função nova só age em recálculos futuros (gatilho em quote_items); orçamentos antigos não são regravados. scripts/audit-quote-totals.sql é a conferência somente leitura já existente.
- **Escopo — fazer:**
  1. Registrar o estado anterior: md5 e corpo de pg_get_functiondef da função em produção (SQL só leitura) e a saída de scripts/audit-quote-totals.sql (nº de orçamentos divergentes).
  2. Com a aprovação do dono, disparar db-apply-migration.yml para a migration de E060 e guardar o id do run e o recibo.
  3. Conferir o ledger (versão presente em supabase_migrations.schema_migrations) e o md5 novo da função.
  4. Rodar de novo scripts/audit-quote-totals.sql (só leitura) e registrar antes × depois.
  5. Na PR do recibo, atualizar docs/quotes/relatorio-total-divergente.md:73 de 'Aberto' para resolvido, com a versão da migration.
- **Escopo — NÃO fazer:** Não regravar orçamentos existentes; não aplicar fora do workflow; se a conferência achar divergência histórica, registrar como item novo para decisão do dono — não corrigir dado aqui.
- **Arquivos/objetos esperados:** `supabase/MIGRATIONS_SYNC_LOG.md`; `scripts/audit-quote-totals.sql`; `docs/quotes/relatorio-total-divergente.md`; `.github/workflows/db-apply-migration.yml` ⚠ confirmar; banco: função public.fn_quotes_recalc_subtotal_from_items, supabase_migrations.schema_migrations, public.quotes, public.quote_items
- **Checklist de conclusão:**
  - [ ] Aprovação humana registrada (quem/quando)
  - [ ] Estado anterior/backup registrado: md5 e corpo da função antes; saída de scripts/audit-quote-totals.sql antes
  - [ ] Run de db-apply-migration.yml concluído com sucesso (id do run registrado)
  - [ ] Recibo da versão presente em supabase/MIGRATIONS_SYNC_LOG.md
  - [ ] SQL: `select count(*) from supabase_migrations.schema_migrations where version = '<versão>'` → 1
  - [ ] SQL: md5 de pg_get_functiondef da função em produção diferente do md5 anterior
  - [ ] scripts/audit-quote-totals.sql depois da aplicação: nº de divergentes registrado e não maior que o de antes
  - [ ] SQL de conferência registrada: orçamentos com acréscimo > 0 e 2+ itens alterados depois da aplicação → 0 divergentes (N pode ser 0; nesse caso vale o teste de paridade de E060 + md5 novo)
  - [ ] `sed -n '73p' docs/quotes/relatorio-total-divergente.md` não contém 'Aberto'
  - [ ] PR mergeada na main
  - [ ] Deploy de produção confirmado (id/URL registrado)
  - [ ] Inventário atualizado: ORC-024 → resolvido (E061)
- **Evidência a anexar:** Id do run do workflow, linha do recibo, md5 antes/depois, saídas do script de conferência, link da PR do recibo.
- **Rollback:** Nova migration de reversão com o corpo do arquivo de rollback de E060, aplicada pelo mesmo workflow com aprovação e recibo.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E062 — Medir as contas de teste que estão na produção e o estado da limpeza automática

- **Rastreio:** TST-009, TST-031, AUT-007; origem 11/10: A07:IN-008
- **Onda / ordem:** Onda 3 · depois de: E002 · paralelizável com: E053 a E061, E063, E066
- **Objetivo de negócio:** O dono recebe a lista exata do que seria apagado antes de autorizar a limpeza que hoje infla as contagens de usuário.
- **Tipo:** verificacao · **Risco:** R0 · **Esforço:** P · **Aprovação humana:** não
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Anexo A l.450 (TST-009: 72 de 86 contas eram de teste em 02/12; 0 cron de e2e-cleanup) e l.444 (TST-031, teardown incompleto — evidência no anexo privado). Em 25/12, pelo retrato: nenhum job de cron chama e2e-cleanup (cron.md); existem public.e2e_cleanup_audit e public.e2e_cleanup_rate_limit; o agregado é ~90 usuários (stats.md:702). A edge supabase/functions/e2e-cleanup existe. A exclusão em si é deleção de dado em produção: fica em D01 e precisa do anexo privado para TST-031.
- **Escopo — fazer:**
  1. Contar, em modo leitura, usuários por domínio de e-mail de teste (os três sufixos citados na auditoria) e por data de criação; não exportar e-mails individuais para documento público.
  2. Conferir se algum usuário de teste é dono de orçamento, kit ou carrinho (o que impediria a exclusão por FK).
  3. Ler as últimas linhas de e2e_cleanup_audit para saber quando a limpeza rodou pela última vez.
  4. Entregar ao dono, em privado, a lista nominal; no plano, só os números.
- **Escopo — NÃO fazer:** Não apagar nem desativar conta. Não agendar cron. Não chamar a edge e2e-cleanup. Não publicar e-mails.
- **Arquivos/objetos esperados:** `supabase/functions/e2e-cleanup/index.ts`; banco: auth.users (leitura), public.e2e_cleanup_audit (leitura), cron.job (leitura)
- **Checklist de conclusão:**
  - [ ] `select count(*) as total, count(*) filter (where email ~* '\.(local|internal|test)$') as de_teste from auth.users` → números registrados.
  - [ ] `select count(*) from cron.job where command ilike '%e2e-cleanup%'` → número registrado (0 em 25/12).
  - [ ] `select max(created_at) from public.e2e_cleanup_audit` → data registrada.
  - [ ] Contagem de usuários de teste que são donos de linhas em quotes, custom_kits ou seller_carts registrada.
  - [ ] Lista nominal entregue ao dono por canal privado (data registrada).
  - [ ] Resultado registrado no plano + decisão de fluxo (seguir para D01 com os números / fechar TST-009 se de_teste = 0)
  - [ ] Inventário atualizado: TST-009, TST-031, AUT-007 → parcial (E062); o fechamento depende de E064, E065
- **Evidência a anexar:** Os números das 4 consultas e a data de entrega da lista.
- **Rollback:** Não se aplica (somente leitura).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E063 — Corrigir o manual de regras de orçamento e desconto onde ele contradiz o sistema

- **Rastreio:** B-X-15, B-X-16, B-X-17, B-X-18, B-X-19, B-DOC-02, DOC-030; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 3 · depois de: E004 · paralelizável com: E053 a E059, E062, E064 a E066
- **Objetivo de negócio:** Quem consulta o manual — pessoas e agentes — deixa de receber regra de orçamento que o sistema não aplica.
- **Tipo:** docs · **Risco:** R0 · **Esforço:** P · **Aprovação humana:** sim
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Anexo B l.356-375 (B-X-15 a B-X-19; a evidência de B-X-17 está omitida — usar só o título público). docs/contexto/regras/manual/regras.md não muda desde 2026-11-05 e nenhuma PR aberta o toca. Confirmado em 25/12: l.24-30 lista os perfis buyer e seller, que não existem no enum public.app_role (retrato types-enums.md:7); l.55-69 descreve draft → submitted → reviewing → approved/rejected → pedido, e o banco tem 10 estados (CHECK valid_quote_status, retrato quotes.md:112), com aprovação, recusa e pedido no Promo Champions desde 13/12 (src/lib/quotes/champions-ownership.ts:1-13); l.93-98 fala em price × sale_price e 'sem casas decimais exibidas' (src/lib/format.ts mostra 2 casas); l.103-106 traz 15%/30%/70%; l.125 diz validade de 30 dias e o código usa 7 (src/lib/quotes/validity.ts:10; dúvida aberta no próprio manual, l.186); l.47 e l.139 ainda citam Bitrix24/bitrix-sync (o Bitrix sai: docs/integracoes/BITRIX24-SUBSTITUICAO.md:3-6).
- **Escopo — fazer:**
  1. §4 (l.55-69): reescrever o ciclo com os 10 estados do CHECK valid_quote_status e a frase 'aprovação, recusa e pedido acontecem no Promo Champions'.
  2. §2 (l.24-30): alinhar a lista de perfis aos papéis do enum public.app_role, sem descrever a falha de B-X-17.
  3. §5 (l.93-98): nomes reais das colunas de preço (⚠ confirmar na execução no retrato de products e quote_items) e 'valores em reais com 2 casas'.
  4. §5 (l.103-106): descrever o que o sistema aplica hoje (teto e limiar por vendedor em seller_discount_limits; acima do limiar, pedido de aprovação) e marcar 15/30/70 como 'regra não decidida — D12', salvo se a decisão já estiver registrada.
  5. §6 (l.125) e §9 (l.186): validade de 7 dias (fonte: validity.ts), com 'D76 em aberto' se ainda não houver resposta.
  6. §3 (l.47) e §7 (l.139): trocar Bitrix24/bitrix-sync por 'CRM Promo interno + Promo Champions', citando BITRIX24-SUBSTITUICAO.md.
  7. Na seção de desconto, manter os degraus escritos pelo dono e acrescentar o bloco 'Como o sistema aplica hoje', com a divergência marcada como aberta.
- **Escopo — NÃO fazer:** Não decidir a regra de alçada nem a validade; não mudar código; não tocar nos arquivos gerados de docs/contexto (só o manual).
- **Arquivos/objetos esperados:** `docs/contexto/regras/manual/regras.md`; `src/lib/quotes/validity.ts`; `src/lib/quotes/champions-ownership.ts`; `docs/integracoes/BITRIX24-SUBSTITUICAO.md`; banco: CHECK valid_quote_status (public.quotes), enum public.app_role, public.seller_discount_limits
- **Checklist de conclusão:**
  - [ ] `rg -n "submitted|reviewing" docs/contexto/regras/manual/regras.md` → 0 ocorrências
  - [ ] `rg -n "pending_approval" docs/contexto/regras/manual/regras.md` → 1 ou mais (os 10 estados listados)
  - [ ] `rg -n "\*\*buyer\*\*|\*\*seller\*\*" docs/contexto/regras/manual/regras.md` → 0 ocorrências
  - [ ] `rg -n "sem casas decimais" docs/contexto/regras/manual/regras.md` → 0 ocorrências
  - [ ] `rg -n "30 dias \(a partir" docs/contexto/regras/manual/regras.md` → 0 e `rg -n "7 dias" docs/contexto/regras/manual/regras.md` → 1 ou mais
  - [ ] `rg -n -i "bitrix" docs/contexto/regras/manual/regras.md` → 0 ocorrências fora do link para BITRIX24-SUBSTITUICAO.md
  - [ ] §5 Desconto cita a decisão registrada ou contém 'D12' (`rg -n "D12|seller_discount_limits" docs/contexto/regras/manual/regras.md` → 1 ou mais)
  - [ ] CI da PR verde (id do run registrado)
  - [ ] PR mergeada na main
  - [ ] `rg -n 'Como o sistema aplica hoje' docs/contexto/regras/manual/regras.md` → 1 ocorrência
  - [ ] Aprovação humana registrada (quem/quando): é o manual de regras do dono
  - [ ] Inventário atualizado: B-X-15, B-X-16, B-X-17, B-X-19 e B-DOC-02 → resolvido (E063); B-X-18 e DOC-030 → documento fiel, regra de alçada segue em D12
- **Evidência a anexar:** Link da PR; saída dos comandos rg.
- **Rollback:** Reverter a PR (só documento).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E064 — Preparar a limpeza das contas de teste que estão na produção

- **Rastreio:** AUT-007; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 3 · depois de: E062 · paralelizável com: E053 a E056, E059 a E061, E063, E066
- **Objetivo de negócio:** Os números de usuários passam a contar gente de verdade.
- **Tipo:** banco-migration · **Risco:** R3 · **Esforço:** M · **Aprovação humana:** sim
- **Decisão pendente:** D10
- **Contexto mínimo:** Auditoria: 72 de 86 perfis eram de teste (28/11); o CSV de 14/12 fala em 56 de 86; o retrato de 25/12 tem ~90 perfis. A contagem atual e a lista nominal vêm de E062. A exclusão física de uma conta esbarra em vínculos (AUT-032), por isso a preparação separa quem apagar de quem desativar. **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5741 (isola o registro de login nos testes; reduz novas linhas de teste).
- **Escopo — fazer:**
  1. Receber a lista marcada pelo dono (apagar, desativar, manter).
  2. Escrever a migration de dados: cópia de segurança em tabela fechada, desativação e revogação de sessões, exclusão só de contas sem orçamento, kit, pedido ou comentário.
  3. Colocar trava que aborta se aparecer conta fora da lista ou com dado de negócio.
  4. Ensaiar com contas fictícias.
- **Escopo — NÃO fazer:** Não colocar e-mail na migration nem na PR (usar identificadores internos); não apagar conta com dado de negócio; não criar rotina automática de limpeza (EDG-016 e TST-031 têm etapa própria).
- **Arquivos/objetos esperados:** `supabase/migrations/`; `supabase/rollbacks/`; `supabase/functions/e2e-cleanup/index.ts`; banco: auth.users, public.profiles, public.user_roles
- **Checklist de conclusão:**
  - [ ] Resultado de E062 e lista marcada pelo dono recebidos (data registrada)
  - [ ] Ensaio: contas da lista tratadas, conta fora da lista → a migration aborta
  - [ ] `rg -n "@" <arquivo da migration>` → 0 endereços de e-mail
  - [ ] Rollback devolve perfis e papéis das contas desativadas no ensaio
  - [ ] PR aberta para o dono; link registrado para E065
  - [ ] Aprovação humana registrada (quem/quando) antes de qualquer merge ou aplicação; sem ela, a PR fica aberta
  - [ ] Inventário atualizado: AUT-007 → parcial (E064); o fechamento depende de E065
- **Evidência a anexar:** Link da PR e saída do ensaio.
- **Rollback:** Fechar a PR; nada foi aplicado.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E065 — Aplicar a limpeza das contas de teste e refazer a contagem de usuários

- **Rastreio:** AUT-007; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 3 · depois de: E016, E064 · paralelizável com: E053 a E058, E060, E063, E066
- **Objetivo de negócio:** Relatórios de uso e segurança deixam de ser distorcidos por robôs.
- **Tipo:** banco-aplicacao · **Risco:** R3 · **Esforço:** P · **Aprovação humana:** sim
- **Decisão pendente:** D10
- **Contexto mínimo:** Aplica E064 pelo workflow. Exclusão de conta não tem volta; as desativadas podem ser reativadas.
- **Escopo — fazer:**
  1. Registrar a contagem anterior e confirmar a cópia de segurança.
  2. Aprovação do dono e aplicação.
  3. Repetir a contagem de E062 e rodar um login E2E.
- **Escopo — NÃO fazer:** Não apagar a tabela de cópia nesta etapa; não aplicar sem a lista assinada pelo dono.
- **Arquivos/objetos esperados:** `.github/workflows/db-apply-migration.yml`; banco: auth.users, public.profiles
- **Checklist de conclusão:**
  - [ ] Contagem anterior registrada (total, de teste, ativas)
  - [ ] Estado anterior/backup registrado
  - [ ] Aprovação humana registrada (quem/quando), com a lista
  - [ ] PR de E064 mergeada na main
  - [ ] Run do db-apply-migration.yml = success (id registrado) e versão no ledger
  - [ ] Consulta de E062 repetida: contas de teste ativas = só as oficiais que o dono mandou manter
  - [ ] Produção: 1 execução verde do login E2E e a tela de usuários do admin com o total novo
  - [ ] Inventário atualizado: AUT-007 → resolvido (E065)
- **Evidência a anexar:** Id do run, contagem antes/depois.
- **Rollback:** Desativadas: rollback. Excluídas: recriar a partir da cópia, sem a senha.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E066 — Trocar o histórico de compras vazio do cliente por informação verdadeira

- **Rastreio:** CRM-014; origem 11/10: A01:RP-010, A10:CD-021
- **Onda / ordem:** Onda 3 · depois de: E004 · paralelizável com: E053 a E065
- **Objetivo de negócio:** A página do cliente deixa de mostrar zero compras como se fosse verdade e passa a dizer onde os pedidos ficam.
- **Tipo:** codigo-front · **Risco:** R1 · **Esforço:** P · **Aprovação humana:** não
- **Decisão pendente:** D28
- **Contexto mínimo:** CRM-014 (anexo A: órfão/decisao). Parte já decidida em 13/12: o pedido nasce no Promo Champions (src/services/quoteLifecycleService.ts:36-37; #5321). Confirmado em 25/12: src/hooks/bi/useClientOrdersHistory.ts:52 e src/hooks/crm/useClientTopProducts.ts:25 leem a tabela local orders (5 linhas, stats.md:208); src/hooks/bi/useClientBI.ts:54-57 devolve zeros com isMock quando não há pedidos; src/pages/clients/ClientDetailPage.tsx:14 usa os 'produtos mais comprados' dessa fonte. Esta etapa executa a opção C da decisão (aviso honesto); A e B abrem etapas novas. Bloqueada até a resposta. **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5608 (rascunho sobre número de pedido; conferir se muda a leitura de orders).
- **Escopo — fazer:**
  1. Reconfirmar as duas leituras de orders no HEAD.
  2. Onde os dois hooks alimentam a página do cliente, trocar o estado vazio/zerado por um aviso 'Pedidos ficam no Promo Champions — histórico ainda não integrado', sem números inventados.
  3. Indicadores derivados (ticket médio, total comprado) não mostram 0 como dado real: ficam escondidos ou marcados 'sem fonte'.
  4. Teste de componente: com orders vazio, o aviso aparece e nenhum indicador mostra 0.
- **Escopo — NÃO fazer:** Não criar integração com o Champions; não apagar a tabela orders nem os hooks; não inventar dado.
- **Arquivos/objetos esperados:** `src/hooks/bi/useClientOrdersHistory.ts`; `src/hooks/crm/useClientTopProducts.ts`; `src/hooks/bi/useClientBI.ts`; `src/pages/clients/ClientDetailPage.tsx`; `src/services/quoteLifecycleService.ts`; banco: public.orders (5 linhas)
- **Checklist de conclusão:**
  - [ ] Evidência reconfirmada: `rg -n "from\('orders'\)" src/hooks/bi/useClientOrdersHistory.ts src/hooks/crm/useClientTopProducts.ts` → 2 ocorrências; se 0, fechar como 'resolvido por terceiros' com o commit
  - [ ] Decisão D28 registrada (opção C, quem/quando)
  - [ ] Teste de componente novo aprovado (`npx vitest run <arquivo do teste>`)
  - [ ] CI da PR verde (id do run registrado)
  - [ ] PR mergeada na main
  - [ ] Deploy de produção confirmado (id/URL registrado)
  - [ ] Em produção, a página de 1 cliente sem pedidos locais mostra o aviso e nenhum indicador '0' de compras (captura sem nome do cliente)
  - [ ] Inventário atualizado: CRM-014 → resolvido (E066) na opção C; a integração real vira item novo se o dono escolher A
- **Evidência a anexar:** Link da PR, id do deploy, captura.
- **Rollback:** Reverter a PR.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E067 — Verificação da onda 3: dado certo na tela

- **Rastreio:** 22 IDs — AUT-007, AUT-034, AUT-057, B-DOC-02, B-X-15, B-X-16, B-X-17, B-X-18, B-X-19, BD-003, BD-048, BD-053, BD-057, BD-069, BI-001, CAT-008, CAT-009, CRM-014, DOC-030, ORC-024, TST-009, TST-031
- **Onda / ordem:** Onda 3 · depois de: E053 a E066 (concluídas ou marcadas ⛔) · paralelizável com: nenhuma
- **Objetivo de negócio:** O dono sabe o que a onda 3 entregou de verdade, com prova, e o que ficou parado e por quê.
- **Tipo:** verificacao · **Risco:** R0 · **Esforço:** P · **Aprovação humana:** não
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Fecha a onda 3 (E053 a E066). Etapa bloqueada por decisão, por anexo privado ou por PR de terceiro não segura a onda: ela entra no relatório como ⛔, com o motivo, e a onda seguinte começa.
- **Escopo — fazer:**
  1. Para cada etapa concluída de E053 a E066, repetir o último item de comportamento do checklist dela.
  2. Conferir se a linha da etapa no CSV e os IDs na matriz estão com o mesmo estado.
  3. Escrever o resumo da onda em até 10 linhas, em linguagem de negócio.
- **Escopo — NÃO fazer:** Não corrigir falha encontrada: reabrir a etapa como ↩ ou registrar em "Achados fora de escopo".
- **Arquivos/objetos esperados:** `docs/plano-execucao-2026-12-25/PLANO_200_ETAPAS.md`; `docs/plano-execucao-2026-12-25/plano_200_etapas.csv`
- **Checklist de conclusão:**
  - [ ] Tabela E053 a E066 × estado × prova sem célula vazia
  - [ ] `awk -F, 'NR>1' docs/plano-execucao-2026-12-25/plano_200_etapas.csv` das etapas da onda → 0 com status "pendente" ou "em andamento"
  - [ ] Loja em produção responde: `curl -s -o /dev/null -w "%{http_code}" https://www.promogifts.com.br` → 200 (data e hora registradas)
  - [ ] Falhas encontradas: 0, ou cada uma ligada à etapa reaberta
  - [ ] Resultado registrado no plano + decisão de fluxo (seguir para a onda seguinte / reabrir etapa)
  - [ ] Inventário atualizado: cada ID da linha de rastreio com o estado final da onda
- **Evidência a anexar:** Tabela da onda e resumo de até 10 linhas.
- **Rollback:** Não se aplica (somente leitura).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### Onda 4 — Rotinas, integrações e publicação

_Fazer rodar o que deveria rodar sozinho: publicação, sincronizações, avisos e correções de banco paradas._

### E068 — Preparar a ida das credenciais de integração para o cofre do banco

- **Rastreio:** AUT-001; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 4 · depois de: E017 · paralelizável com: E070 a E083, E086 a E091
- **Objetivo de negócio:** As senhas de integrações deixam de ficar guardadas em texto dentro de uma tabela.
- **Tipo:** banco-migration · **Risco:** R3 · **Esforço:** G · **Aprovação humana:** sim
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Segunda metade de AUT-001. Medido em 13/12 (anexo C l.1438-1441, público): 21 linhas, 12 com valor literal; lido por _shared/credentials.ts e webhook-inbound/index.ts. O mesmo caminho já deu certo com fornecedores (20261213140500: cópia para o cofre, referência na tabela, gatilho que recusa segredo). A edge secrets-manager grava nessa tabela. **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5774 (troca o formato das chaves do banco; combinar a ordem para não mexer no leitor duas vezes).
- **Escopo — fazer:**
  1. Escrever a migration aditiva: coluna de referência, cópia dos valores para o cofre e conferência byte a byte, sem apagar nada.
  2. Fazer o leitor de credenciais buscar primeiro no cofre e, na falta, no valor antigo; mesma mudança em webhook-inbound e na gravação do secrets-manager.
  3. Escrever a segunda migration (limpar o valor literal e instalar o gatilho de recusa), que só será aplicada em E069 depois da leitura provada.
  4. Testes do leitor: só cofre, só valor antigo, os dois, nenhum.
- **Escopo — NÃO fazer:** Não apagar valor nesta etapa; não registrar valor em log, teste ou PR; não mudar o nome das credenciais; não mexer em suppliers.
- **Arquivos/objetos esperados:** `supabase/functions/_shared/credentials.ts`; `supabase/functions/webhook-inbound/index.ts`; `supabase/functions/secrets-manager/index.ts`; `supabase/migrations/20261213140500_supplier_credentials_para_vault.sql`; banco: public.integration_credentials, vault.secrets
- **Checklist de conclusão:**
  - [ ] `deno test supabase/functions/_shared/credentials.test.ts` → 0 falhas, com os 4 casos de origem
  - [ ] Ensaio das duas migrations em Postgres descartável com dado fictício: cópia idêntica, rollback devolve o original
  - [ ] `rg -n "secret_value" supabase/functions --glob "!**/*test*"` → só os arquivos previstos na PR, todos com o caminho do cofre primeiro
  - [ ] "Gate Final - Deploy Ready" = success; PR aberta para o dono, link registrado para E069
  - [ ] Aprovação humana registrada (quem/quando) antes de qualquer merge ou aplicação; sem ela, a PR fica aberta
  - [ ] Inventário atualizado: AUT-001 → parcial (E068); o fechamento depende de E069
- **Evidência a anexar:** Link da PR e saída dos testes e do ensaio.
- **Rollback:** Fechar a PR; nada foi aplicado.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E069 — Publicar a leitura pelo cofre, mover as credenciais e limpar o texto antigo

- **Rastreio:** AUT-001; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 4 · depois de: E014, E016, E068 · paralelizável com: E071, E072, E075, E076, E079 a E081, E086 a E088, E090
- **Objetivo de negócio:** As integrações seguem funcionando e a tabela não guarda mais senha.
- **Tipo:** banco-aplicacao · **Risco:** R3 · **Esforço:** M · **Aprovação humana:** sim
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Aplica E068 em ordem fixa: migration aditiva → publicar as edges → provar a leitura pelo cofre → limpar o valor antigo.
- **Escopo — fazer:**
  1. Registrar cópia cifrada fora do repositório (dono) e contagem de linhas com valor literal.
  2. Aprovação do dono; aplicar a migration aditiva.
  3. Publicar as edges que usam o leitor.
  4. Testar cada conexão ativa em /admin/conexoes.
  5. Aplicar a migration de limpeza e repetir os testes.
- **Escopo — NÃO fazer:** Não aplicar a limpeza no mesmo dia se algum teste de conexão falhar; não rotacionar credencial junto (D05).
- **Arquivos/objetos esperados:** `.github/workflows/db-apply-migration.yml`; `.github/workflows/deploy-edge-functions.yml`; `supabase/MIGRATIONS_SYNC_LOG.md`; banco: public.integration_credentials, vault.secrets
- **Checklist de conclusão:**
  - [ ] Estado anterior/backup registrado (contagem e responsável pela cópia)
  - [ ] Aprovação humana registrada (quem/quando)
  - [ ] PR de E068 mergeada na main
  - [ ] Runs do db-apply-migration.yml = success para as 2 versões; ambas no ledger
  - [ ] Run do deploy-edge-functions.yml = success para as edges que usam o leitor (id registrado)
  - [ ] Consulta de contagem de linhas com valor literal → 0
  - [ ] Produção: teste de cada conexão ativa em /admin/conexoes com o mesmo resultado de antes (tabela antes/depois)
  - [ ] Inventário atualizado: AUT-001 → resolvido (E069)
- **Evidência a anexar:** Ids dos runs, contagem antes/depois, tabela de testes de conexão.
- **Rollback:** Rollback da limpeza devolve os valores a partir do cofre; as edges leem os dois caminhos até a etapa fechar.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E070 — Verificar em produção o efeito das duas migrations de produtos do R22 (backfills)

- **Rastreio:** MOC-016; origem 11/10: A06:DB-050
- **Onda / ordem:** Onda 4 · depois de: E002 · paralelizável com: E068, E071, E072, E074 a E076, E079 a E081, E086 a E088, E090
- **Objetivo de negócio:** Saber se os produtos promovidos da padronização já apontam para o cadastro certo e têm categoria principal, sem reaplicar nada às cegas.
- **Tipo:** verificacao · **Risco:** R0 · **Esforço:** P · **Aprovação humana:** não
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** A auditoria (anexo A l.343) dizia que 20260928212000 e 20260928213000 esperavam o disparo do workflow pelo dono. Em 25/12 as duas constam no ledger, mas entraram num lote de 272 versions registrado no CHANGELOG do retrato em 14/12 01:53 UTC, sem recibo próprio (o workflow tem um modo repair-only, que registra sem executar ⚠ confirmar na execução), e o SYNC LOG l.1421-1423 ainda as marca como pendentes. A função `fn_promote_padronizacao` de produção já grava `padronizacao_id` (parte de DDL da 212000 presente). Os backfills de dados não são legíveis no retrato. A 20261008230000 está marcada no SYNC LOG l.2926 como superada (não aplicar). **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5764 (Altera `supabase/MIGRATIONS_SYNC_LOG.md`; a correção das linhas 1421-1423 pode conflitar.).
- **Escopo — fazer:**
  1. Rodar as 2 consultas de leitura do checklist (mesmo critério dos UPDATE das migrations).
  2. Se ambas derem 0: registrar e propor, em PR de documentação, a correção das linhas 1421-1423 do SYNC LOG.
  3. Se alguma der > 0: registrar a contagem e pedir ao grupo de banco uma etapa de aplicação pelo `db-apply-migration.yml` (não aplicar aqui).
- **Escopo — NÃO fazer:** Não executar UPDATE; não reaplicar migration; não usar repair-only; não editar o SYNC LOG sem PR.
- **Arquivos/objetos esperados:** `supabase/migrations/20260928212000_fix_products_padronizacao_backlink.sql`; `supabase/migrations/20260928213000_backfill_products_main_category_id.sql`; `supabase/MIGRATIONS_SYNC_LOG.md`; banco: public.products, public.produtos_padronizacao, public.fn_promote_padronizacao, supabase_migrations.schema_migrations
- **Checklist de conclusão:**
  - [ ] Reconfirmar: `SELECT version FROM supabase_migrations.schema_migrations WHERE version IN ('20260928212000','20260928213000');` → 2 linhas.
  - [ ] `SELECT count(*) FROM public.products p JOIN public.produtos_padronizacao pp ON pp.product_id = p.id WHERE pp.status = 'promoted' AND p.padronizacao_id IS NULL;` → 0 (ou contagem registrada).
  - [ ] `SELECT count(*) FROM public.products WHERE main_category_id IS NULL AND category_id IS NOT NULL;` → 0 (ou contagem registrada).
  - [ ] Resultado registrado no plano + decisão de fluxo (seguir para etapa do grupo de banco / fechar item).
  - [ ] Inventário atualizado (se as duas contagens forem 0): MOC-016 → resolvido (E070).
- **Evidência a anexar:** As duas contagens e, se zeradas, o link da PR que corrige o SYNC LOG.
- **Rollback:** Não se aplica (somente leitura).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E071 — Provar que o alerta de falha no retorno do CRM dispara de verdade

- **Rastreio:** CRM-013; origem 11/10: A07:IN-020
- **Onda / ordem:** Onda 4 · depois de: E002 · paralelizável com: E068 a E070, E072 a E075, E079 a E091
- **Objetivo de negócio:** Se o retorno do CRM parar de chegar ou começar a falhar, alguém é avisado — hoje não há prova de que o aviso sai.
- **Tipo:** verificacao · **Risco:** R0 · **Esforço:** P · **Aprovação humana:** não
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** CRM-013 (anexo A: parcial). Em 25/12: cron 636 crm_callback_alerts ativo de minuto em minuto, chamando a edge com x-cron-secret (retrato cron.md:167), últimas 3 execuções 'succeeded' (cron-runs.md) — isso só prova que o pedido HTTP foi enfileirado; migration 20261224120000 no ledger (migrations.md:3419). Na edge (supabase/functions/crm-callback-alerts/index.ts): autenticação pelo segredo do cron (l.117-125), limiares lidos de system_settings, chave crm_callback_alerts (l.143-146), janela por crm_callback_events.received_at (l.154-157) e, sem o segredo do Sentry do servidor, a função roda em modo de ensaio e não envia (l.18 e l.203). A versão publicada era v93 em 21/12 (inventario/estado/banco.json); o retrato de 25/12 não traz edge functions. **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5809 (corrige rotinas agendadas que falham; conferir se toca o mesmo alerta); #5810 (idem; mesma família de rotinas). A #5809 substituiu a #5737 em 25/12; A #5810 substituiu a #5782 em 25/12.
- **Escopo — fazer:**
  1. Logs da edge crm-callback-alerts nas últimas 24 h: contar respostas 200, 401 e 5xx.
  2. SQL só leitura: `select value from public.system_settings where key = 'crm_callback_alerts';` — registrar se a linha existe e os limiares.
  3. Nos logs, localizar a mensagem de modo de ensaio emitida em index.ts:203 e registrar 'envia' ou 'ensaio'.
  4. Comparar a versão publicada da edge com o HEAD (conector de leitura de edge functions); se não for possível, registrar 'não verificável' e apontar E014.
  5. Decidir: 401 ou 5xx → pedido ao dono de E014 (redeploy/segredo do cron); modo de ensaio → D32; 200 + 'envia' + limiares presentes → fechar CRM-013.
- **Escopo — NÃO fazer:** Não gravar segredo, não alterar system_settings, não republicar a função; não provocar erro em produção para testar o alerta.
- **Arquivos/objetos esperados:** `supabase/functions/crm-callback-alerts/index.ts`; banco: cron.job 636 (crm_callback_alerts), public.crm_callback_events, public.system_settings
- **Checklist de conclusão:**
  - [ ] Contagem de respostas da edge em 24 h registrada por status (200/401/5xx)
  - [ ] Resultado de `select value from public.system_settings where key = 'crm_callback_alerts'` registrado (linha existe: sim/não; limiares)
  - [ ] Modo registrado como 'envia' ou 'ensaio', com a linha de log citada
  - [ ] Versão publicada × HEAD registrada (igual / diferente / não verificável)
  - [ ] Resultado registrado no plano + decisão de fluxo (seguir para E014 / D32 / fechar item)
  - [ ] Inventário atualizado: CRM-013 → resolvido (E071), só se 200 + 'envia' + limiares presentes; caso contrário, mantido aberto com o motivo
- **Evidência a anexar:** Contagens, resultado da query e trecho de log no registro da etapa.
- **Rollback:** Nada a desfazer (somente leitura).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E072 — Confirmar por onde os orçamentos chegam ao Promo Champions e se o registro de entregas é confiável

- **Rastreio:** CRM-002; origem 11/10: A02:FD-103, A02:FD-104
- **Onda / ordem:** Onda 4 · depois de: E002 · paralelizável com: E068 a E071, E073 a E075, E079 a E091
- **Objetivo de negócio:** O dono passa a saber se cada orçamento enviado chegou mesmo ao Promo Champions e se a tela de entregas mostra a verdade.
- **Tipo:** verificacao · **Risco:** R0 · **Esforço:** P · **Aprovação humana:** não
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** CRM-002 (anexo A: nao_verificavel/dono). O caminho mudou desde a auditoria: o envio vivo é a edge quote-sync-promo-champions, chamada pela tela do orçamento (src/pages/quotes/quote-view/useQuoteViewData.ts:250-320), que posta na porta receive-quote-webhook do projeto atual do Champions (supabase/functions/quote-sync-promo-champions/index.ts:1-27; docs/promo-champions/README.md:3-10); o webhook antigo foi desativado pela migration 20261224220000 (no ledger). Sobras confirmadas em 25/12 no retrato: gatilho trg_quotes_notify_champions ativo em quotes (quotes.md:217), cuja função lê do cofre um endereço criado em 2026-07-10; cron 558 dispatcher-log-sync inativo (cron.md:106); webhook_dispatcher_log com 3 linhas (stats.md:203), que é a fonte da tela de entregas (src/hooks/admin/useChampionsDeliveries.ts). Versão publicada da edge: v83 em 21/12, não remedida. O lado Champions só é verificável com D55. **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5626 (mexe na edge quote-sync-promo-champions (contato Singu); conferir antes de medir); #5811 (cria barramento de eventos e registro de envio do orçamento (migration 20261226143000); pode substituir o registro atual). A #5811 substituiu a #5759 em 25/12.
- **Escopo — fazer:**
  1. Logs da edge quote-sync-promo-champions (7 dias): nº de chamadas e status devolvido pelo Champions (2xx/4xx/5xx).
  2. SQL só leitura: contagem e data mais recente de public.webhook_dispatcher_log, e alvo + status das linhas existentes (sem corpo).
  3. SQL só leitura: corpo de public.fn_notify_champions_on_quote_status e as respostas das chamadas feitas pelo gatilho nos últimos 7 dias em net._http_response (⚠ confirmar colunas na execução) — registrar só o host de destino e o status, nunca a chave.
  4. Se D55 estiver atendida: no banco do Champions (só leitura), localizar 1 orçamento enviado na última semana pelo número.
  5. Decidir: (i) o gatilho antigo posta para destino morto ou duplica a edge → E076 remove o gatilho; (ii) o gatilho antigo é a fonte saudável do registro → E076 religa o cron 558; (iii) tudo certo e tela fiel → fechar.
- **Escopo — NÃO fazer:** Não reenviar orçamento; não alterar gatilho, cron nem segredo; não escrever no banco do Champions; não registrar chave nem endereço com token.
- **Arquivos/objetos esperados:** `supabase/functions/quote-sync-promo-champions/index.ts`; `src/pages/quotes/quote-view/useQuoteViewData.ts`; `src/hooks/admin/useChampionsDeliveries.ts`; `docs/promo-champions/README.md`; banco: trigger trg_quotes_notify_champions (public.quotes), função public.fn_notify_champions_on_quote_status, cron.job 558 (dispatcher-log-sync → fn_sync_dispatcher_log_from_net), public.webhook_dispatcher_log, net._http_response
- **Checklist de conclusão:**
  - [ ] Chamadas da edge em 7 dias registradas por status (2xx/4xx/5xx)
  - [ ] Contagem e data mais recente de public.webhook_dispatcher_log registradas
  - [ ] Host de destino do gatilho antigo e status das respostas em 7 dias registrados (sem segredo)
  - [ ] Lado Champions: orçamento de exemplo encontrado (sim/não) ou 'não verificado — D55 pendente'
  - [ ] Resultado registrado no plano + decisão de fluxo (seguir para E076 caso i ou ii / fechar item)
  - [ ] Inventário atualizado: CRM-002 → parcial (E072); o fechamento depende de E076, E077
- **Evidência a anexar:** Contagens e resultados das queries no registro da etapa.
- **Rollback:** Nada a desfazer (somente leitura).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E073 — Listar as migrations que chegaram à produção sem passar pelo workflow oficial e entregar a lista ao grupo de banco

- **Rastreio:** B-CI-03; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 4 · depois de: E002 · paralelizável com: E068, E071, E072, E074 a E076, E079 a E081, E086 a E088, E090
- **Objetivo de negócio:** Fica medido o tamanho do desvio que faz o banco de produção mudar sem recibo — e que já produziu um vigia aplicado e quebrado (E078).
- **Tipo:** verificacao · **Risco:** R0 · **Esforço:** P · **Aprovação humana:** não
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Anexo B l.109 (B-CI-03, P2): 'Migrations aplicadas em produção fora do db-apply-migration.yml' — evidência omitida (segurança). O que é público e foi lido em 25/12: supabase/MIGRATIONS_SYNC_LOG.md tem 15 linhas com 'Nenhuma run do `db-apply-migration.yml` aplicou esta version' (ex.: :3659) e outras registradas como 'aplicada fora do workflow' (:1563, :1647, :3405-3406); a #5765 (25/12) acrescentou recibos de 16 migrations aplicadas sem recibo. A correção do processo depende do anexo privado e é assunto de banco (E016, D11). **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5781 (muda scripts/check-migration-receipts.mjs (gate de recibos); mesmo assunto); #5801 (resgata 9 migrations de produção); #5802 (resgata 45 migrations idempotentes).
- **Escopo — fazer:**
  1. Cruzar três fontes em modo leitura: versões no ledger de produção desde 2026-12-01; runs concluídos do db-apply-migration.yml (API); recibos do MIGRATIONS_SYNC_LOG.md.
  2. Produzir a lista 'versão · tem run do workflow? · tem recibo? · quem registrou'.
  3. Ler o último relatório do detector (docs/ci/DDL_OUT_OF_BAND_REPORT.md) e anotar se ele acusou as mesmas versões.
  4. Entregar a lista ao grupo de banco e registrar a decisão de fluxo.
- **Escopo — NÃO fazer:** Não aplicar, reparar nem registrar migration. Não escrever no ledger. Não detalhar em documento público como o desvio foi feito.
- **Arquivos/objetos esperados:** `supabase/MIGRATIONS_SYNC_LOG.md`; `.github/workflows/db-apply-migration.yml`; `.github/workflows/ddl-out-of-band-detector.yml`; `docs/ci/DDL_OUT_OF_BAND_REPORT.md`; banco: supabase_migrations.schema_migrations (leitura)
- **Checklist de conclusão:**
  - [ ] `select version, name from supabase_migrations.schema_migrations where version >= '20261201000000' order by version` → resultado guardado.
  - [ ] `gh api 'repos/adm01-debug/Promo_Gifts_V4/actions/workflows/db-apply-migration.yml/runs?per_page=100' --jq '[.workflow_runs[] | {id, created_at, conclusion}]'` → resultado guardado.
  - [ ] `grep -c 'Nenhuma run do `db-apply-migration.yml`' supabase/MIGRATIONS_SYNC_LOG.md` → número registrado (15 em 25/12).
  - [ ] Lista cruzada entregue com a contagem de versões sem run do workflow.
  - [ ] Resultado registrado no plano + decisão de fluxo (seguir para E016 / D11 com a lista; correção do processo aguarda E003)
  - [ ] Inventário atualizado: B-CI-03 → parcial (E073); fecha com o resultado registrado nesta etapa
- **Evidência a anexar:** As três saídas e a lista cruzada.
- **Rollback:** Não se aplica (somente leitura).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E074 — Republicar a frota de edge functions pela via oficial até o drift-check ficar verde

- **Rastreio:** EDG-012, AX-16, B-X-12, AX-06; origem 11/10: A11:AQ-006
- **Onda / ordem:** Onda 4 · depois de: E014 · paralelizável com: E068, E070 a E073, E075 a E091
- **Objetivo de negócio:** O que roda no servidor volta a ser o que está no repositório: correções mergeadas passam a valer de fato para vendedor e cliente.
- **Tipo:** infra · **Risco:** R2 · **Esforço:** M · **Aprovação humana:** sim
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Issue #4622: 101 de 111 funções divergentes em 24/12; o drift-check agendado não fica verde desde 03/12. Qualquer mudança em supabase/functions/_shared/ exige republicar todas (deploy-edge-functions.yml:143-149). AX-16 (#4389) e B-X-12 (1a3a5fb3) têm evidência omitida; fecham aqui pela prova de que o slug está alinhado ao repo. O caminho oficial fica provado em E014. Risco próprio desta etapa: a frota recebe de uma vez tudo o que foi mergeado desde a última publicação de cada função. **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5607 (mesmo arquivo e mesmo problema de concorrência do deploy); #5764 (altera _shared (ssrf-guard, credentials, auth): se mergear durante a etapa, a frota precisa de novo lote); #5803 (altera _shared/promo-tarefas e config.toml); #5790 (altera o manifesto de autorização); #5730 (altera check-login, manage-users e outras 5 edges); #5799 (altera product-webhook); #5798 (altera expert-chat); #5747 (altera secure-upload); #5626 (altera quote-sync-promo-champions).
- **Escopo — fazer:**
  1. Reconfirmar a lista de slugs em DRIFT (tabela de E013).
  2. Dispatch com dry_run=true para conferir a lista que o workflow monta.
  3. Publicar em dois lotes pelo workflow (function_name com lista): primeiro as funções sem chamada de usuário (diagnóstico, auditoria, cron), depois as demais; um run por vez.
  4. Depois de cada lote: aguardar o drift-check disparado por workflow_run e registrar o resultado; conferir health-check e check-login pelo run seguinte do uptime-monitor.
  5. Conferir que os slugs da #4389 e da 1a3a5fb3 saíram de DRIFT.
  6. Conferir as PRs de recibo abertas pelo job E66.
- **Escopo — NÃO fazer:** Não publicar por MCP, CLI local ou painel. Não apagar as publicadas sem pasta no repo (é E181 e depende de decisão). Não alterar código de função nesta etapa. Não disparar dois runs ao mesmo tempo.
- **Arquivos/objetos esperados:** `.github/workflows/deploy-edge-functions.yml`; `.github/workflows/edge-functions-drift-check.yml`; `supabase/EDGE_FUNCTIONS_DEPLOY_LOG.md`
- **Checklist de conclusão:**
  - [ ] Reconfirmar: último comentário da issue de drift (em 24/12: #4622, 101 divergências); se já estiver em 0 por ação de terceiros, fechar com o id do run verde
  - [ ] check 'Gate Final - Deploy Ready' = success no SHA de cada dispatch
  - [ ] Aprovação humana registrada (quem/quando) no environment production de cada run
  - [ ] Runs de deploy-edge-functions.yml dos dois lotes = success (ids registrados)
  - [ ] Run de edge-functions-drift-check.yml (evento workflow_run ou schedule) = success depois do segundo lote (id registrado)
  - [ ] gh api 'repos/adm01-debug/Promo_Gifts_V4/issues?state=open&labels=drift-check' → vazio, ou só divergência de slug sem pasta no repo (tratada em E181)
  - [ ] Primeiro run do uptime-monitor.yml depois de cada lote = success
  - [ ] PRs de recibo (E66) dos dois runs abertas, com uma linha por função publicada
  - [ ] Inventário atualizado: EDG-012, AX-06, AX-16, B-X-12 → resolvido (E074)
- **Evidência a anexar:** Ids dos runs de deploy e do drift-check verde, quem aprovou, nº das PRs de recibo.
- **Rollback:** Republicar a função afetada a partir do commit anterior pelo mesmo workflow (até E109 existir, isso exige dispatch a partir de um ref com o código anterior, com aprovação do dono).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E075 — Medir em produção o que sobrou do bloqueio 402 na leitura dos sites de XBZ e Só Marcas

- **Rastreio:** EST-010, B-EST-01, EST-011; origem 11/10: A07:IN-025
- **Onda / ordem:** Onda 4 · depois de: E002 · paralelizável com: E068 a E074, E076 a E080, E083 a E091
- **Objetivo de negócio:** Saber, com número de hoje, se os dados de site dos dois fornecedores voltaram a chegar e o que ainda falha calado.
- **Tipo:** verificacao · **Risco:** R0 · **Esforço:** P · **Aprovação humana:** não
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Auditoria: anexo A l.239 (HTTP 402 contínuo, 10.552 itens 'failed' na XBZ e 1.292 na Só Marcas) e anexo B l.157-159 (jobs marcam sucesso com 402). Desde 16/12, no ledger: 20261225230000 (Só Marcas lê o site direto), 20261226050000 (1.250 itens voltam à fila) e 20261226000100 (ficha XBZ pela segunda API); no retrato, fn_xbz_site_tick não chama mais o leitor. Ainda chamam o leitor pago: fn_fetch_xbz_ficha (cron 567 kit-ficha-fetch), fn_sm_url_discover_via_search (cron 219) e fn_sm_category_enqueue (cron 213), todos 'succeeded' em 25/12. EST-011 (evidência omitida; medição pública em _p1-revalidado l.1932-1937): zero linhas de price_tiers_sm e caixa_master_sm com os crons 264 e 256 ativos.
- **Escopo — fazer:**
  1. SQL A: select status_code, count(*), max(created) from net._http_response where created > now() - interval '7 days' group by 1 order by 1
  2. SQL B: select supplier_id, site_status, count(*), max(site_scraped_at) from public.supplier_products_raw where supplier_id in ('d6718a29-e954-4c1b-bd84-03ea24884900', '841cd690-210a-422a-908c-7676828db272') group by 1, 2
  3. SQL C: select supplier_id, count(*) from public.supplier_products_raw where site_last_error like 'HTTP 402%' group by 1
  4. SQL D: select jobid, status, count(*) from cron.job_run_details where jobid in (567, 219, 213, 264, 256) and start_time > now() - interval '7 days' group by 1, 2
  5. SQL E: select source, count(*), max(created_at) from public.kit_component_ficha_staging where source ilike 'xbz_%jina' group by 1; select search_status, count(*) from public.sm_site_url_map group by 1
  6. SQL F (EST-011): select property_code, count(*) from public.product_properties where property_code in ('price_tiers_sm', 'caixa_master_sm') group by 1
  7. Registrar e aplicar a decisão de fluxo
- **Escopo — NÃO fazer:** Não reenfileirar itens, não pausar jobs, não ler valor de segredo no Vault.
- **Arquivos/objetos esperados:** nenhum arquivo do repositório (etapa somente leitura no banco ou em painel); banco: net._http_response, public.supplier_products_raw, public.kit_component_ficha_staging, public.sm_site_url_map, public.product_properties, cron 616 xbz-site-scrape, cron 276 sm-site-scrape, cron 567 kit-ficha-fetch, cron 219 sm-url-discover-search, cron 213 sm-category-enqueue, cron 264 sm-site-scrape-auth, cron 256 sm-session-check
- **Checklist de conclusão:**
  - [ ] SQL A registrada: quantidade de respostas 402 em 7 dias
  - [ ] SQL B registrada: max(site_scraped_at) da Só Marcas posterior a 2026-12-16 (sim/não)
  - [ ] SQL C registrada: itens ainda em 'HTTP 402' por fornecedor
  - [ ] SQL D e E registradas para os jobs 567, 219 e 213
  - [ ] SQL F registrada: contagem de price_tiers_sm e caixa_master_sm
  - [ ] Resultado registrado no plano + decisão de fluxo: 402 > 0 → seguir para E081 e levar D62 ao dono; 402 = 0 e Só Marcas com leitura recente → Inventário atualizado: EST-010 → resolvido (E075); SQL F = 0 → EST-011 segue para D63
- **Evidência a anexar:** Saída das consultas A a F com data/hora UTC.
- **Rollback:** Não se aplica (somente leitura).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E076 — Escrever a migration que acerta a sobra do envio antigo ao Promo Champions, conforme o resultado de E072

- **Rastreio:** CRM-002; origem 11/10: A02:FD-103, A02:FD-104
- **Onda / ordem:** Onda 4 · depois de: E072 · paralelizável com: E068 a E070, E073 a E075, E079 a E083, E085 a E091
- **Objetivo de negócio:** Não sobra envio duplicado de orçamento para endereço antigo, e o registro de entregas volta a ser alimentado ou deixa de fingir que é.
- **Tipo:** banco-migration · **Risco:** R3 · **Esforço:** P · **Aprovação humana:** sim
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Etapa condicional de CRM-002: só é executada se E072 terminar no caso (i) ou (ii). Estado em 25/12 (retrato): gatilho trg_quotes_notify_champions ativo (quotes.md:217); cron 558 inativo (cron.md:106); webhook_dispatcher_log com 3 linhas (stats.md:203). As PRs #5626 e #5811 podem mudar esse quadro antes da execução. **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5626 (mesmo envio ao Champions); #5811 (novo registro de envio; pode tornar o caso (ii) desnecessário). A #5811 substituiu a #5759 em 25/12.
- **Escopo — fazer:**
  1. Reconfirmar no banco (SQL só leitura) o estado do gatilho e do cron 558.
  2. Caso (i): migration com DROP TRIGGER trg_quotes_notify_champions (a função fica) + rollback que recria o gatilho com a definição copiada de pg_get_triggerdef.
  3. Caso (ii): migration que reativa o job 558 (cron.alter_job, active = true) + rollback que o desativa.
  4. No caso (i), registrar como achado que a tela de entregas (useChampionsDeliveries) fica sem fonte e precisa de item próprio — não resolver aqui.
  5. Abrir a PR com migration + rollback para aprovação do dono; não aplicar.
- **Escopo — NÃO fazer:** Não apagar a função nem o segredo do cofre; não mexer na edge quote-sync-promo-champions; não alterar a tela; não aplicar por MCP nem painel.
- **Arquivos/objetos esperados:** `supabase/migrations/<timestamp>_champions_envio_antigo.sql` ⚠ confirmar; `docs/agentes/banco-migrations.md`; banco: trigger trg_quotes_notify_champions (public.quotes), cron.job 558 (dispatcher-log-sync), public.webhook_dispatcher_log
- **Checklist de conclusão:**
  - [ ] Evidência reconfirmada: `select tgenabled from pg_trigger where tgname = 'trg_quotes_notify_champions'` e `select active from cron.job where jobid = 558` registrados; se o quadro já estiver coerente, fechar como 'resolvido por terceiros' com a prova
  - [ ] Migration presente em supabase/migrations/ com o caso (i ou ii) declarado no cabeçalho
  - [ ] Arquivo de rollback presente
  - [ ] Portões de migration da PR verdes (id do run registrado)
  - [ ] Aprovação humana registrada (quem/quando) na PR
  - [ ] PR mergeada na main
  - [ ] Decisão de fluxo registrada: seguir para E077 (aplicação)
  - [ ] Inventário atualizado: CRM-002 → parcial (E076); o fechamento depende de E077
- **Evidência a anexar:** Link da PR; resultado das duas queries; id do run dos portões.
- **Rollback:** Antes de aplicada: reverter a PR. Depois: ver E077.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E077 — Aplicar em produção a migration do envio antigo ao Promo Champions e conferir o efeito

- **Rastreio:** CRM-002; origem 11/10: A02:FD-103, A02:FD-104
- **Onda / ordem:** Onda 4 · depois de: E016, E076 · paralelizável com: E068, E074, E075, E079 a E081, E086 a E088, E090
- **Objetivo de negócio:** A correção do envio ao Promo Champions passa a valer em produção, com recibo.
- **Tipo:** banco-aplicacao · **Risco:** R3 · **Esforço:** P · **Aprovação humana:** sim
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Aplicação da migration de E076 (condicional ao resultado de E072). Produção só pelo workflow db-apply-migration.yml, com recibo em supabase/MIGRATIONS_SYNC_LOG.md.
- **Escopo — fazer:**
  1. Registrar o estado anterior: pg_get_triggerdef do gatilho (caso i) ou a linha de cron.job 558 (caso ii), e a contagem de respostas 4xx/5xx da edge quote-sync-promo-champions nas 24 h anteriores.
  2. Com a aprovação do dono, disparar db-apply-migration.yml e guardar o id do run e o recibo.
  3. Conferir o ledger e o estado novo do gatilho ou do cron.
  4. 24 h depois, repetir a contagem de respostas da edge e comparar.
- **Escopo — NÃO fazer:** Não aplicar fora do workflow; não reenviar orçamentos para testar.
- **Arquivos/objetos esperados:** `supabase/MIGRATIONS_SYNC_LOG.md`; `.github/workflows/db-apply-migration.yml` ⚠ confirmar; banco: trigger trg_quotes_notify_champions (public.quotes), cron.job 558 (dispatcher-log-sync), supabase_migrations.schema_migrations
- **Checklist de conclusão:**
  - [ ] Aprovação humana registrada (quem/quando)
  - [ ] Estado anterior/backup registrado (definição do gatilho ou linha do cron.job antes)
  - [ ] Run de db-apply-migration.yml concluído com sucesso (id do run registrado)
  - [ ] Recibo da versão presente em supabase/MIGRATIONS_SYNC_LOG.md
  - [ ] SQL: `select count(*) from supabase_migrations.schema_migrations where version = '<versão>'` → 1
  - [ ] Caso (i): `select count(*) from pg_trigger where tgname = 'trg_quotes_notify_champions'` → 0. Caso (ii): `select active from cron.job where jobid = 558` → true e 1 execução 'succeeded' em cron.job_run_details depois da aplicação
  - [ ] Respostas 4xx/5xx da edge quote-sync-promo-champions nas 24 h seguintes não maiores que nas 24 h anteriores (as duas contagens registradas)
  - [ ] PR mergeada na main
  - [ ] Deploy de produção confirmado (id/URL registrado)
  - [ ] Inventário atualizado: CRM-002 → resolvido (E077), se o lado Champions foi provado em E072; senão, mantido 'não verificável' com o motivo
- **Evidência a anexar:** Id do run, linha do recibo, resultados das queries, contagens antes/depois.
- **Rollback:** Nova migration com o conteúdo do rollback de E076, aplicada pelo mesmo workflow com aprovação e recibo.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E078 — Fazer o monitor de vitalidade da CI gravar: aplicar a correção do segredo recusado e provar 3 execuções boas

- **Rastreio:** AX-14; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 4 · depois de: E014, E016 · paralelizável com: E068, E074, E075, E079 a E081, E086 a E088, E090
- **Objetivo de negócio:** O dono volta a ser avisado quando a esteira de testes para — hoje o vigia existe mas falha calado de hora em hora.
- **Tipo:** banco-aplicacao · **Risco:** R3 · **Esforço:** P · **Aprovação humana:** sim
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Anexo A l.476 (AX-14) dava o monitor como implementado, aguardando aplicar a migration. Em 25/12: a migration está no ledger (20261224170000_ci_vitality_monitor, migrations.md:3422) e os crons 765/766 existem (cron.md:176-177), mas o 765 falha em toda execução — cron-runs.md:1467-1474: 'Nome de secret nao autorizado: CI_VITALITY_SECRET … get_edge_function_secret(text) line 14'. A função em produção aceita só 7 nomes (functions/public/get_edge_function_secret__783a25ef36b57b87.sql) e a migration não a ampliou (supabase/migrations/20261224170000_ci_vitality_monitor.sql:215 consome o segredo). public.ci_vitality_snapshots e ci_vitality_alerts têm 0 linhas (stats.md:406,464). A correção já está escrita na PR #5809 (resgate da #5809, que foi fechada em 25/12 06:14): migration 20261227180000 que acrescenta o nome à lista. A #5810 resgata o mesmo diagnóstico por outro caminho — só uma das duas pode ser aplicada. ⚠ confirmar na execução se a edge `ci-vitality-monitor` está publicada (edge-functions.md do retrato está indisponível). **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5809 (carrega a correção (resgate da #5809); é a PR a concluir); #5810 (resgate concorrente da #5707; decidir qual fica antes de aplicar). A #5809 substituiu a #5737 em 25/12; A #5810 substituiu a #5782 em 25/12.
- **Escopo — fazer:**
  1. Reler cron.job_run_details do job 765; se já estiver `succeeded`, fechar como resolvido por terceiros.
  2. Conferir qual PR carrega a correção válida (#5809 ou #5810), que ela tem migration + rollback em supabase/rollbacks/ e que a outra foi fechada; a PR também corrige fn_check_dead_letters (item de outra etapa) — não separar.
  3. Com a PR mergeada pelo dono, aplicar a versão pelo workflow db-apply-migration.yml e registrar o recibo em supabase/MIGRATIONS_SYNC_LOG.md.
  4. Conferir a publicação da edge ci-vitality-monitor (via E014) e aguardar 3 execuções do cron.
  5. Abrir /admin/status e conferir o cartão de vitalidade (src/components/system/CiVitalityCard.tsx) com dado real.
- **Escopo — NÃO fazer:** Não escrever outra migration para o mesmo fim. Não alterar a função por MCP/painel. Não mexer na lista de nomes além do acréscimo previsto. Não aplicar #5809 e #5810 juntas.
- **Arquivos/objetos esperados:** `supabase/migrations/20261224170000_ci_vitality_monitor.sql`; `supabase/functions/ci-vitality-monitor/index.ts`; `supabase/functions/_shared/ci-vitality.ts`; `supabase/MIGRATIONS_SYNC_LOG.md`; `src/components/system/CiVitalityCard.tsx`; `supabase/migrations/20261227180000_rotinas_que_falham_em_silencio_itens_vivos.sql` ⚠ confirmar; banco: função public.get_edge_function_secret(text), cron.job 765 ci-vitality-monitor, cron.job 766 ci-vitality-retention, public.ci_vitality_snapshots, public.ci_vitality_alerts, função public.fn_dev_ci_vitality(integer), vault: CI_VITALITY_SECRET
- **Checklist de conclusão:**
  - [ ] Reconfirmar a evidência: `select status, left(return_message,80) from cron.job_run_details where jobid = 765 order by start_time desc limit 3` → se as 3 linhas forem `succeeded`, fechar como 'resolvido por terceiros' com a migration responsável.
  - [ ] Estado anterior/backup registrado: saída de `select pg_get_functiondef('public.get_edge_function_secret(text)'::regprocedure)` guardada na evidência.
  - [ ] PR mergeada na main (a que carrega a correção) e a PR concorrente (#5810 ou #5809) fechada.
  - [ ] Aprovação humana registrada (quem/quando) — merge feito pelo dono.
  - [ ] Run do db-apply-migration.yml concluído com success (id registrado) e `select count(*) from supabase_migrations.schema_migrations where version = '<versão aplicada>'` → 1.
  - [ ] `select position('CI_VITALITY_SECRET' in pg_get_functiondef('public.get_edge_function_secret(text)'::regprocedure)) > 0` → true.
  - [ ] `select count(*) from cron.job_run_details where jobid = 765 and status = 'succeeded' and start_time > now() - interval '4 hours'` → ≥ 3.
  - [ ] `select count(*) from public.ci_vitality_snapshots where checked_at > now() - interval '4 hours'` → ≥ 3.
  - [ ] Deploy de produção confirmado (id/URL registrado) e /admin/status mostrando o veredito do monitor com horário de hoje (captura ou resposta de `select public.fn_dev_ci_vitality(5)` com claims de dev).
  - [ ] Inventário atualizado: AX-14 → resolvido (E078)
- **Evidência a anexar:** Link da PR, id do run do db-apply-migration, linha do recibo no MIGRATIONS_SYNC_LOG.md e a saída das 5 consultas.
- **Rollback:** Aplicar o rollback da própria migration (supabase/rollbacks/<versão>_rollback.sql) pelo mesmo workflow: a função volta à lista de 7 nomes e o cron volta a falhar como hoje; nenhum dado é perdido.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E079 — Fazer o relatório de rotinas agendadas com falha parar de sair 'inconclusivo' e abrir o aviso

- **Rastreio:** B-INF-02, INF-048; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 4 · depois de: E004 · paralelizável com: E068 a E078, E080, E081, E083 a E091
- **Objetivo de negócio:** Rotina agendada que falha ou para (estoque, alertas, limpeza) passa a gerar aviso, em vez de um relatório verde que não olhou nada.
- **Tipo:** ci-workflow · **Risco:** R3 · **Esforço:** P · **Aprovação humana:** sim
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Anexo B l.166-169: run 47464513362 (05/12) saiu '[cron-failure] inconclusive: resposta inesperada da consulta (esperado array de linhas)'. Em 25/12 o run 51701874620 (01:28Z) dá a mesma linha, exit 2, passos 'Reportar issue de cron' e 'Fechar issue na recuperação' skipped e run success. A mensagem nasce em scripts/cron-failure-check.mjs:288-296, quando a consulta feita com SUPABASE_ACCESS_TOKEN (cron-failure-report.yml:64) não devolve um array. No mesmo dia o retrato mostra falhas reais sem aviso: 765 ci-vitality-monitor (toda hora), 533 check-dead-letters-daily (todo dia) e 11 jobs com 'job startup timeout'. ⚠ confirmar na execução: o que a consulta devolve de fato (status HTTP e formato), sem imprimir segredo. **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5810 (corrige rotinas que o monitor deveria acusar; não é o mesmo arquivo); #5809 (idem (dead letters e CI_VITALITY_SECRET)); #5684 (idem); #5602 (idem (draft)). A #5809 substituiu a #5737 em 25/12; A #5810 substituiu a #5782 em 25/12.
- **Escopo — fazer:**
  1. Reconfirmar com o log do último run agendado.
  2. Diagnosticar: registrar o status HTTP e o formato da resposta da consulta (sem corpo sensível) num run de workflow_dispatch em branch.
  3. Corrigir a causa: se for permissão/endpoint do token, trocar a leitura para o caminho que já funciona nos outros workflows somente leitura; se for formato, ajustar o parser em cron-failure-check.mjs.
  4. Fazer 'inconclusivo' deixar de terminar em run verde no agendamento (o run fica vermelho ou abre issue própria).
  5. Abrir PR e deixá-la para o dono (governança: .github/**).
- **Escopo — NÃO fazer:** Não corrigir aqui as rotinas que falham (são as PRs #5810, #5809, #5684, #5602 e outra etapa). Não criar DDL. Não imprimir token nem corpo de resposta com dado.
- **Arquivos/objetos esperados:** `.github/workflows/cron-failure-report.yml`; `scripts/cron-failure-check.mjs`; banco: cron.job_run_details (somente leitura)
- **Checklist de conclusão:**
  - [ ] Reconfirmar: log do último run agendado de cron-failure-report.yml contém '[cron-failure] inconclusive' (em 25/12: run 51701874620); se já sair conclusivo, fechar como 'resolvido por terceiros' com o id do run
  - [ ] Causa registrada com status HTTP e formato da resposta, sem segredo
  - [ ] node scripts/cron-failure-check.mjs --require-live no runner → result com status diferente de 'inconclusive' e lista 'failing' preenchida ou vazia de forma explícita
  - [ ] npx --yes actionlint .github/workflows/cron-failure-report.yml → 0 erros
  - [ ] Aprovação humana registrada (quem/quando) na PR
  - [ ] PR mergeada na main
  - [ ] Deploy de produção confirmado (id/URL registrado) — a mudança é só de CI: registrar o primeiro run agendado depois do merge
  - [ ] Primeiro run agendado depois do merge: passo 'Reportar issue de cron' executado (não skipped) enquanto existir job falhando, com o nº da issue aberta
  - [ ] Inventário atualizado: B-INF-02, INF-048 → resolvido (E079)
- **Evidência a anexar:** Link da PR, id do run conclusivo e nº da issue de cron aberta pelo monitor.
- **Rollback:** git revert do squash; o monitor volta ao estado atual (verde e inconclusivo).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E080 — Consertar o backup semanal de dados: dump compatível com o Postgres 17, restauração cronometrada e nenhum arquivo público

- **Rastreio:** INF-003; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 4 · depois de: E004 · paralelizável com: E068 a E079, E081 a E091
- **Objetivo de negócio:** Passa a existir prova semanal de que os dados da loja podem ser copiados e restaurados, sem expor dado de cliente.
- **Tipo:** ci-workflow · **Risco:** R3 · **Esforço:** P · **Aprovação humana:** sim
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** .github/workflows/db-data-backup.yml está ativo na main (docs/db/BACKUP_STATUS.md §5 ainda diz 'PR aberta'). Os 2 runs agendados falharam no passo pg_dump: 50066944365 (17/12) e 51529534420 (24/12), com 'pg_dump: error: aborting because of server version mismatch — server version: 17.6; pg_dump version: 16.16' (o passo 'Instala postgresql-client' instala o cliente 16 do runner). O último passo sobe o dump como artifact por 30 dias; o repositório é público, então, no dia em que o dump funcionar, o arquivo com dados reais fica baixável por qualquer conta do GitHub. Hoje nada vazou porque o job falha antes. O serviço de validação já é postgres:17.
- **Escopo — fazer:**
  1. Reconfirmar com o log do último run.
  2. Instalar o cliente do PostgreSQL 17 no job (ou rodar pg_dump/pg_restore de dentro de uma imagem postgres:17).
  3. Retirar o envio do dump como artifact; manter só a validação de restauração e publicar no resumo do job tamanho, SHA-256, contagem de tabelas e tempo de dump e de restauração.
  4. Atualizar docs/db/BACKUP_STATUS.md §5 com o estado real (workflow na main, envio desligado até D16).
  5. Abrir PR e deixá-la para o dono (governança: .github/**).
  6. Depois do merge: disparar o workflow_dispatch e registrar os números.
- **Escopo — NÃO fazer:** Não deixar o dump sair do runner nesta etapa (nem artifact, nem commit, nem log). Não criar bucket nem credencial (é E167, depois da decisão). Não mudar o grupo de concorrência db-ddl-serial.
- **Arquivos/objetos esperados:** `.github/workflows/db-data-backup.yml`; `docs/db/BACKUP_STATUS.md`; banco: schemas de aplicação de supabase/baseline/schemas.txt (somente leitura, via pg_dump)
- **Checklist de conclusão:**
  - [ ] Reconfirmar: gh api 'repos/adm01-debug/Promo_Gifts_V4/actions/workflows/db-data-backup.yml/runs?per_page=5' → nenhum run success (em 25/12: 2 runs, 2 failure); se já houver success de terceiros, conferir o destino do dump antes de fechar
  - [ ] grep -n 'upload-artifact' .github/workflows/db-data-backup.yml → 0 ocorrências
  - [ ] npx --yes actionlint .github/workflows/db-data-backup.yml → 0 erros
  - [ ] Aprovação humana registrada (quem/quando) na PR
  - [ ] PR mergeada na main
  - [ ] Deploy de produção confirmado (id/URL registrado) — mudança só de CI: registrar o id do run de workflow_dispatch
  - [ ] Run de db-data-backup.yml = success com os passos 'pg_dump' e 'Restaura o dump no Postgres efêmero' verdes
  - [ ] Resumo do run com tamanho do dump, SHA-256, nº de tabelas restauradas (> 0) e tempo de restauração em minutos
  - [ ] gh api repos/adm01-debug/Promo_Gifts_V4/actions/runs/<id>/artifacts → total_count 0
  - [ ] Inventário atualizado: INF-003 → parcial (resta E167: destino privado)
- **Evidência a anexar:** Link da PR, id do run verde, números do resumo e a contagem de artifacts igual a 0.
- **Rollback:** git revert do squash; o workflow volta a falhar no pg_dump como hoje (sem risco de dado exposto).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E081 — Fazer as rotinas que ainda usam o leitor pago registrarem falha quando a resposta for 402

- **Rastreio:** B-EST-01, EST-010; origem 11/10: A07:IN-025
- **Onda / ordem:** Onda 4 · depois de: E075 · paralelizável com: E068 a E074, E076 a E080, E083 a E091
- **Objetivo de negócio:** Quem olha o painel de rotinas deixa de ver 'sucesso' em rotina que não trouxe nada por falta de saldo.
- **Tipo:** banco-migration · **Risco:** R3 · **Esforço:** M · **Aprovação humana:** sim
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** B-EST-01 (anexo B l.157-159): falsa sensação de sucesso, já corrigida no job da SPOT pela 20261201060001. No retrato de 25/12: fn_fetch_xbz_ficha devolve -3 quando a busca não é 200, sem levantar erro; fn_sm_url_discover_via_search e fn_sm_category_enqueue disparam a chamada de forma assíncrona e os coletores só atualizam status da linha. Resultado: fn_cron_safe_run registra 'succeeded' (crons 567, 219, 213). Esta é a saída segura da D62; se o dono já tiver escolhido desligar as rotinas, a migration troca a falha visível por desagendamento. **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5810 (mexe em rotinas agendadas que falham (20261227140000_rotinas_que_falham_em_silencio); conferir se toca as mesmas funções); #5809 (mesma família (rotinas em silêncio)); #5602 (mesma família, rascunho). A #5809 substituiu a #5737 em 25/12; A #5810 substituiu a #5782 em 25/12.
- **Escopo — fazer:**
  1. Reconfirmar com a saída da E075 quais das 3 rotinas ainda recebem 402
  2. Escrever supabase/migrations/<versão>_leitor_pago_402_falha_visivel.sql com cabeçalho '-- Rollback:' e supabase/rollbacks/<versão>_rollback.sql: nas funções de lote/coleta dessas rotinas, contar as respostas 402 da rodada e levantar exceção quando toda a rodada for 402, para o job aparecer 'failed' em cron.job_run_details; preservar assinatura, grants e search_path
  3. Teste SQL em tests/sql (transação com ROLLBACK): resposta 402 simulada gera exceção; resposta 200 mantém o comportamento
  4. Abrir a PR e deixá-la para o dono (DDL)
- **Escopo — NÃO fazer:** Não recarregar saldo nem trocar chave; não alterar fn_xbz_site_tick nem a leitura direta da Só Marcas; não desagendar job sem a resposta de D62; nenhum GRANT.
- **Arquivos/objetos esperados:** `supabase/migrations/<versão>_leitor_pago_402_falha_visivel.sql` ⚠ confirmar; `supabase/rollbacks/<versão>_rollback.sql` ⚠ confirmar; `scripts/preflight-migration-apply.mjs`; banco: função fn_fetch_xbz_ficha, função fn_xbz_ficha_run_batch, função fn_sm_url_discover_via_search, função fn_sm_url_discover_collect, função fn_sm_category_enqueue, função fn_cron_safe_run (somente uso)
- **Checklist de conclusão:**
  - [ ] Reconfirmação: saída da E075 anexada com 1 rotina ou mais recebendo 402 em 7 dias; se nenhuma, a etapa fecha como 'sem objeto' com essa prova
  - [ ] node scripts/preflight-migration-apply.mjs aceita a nova versão (Gate 1.3 verde na PR)
  - [ ] Arquivo de rollback com a mesma versão existe em supabase/rollbacks/
  - [ ] Teste SQL novo: caso 402 → exceção; caso 200 → sem exceção (saída anexada)
  - [ ] rg -n 'GRANT' no arquivo da migration → 0 ocorrências para authenticated ou anon
  - [ ] Aprovação humana registrada (quem/quando)
  - [ ] PR mergeada na main
  - [ ] Inventário atualizado: B-EST-01 → em aplicação (E082)
- **Evidência a anexar:** Link da PR, run do Gate Final, saída do teste SQL.
- **Rollback:** Fechar a PR; nada é aplicado em produção nesta etapa.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E082 — Aplicar em produção a correção da E081 e conferir a rotina falhando de forma visível

- **Rastreio:** B-EST-01, EST-010; origem 11/10: A07:IN-025
- **Onda / ordem:** Onda 4 · depois de: E016, E081 · paralelizável com: E068, E071, E072, E074, E076, E080, E086 a E088, E090
- **Objetivo de negócio:** O painel de rotinas passa a mostrar em vermelho a rotina que não trouxe dado por falta de saldo.
- **Tipo:** banco-aplicacao · **Risco:** R3 · **Esforço:** P · **Aprovação humana:** sim
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Aplicação da migration escrita na E081, só pelo workflow db-apply-migration.yml (AGENTS.md).
- **Escopo — fazer:**
  1. Guardar o estado anterior: md5 de pg_get_functiondef das funções alteradas
  2. Disparar db-apply-migration.yml com a versão; aguardar a aprovação do ambiente production
  3. Conferir o post-check e abrir a PR do recibo em supabase/MIGRATIONS_SYNC_LOG.md
  4. Observar a execução seguinte dos jobs 567, 219 e 213
- **Escopo — NÃO fazer:** Não aplicar por MCP, painel ou db push; não rodar os jobs manualmente fora do horário para forçar resultado.
- **Arquivos/objetos esperados:** `.github/workflows/db-apply-migration.yml`; `supabase/MIGRATIONS_SYNC_LOG.md`; banco: supabase_migrations.schema_migrations, cron.job_run_details, funções alteradas na E081
- **Checklist de conclusão:**
  - [ ] Aprovação humana registrada (quem/quando)
  - [ ] Estado anterior/backup registrado (md5 das definições antigas)
  - [ ] Deploy de produção confirmado (id/URL registrado): run do db-apply-migration.yml concluída com sucesso
  - [ ] select count(*) from supabase_migrations.schema_migrations where version = '<versão>' → 1
  - [ ] PR mergeada na main (recibo em supabase/MIGRATIONS_SYNC_LOG.md)
  - [ ] Produção: com o leitor ainda em 402, select status from cron.job_run_details where jobid = 567 order by start_time desc limit 1 → 'failed'; se o saldo já voltou, 'succeeded' e a SQL A da E075 sem 402
  - [ ] Inventário atualizado: B-EST-01 → resolvido (E082)
- **Evidência a anexar:** Id da run, linha do ledger, link do recibo e saída da consulta ao cron.
- **Rollback:** Aplicar supabase/rollbacks/<versão>_rollback.sql pelo mesmo workflow (restaura as definições anteriores).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E083 — Fechar a correção da janela de leitura do harvest de estoque SPOT: 4 PRs iguais viram 1 aplicada

- **Rastreio:** EST-001, AX-09; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 4 · depois de: E008, E016 · paralelizável com: E068, E071, E072, E074 a E076, E079 a E081, E086 a E088, E090
- **Objetivo de negócio:** O alerta de estoque SPOT parado deixa de piscar e volta a significar problema de verdade.
- **Tipo:** banco-aplicacao · **Risco:** R3 · **Esforço:** P · **Aprovação humana:** sim
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Quatro PRs abertas trazem a mesma migration 'spot_harvest_janela_de_leitura_90min' com versões diferentes: #5518 (20261225100000, em lote com outras duas e com scripts/check-policies-baseline.mjs), #5603 (rascunho, 20261225100000), #5684 (20261225100000 + 20261225160000) e #5754 (só ela, 20261225240000). Nenhuma está no ledger do retrato. O motivo declarado é o alerta piscar com a janela de 60 min; eu não medi isso (é a SQL D da E008). ⚠ confirmar na execução: as versões 2026122510xxxx são anteriores à última aplicada (20261227130000) e '240000' não é um horário válido — conferir o que o preflight aceita. **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5754 (candidata a canônica (só a migration da janela)); #5603 (duplicata em rascunho); #5684 (duplicata + rotinas que falham); #5518 (duplicata em lote com policy de reset de senha e script de gate).
- **Escopo — fazer:**
  1. Só executar se a E008 registrar alertas 'spot_stock_stale' intermitentes ou falhas do harvest; caso contrário fechar como 'sem objeto' e pedir ao dono o fechamento das 4 PRs
  2. Levar ao dono a escolha de uma PR canônica (recomendação: a que traz só essa migration, hoje a #5754, se a versão passar no preflight) e o fechamento das outras três
  3. Depois do merge pelo dono: disparar db-apply-migration.yml, conferir post-check e registrar o recibo
  4. Repetir a SQL D da E008 24 h depois
- **Escopo — NÃO fazer:** Não abrir uma quinta PR com a mesma migration; não commitar em branch alheia; não aplicar por MCP.
- **Arquivos/objetos esperados:** `.github/workflows/db-apply-migration.yml`; `supabase/MIGRATIONS_SYNC_LOG.md`; banco: função fn_spot_stock_collect_harvest, cron 599 spot-stock-collect-harvest, cron 330 spot-estoque-parado-alerta
- **Checklist de conclusão:**
  - [ ] Reconfirmação: saída da SQL D da E008 anexada; com 0 alertas e 0 falhas em 7 dias a etapa fecha como 'sem objeto' e registra o pedido de fechamento das PRs #5518, #5603, #5684 e #5754
  - [ ] Decisão do dono registrada: PR canônica escolhida; gh pr view das outras três → state CLOSED
  - [ ] Aprovação humana registrada (quem/quando)
  - [ ] Estado anterior/backup registrado (md5 de pg_get_functiondef de fn_spot_stock_collect_harvest)
  - [ ] Deploy de produção confirmado (id/URL registrado): run do db-apply-migration.yml com sucesso e versão presente em supabase_migrations.schema_migrations
  - [ ] PR mergeada na main (a PR canônica com a migration e a PR do recibo em supabase/MIGRATIONS_SYNC_LOG.md)
  - [ ] Produção, 24 h depois: SQL D da E008 → 0 alertas 'spot_stock_stale' novos
  - [ ] Inventário atualizado: AX-09 → resolvido (E083)
- **Evidência a anexar:** Registro da escolha do dono, id da run, linha do ledger e saída da SQL D.
- **Rollback:** Aplicar o rollback da versão escolhida pelo workflow (volta a janela para 60 min).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E084 — Medir o que o registro em lote de 12–14/12 mudou de fato no banco (repositório × ledger × efeito)

- **Rastreio:** BD-007, BD-040, BD-043, BD-044, BD-049, BD-054, BD-061, AUT-054; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 4 · depois de: E002 · paralelizável com: E071, E072, E074, E075, E079 a E081, E086, E087
- **Objetivo de negócio:** O dono passa a saber quais correções antigas estão de fato valendo no banco e quais só foram carimbadas como aplicadas.
- **Tipo:** verificacao · **Risco:** R0 · **Esforço:** M · **Aprovação humana:** não
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Anexo A l.90/l.115/l.118-119/l.123/l.126/l.132 falavam em 103–111 versões só no repositório. Em 25/12 (retrato de 05:30 UTC × HEAD cdadf5b6a): 3.436 versões no repo × 3.446 no ledger; só-no-repo = 1 (20261226110000); só-no-ledger = 11 (001–005, 4 ids de 20260623*, 20260712 e 20261223150000, renumerada). O CHANGELOG do retrato mostra 272 versões entrando no ledger entre as coletas de 11/12 13:09 e 14/12 01:53 UTC; 185 linhas do ledger têm nome de arquivo (.sql) e statements vazios. MIGRATIONS_SYNC_LOG.md atribui o lote a 'psql direto replicando o passo apply', com autorização do dono de 12/12; recibos posteriores dizem 'executor e horário exatos: NÃO VERIFICADOS'. No meu parse, 184 versões têm o último recibo 'pendente' e já estão no ledger, e 4 recibos citam versão sem arquivo (20261209210100, 20261210130000, 20261209190001, 20261209190002). ⚠ confirmar na execução: o efeito versão a versão não foi conferido daqui. O resultado alimenta D11. **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5802 (reescreve 45 migrations que já estão no ledger (inclui 20261022100010 e uma das que concedem permissão em massa); muda o texto que esta etapa compara); #5789 (recupera 13 linhas de recibo do MIGRATIONS_SYNC_LOG.md; mesmo arquivo); #5786 (recibo da 20261223110000; mesmo arquivo); #5662 (recibo da 20261227130000 (hoje ainda 'pendente' no log, já no ledger)); #5781 (rascunho de portão de recibos; mesma checagem); #5593 (rascunho do ensaio de replay das migrations; fonte complementar para a classe 2).
- **Escopo — fazer:**
  1. Recalcular ao vivo a diferença repositório × ledger (lista de versões de supabase/migrations no HEAD × supabase_migrations.schema_migrations).
  2. Listar as versões do ledger registradas no lote (nome terminado em .sql e statements vazios) e, para cada uma, extrair do arquivo os objetos que ela cria/altera/remove (tabela, coluna, índice, função, policy, trigger, cron, GRANT/REVOKE).
  3. Classificar cada versão comparando com pg_catalog: (1) efeito presente; (2) sem efeito — objeto ausente ou definição diferente; (3) superada por migration posterior; (4) só dados — não classificável por catálogo.
  4. Marcar à parte as versões que contêm REVOKE, policy ou SECURITY DEFINER e caíram na classe 2, e as que contêm GRANT em massa ou DROP e caíram na classe 1.
  5. Listar os recibos de MIGRATIONS_SYNC_LOG.md que dizem 'pendente' para versão já presente no ledger e os recibos sem arquivo correspondente.
  6. Registrar o resultado no plano e entregar ao dono, sob D11, a lista das classes 2 de segurança e 1 de risco.
- **Escopo — NÃO fazer:** Não aplicar, reaplicar nem reparar nenhuma versão; não editar migration já registrada; não usar repair em lote; não escrever no banco (execute_sql só com SELECT).
- **Arquivos/objetos esperados:** `supabase/migrations/`; `supabase/MIGRATIONS_SYNC_LOG.md`; `supabase/baseline/` ⚠ confirmar; banco: supabase_migrations.schema_migrations, pg_catalog (pg_class, pg_proc, pg_policies, pg_indexes, pg_trigger), cron.job
- **Checklist de conclusão:**
  - [ ] Reconfirmar a evidência: diferença entre as versões de `ls supabase/migrations/*.sql` e `select version from supabase_migrations.schema_migrations` registrada (25/12 05:30 UTC: só-no-repo = 1, só-no-ledger = 11)
  - [ ] `select count(*) from supabase_migrations.schema_migrations where name like '%.sql' and coalesce(array_length(statements,1),0)=0` → número registrado (retrato de 25/12: 185; ⚠ ajustar o filtro se a coluna name não guardar o sufixo)
  - [ ] Tabela de classificação com 1 linha por versão do item anterior e exatamente uma das 4 classes → 0 linhas sem classe
  - [ ] Lista 'classe 2 com REVOKE/policy/SECURITY DEFINER' e lista 'classe 1 com GRANT em massa ou DROP' anexadas ao plano (podem ser vazias; contagem registrada)
  - [ ] Contagem de recibos 'pendente' cuja versão está no ledger registrada (parse de 25/12: 184) e lista dos recibos sem arquivo (parse de 25/12: 4)
  - [ ] Resultado registrado no plano + decisão de fluxo (seguir para E172 com a lista de recibos; levar as listas de risco a D11 / fechar BD-049 e BD-054)
  - [ ] Inventário atualizado: BD-049 → resolvido (E084); BD-054 → resolvido (E084)
  - [ ] Inventário atualizado: AUT-054 → resolvido (E084)
- **Evidência a anexar:** Planilha/arquivo de classificação por versão, saída das 3 queries, contagens registradas no plano.
- **Rollback:** Não se aplica (somente leitura).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E085 — Mapear as PRs abertas que mexem no banco: o que se repete, o que colide e em que ordem pode entrar

- **Rastreio:** B-BD-01; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 4 · depois de: E002 · paralelizável com: E071, E072, E074 a E076, E079 a E081, E086, E087
- **Objetivo de negócio:** O dono recebe uma lista curta — qual PR entra por assunto e quais são fechadas — em vez de 35 PRs disputando o mesmo arquivo.
- **Tipo:** verificacao · **Risco:** R0 · **Esforço:** P · **Aprovação humana:** não
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Em 25/12 há 35 PRs abertas com arquivo em supabase/migrations e 3 só de recibo (#5662, #5786, #5789). Mesmo SQL em várias: política de password_reset_requests (#5518, #5746, #5801); modelos de notificação e funções públicas do portal (#5761, #5801); desempenho de RLS em 16 policies (#5761, #5801); janela do harvest SPOT (#5518, #5603, #5684, #5754, #5801); colunas de products no replay (#5518, #5736, #5745, #5770, #5801); linter de views/backups (#5748, #5749, #5801); tabelas do Bitrix congeladas (#5764, #5801); rotinas agendadas que falham (#5518, #5602, #5684, #5809, #5810); GRANT de estoque/fornecedores (#5738, #5753). Números de versão repetidos: 20261227140000 em 5 PRs com 4 migrations diferentes (#5748, #5749, #5753, #5810, #5799); 20261227150000 (#5800 × #5801); 20261227120000 (#5609 × #5764); 20261226090000 (#5560/#5816) e 20261226080000 (#5736/#5745) repetem versão já aplicada na main; #5518 e #5770 usam 20260510190000, anterior ao baseline. A #5801 declara ser o resgate de 9 migrations (20261227144000–170000) para aplicar uma a uma, em ordem; no corpo e na lista de arquivos os números 155000/170000 aparecem trocados (⚠ conferir). banco-migrations.md: versão aplicada fora de ordem depois do baseline quebra o replay do drift-check. AGENTS.md: conflito entre PRs de agentes é decisão do dono. **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5801 (consolida 9 migrations de vários assuntos; candidata a PR única por assunto); #5802 (edita 45 migrations já registradas — tratar à parte: não é migration nova); #5761 (repete 3 migrations da #5801 com outros números); #5748 (repete 2 migrations da #5801 e traz o ajuste do script do linter que a #5801 não tem); #5749 (repete as 2 migrations da #5748); #5753 (colide em 20261227140000 e contraria a regra de informação restrita); #5738 (mesmo assunto da #5753, duas cópias); #5518 (4 migrations, 3 delas repetidas na #5801 e 1 nas #5684/#5810); #5770 (usa versão 20260510190000, anterior ao baseline); #5736 (duas cópias da mesma migration; uma repete versão já aplicada); #5745 (repete versão já aplicada (20261226080000)); #5816 (usa 20261226090000, versão já aplicada com outro conteúdo (assunto de acesso)); #5593 (rascunho do ensaio de replay). A #5809 substituiu a #5737 em 25/12; A #5810 substituiu a #5782 em 25/12; A #5816 substituiu a #5561 em 25/12.
- **Escopo — fazer:**
  1. Listar as PRs abertas com migration (número, autor, rascunho, versões, assunto) a partir da API do GitHub.
  2. Agrupar por assunto e marcar, em cada grupo, qual PR é a mais completa e quais repetem o mesmo SQL (comparar o conteúdo, não só o nome).
  3. Listar os números de versão repetidos entre PRs e contra o ledger, e as versões menores que a maior versão já aplicada.
  4. Montar a ordem de aplicação proposta (versão crescente) e indicar a que etapa do plano pertence cada migration da #5801.
  5. Entregar o mapa ao dono como insumo de D08.
- **Escopo — NÃO fazer:** Não fechar, mergear, rebasear nem comentar em PR; não renumerar migration de PR alheia; não abrir PR nova para assunto que já tem PR.
- **Arquivos/objetos esperados:** `supabase/migrations/`; `supabase/MIGRATIONS_SYNC_LOG.md`; `scripts/check-migration-filename-contract.mjs`; banco: supabase_migrations.schema_migrations
- **Checklist de conclusão:**
  - [ ] Reconfirmar a evidência: `gh pr list --state open --limit 200 --json number,files` filtrado por supabase/migrations/ → contagem registrada (25/12: 35 com migration + 3 só de recibo)
  - [ ] Tabela 'assunto → PRs → PR mais completa → PRs repetidas' com todas as PRs da contagem acima → 0 PRs sem grupo
  - [ ] Lista de versões repetidas entre PRs e de versões já presentes no ledger → registrada (25/12: 20261227140000, 20261227150000, 20261227120000, 20261226090000, 20261226080000, 20260510190000, entre outras)
  - [ ] Ordem de aplicação proposta em versão crescente, com a etapa do plano responsável por cada migration da #5801
  - [ ] Resultado registrado no plano + decisão de fluxo (levar a D08; seguir para E088 e E145 depois da resposta / fechar item se não restar PR com migration)
  - [ ] Inventário atualizado: B-BD-01 → parcial (E085); fecha com o resultado registrado nesta etapa
- **Evidência a anexar:** Tabela de PRs por assunto e lista de colisões anexadas ao plano.
- **Rollback:** Não se aplica (somente leitura).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E086 — Fazer a produção receber só commit com Gate Final verde, com promoção automática quando o gate conclui

- **Rastreio:** B-INF-01, B-X-04, B-X-24, AX-05, AX-18, INF-002; origem 11/10: A11:AQ-008
- **Onda / ordem:** Onda 4 · depois de: E043 · paralelizável com: E068 a E085, E088 a E091
- **Objetivo de negócio:** Código reprovado pela CI deixa de chegar ao cliente, e código aprovado deixa de ficar parado esperando o próximo commit.
- **Tipo:** ci-workflow · **Risco:** R3 · **Esforço:** M · **Aprovação humana:** sim
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** A auditoria omite a evidência destes itens; o que segue foi medido em 25/12 por fonte pública. A falha de 05/12 (todo deploy caía) foi fechada em 11/12 (docs/postmortems/POSTMORTEM_2026-12-11_VERCEL_PRODUCAO_CONGELADA_SSO.md; #4987, #5020, #5132). Hoje o porteiro (vercel.json:22 → scripts/check-vercel-promotion-gate.mjs) não segura: a Vercel avalia ~6 s depois do push, quando o run do gate ainda está na fila, e o ramo de :84-94 libera. Provas: b5d92bbb4 e 7c08dab62 têm 'Gate Final - Deploy Ready' = failure e deploy de produção READY (dpl_7ZFMtFUMP7re5tgjdbwopGTa2Goh, dpl_B2mMzGFZLhJ3gVbx5tE7UTnFBeZT); cdadf5b6a foi ao ar às 05:10:46Z com o log 'run de deploy-gates.yml ainda em fila ... nenhum veredito a esperar' e o Gate 3 dele falhou às 05:26Z. No sentido oposto, quando o run já começou o script pula (:219 'será promovido quando o gate passar') e nada redispara: 6e7a1de16, f47640326 e 3c5ad4fde ficaram CANCELED. Dos últimos 40 pushes da main, 14 tiveram gate failure. Seguem abertas as ações 4 e 5 do post-mortem de 11/12 (conferência da configuração do projeto Vercel; comentário do exit 75 em :29-31 e :138, que não corresponde ao observado). Marquei bloqueada_por_anexo_privado=false porque a etapa trata só o que foi medido em fonte pública; o anexo privado entra como conferência no checklist. **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5793 (mesmo arquivo (deploy-gates.yml); combinar ordem antes de começar); #5777 (mesmo arquivo (deploy-gates.yml)); #5775 (mesmo arquivo (deploy-gates.yml)); #5667 (mesmo arquivo (deploy-gates.yml)); #5591 (mesmo arquivo e mesmo assunto (fila do Deploy Gates)); #5528 (mesmo arquivo (deploy-gates.yml)); #5787 (toca vercel.json).
- **Escopo — fazer:**
  1. Reconfirmar a medição com os comandos do checklist; se já houver correção de terceiros mergeada, fechar com a prova.
  2. Levar o desenho na PR para o dono aprovar: a promoção de produção passa a ser disparada pelo próprio deploy-gates.yml em push na main, em job que só roda com 'Gate Final - Deploy Ready' = success, reaproveitando o caminho de deploy-vercel.yml (build, deploy --prod, smoke em /api/health e /api/ready, rollback automático).
  3. No porteiro, deixar de liberar o build nativo da main enquanto o gate não tiver success (retirar o ramo 'em fila → libera'), para não existir promoção sem veredito nem promoção em dobro; manter preview e o escape GATE_VERCEL_FORCE.
  4. Atualizar scripts/check-vercel-promotion-gate.unit.mjs para o novo contrato.
  5. Corrigir o comentário do exit 75 no script e a linha do P0 #38 em docs/pendencias/_ordem.md:78 (B-X-24).
  6. Abrir a PR e deixá-la aberta para o dono (governança: .github/** e script de portão).
  7. Depois do merge: registrar um commit promovido pelo job novo e a contraprova de um commit com gate vermelho sem deploy.
- **Escopo — NÃO fazer:** Não desligar o porteiro, não criar projeto novo na Vercel, não mexer em ssoProtection nem em variáveis do projeto, não cancelar runs de CI de terceiros, não forçar falha de gate para testar. Não editar deploy-gates.yml por cima das PRs abertas no mesmo arquivo.
- **Arquivos/objetos esperados:** `vercel.json`; `scripts/check-vercel-promotion-gate.mjs`; `scripts/check-vercel-promotion-gate.unit.mjs`; `.github/workflows/deploy-gates.yml`; `.github/workflows/deploy-vercel.yml`; `docs/pendencias/_ordem.md`
- **Checklist de conclusão:**
  - [ ] Reconfirmar: gh api repos/adm01-debug/Promo_Gifts_V4/commits/b5d92bbb484d2d96e279a72786522d8f5f88a72a/check-runs --jq '.check_runs[]|select(.name=="Gate Final - Deploy Ready")|.conclusion' → failure, e Vercel list_deployments (sha=b5d92bbb…) → READY; se a correção já estiver na main, fechar como 'resolvido por terceiros' com o nº da PR
  - [ ] Anexo privado conferido (E003) ou registrado como indisponível, sem copiar o conteúdo para a PR
  - [ ] node --test scripts/check-vercel-promotion-gate.unit.mjs → 0 falhas, com o caso 'run em fila não promove a main'
  - [ ] npx --yes actionlint .github/workflows/deploy-gates.yml → 0 erros e node scripts/check-workflow-contracts.mjs --gate → exit 0
  - [ ] grep -n 'P0 #38' docs/pendencias/_ordem.md não contém mais 'RESOLVIDO em 04/12' sem a ressalva da medição
  - [ ] Aprovação humana registrada (quem/quando) na PR
  - [ ] PR mergeada na main
  - [ ] Run de deploy-gates.yml em push da main com o job de promoção = success e id do deployment da Vercel registrado
  - [ ] Deploy de produção confirmado (id/URL registrado): curl -s https://www.promogifts.com.br/api/health | jq -r .commit = SHA do merge
  - [ ] Contraprova: o primeiro commit da main com 'Gate Final - Deploy Ready' = failure depois do merge não tem deployment de produção READY (gh api repos/adm01-debug/Promo_Gifts_V4/deployments?sha=<sha>)
  - [ ] Inventário atualizado: B-INF-01, B-X-04, B-X-24, AX-05, AX-18 → resolvido (E086)
- **Evidência a anexar:** Link da PR, id do run com o job de promoção, id/URL do deployment, saída do /api/health e a contraprova do commit vermelho.
- **Rollback:** git revert do squash da PR: volta ao ignoreCommand atual. Se a produção precisar sair na hora, usar o fallback manual deploy-vercel.yml.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E087 — Conferir que a produção só é publicada depois do Gate Final verde e fechar os itens do porteiro

- **Rastreio:** CI-002, CI-106; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 4 · depois de: E086 · paralelizável com: E068 a E085, E088 a E091
- **Objetivo de negócio:** Fica provado que nenhum código chega ao cliente antes de o portão de qualidade dar o veredito.
- **Tipo:** verificacao · **Risco:** R0 · **Esforço:** P · **Aprovação humana:** não
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Anexo A l.174 (CI-002, P0 implementado errado) e anexo C l.113 (linha 106). O efeito de 05/12 ('todo deploy falha', B-CI-01) acabou: em 25/12 os deployments de produção 8837013248 e 8836159654 estão `success`. Mas o porteiro (vercel.json:22 → scripts/check-vercel-promotion-gate.mjs) libera quando o run do gate ainda está `queued` (:22-28, :88, desde a #5132 de 12/12): o deploy de 3b38e483 concluiu ~30 s depois do merge. E 3 commits só de docs/.github ficaram com 'Deployment was blocked' em 25/12. A correção é da E086; esta etapa só confere e fecha os IDs do domínio de CI. **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5764 (altera vercel.json); #5787 (altera vercel.json).
- **Escopo — fazer:**
  1. Depois de E086 entregue, pegar os 5 commits mais recentes da main que tocam código.
  2. Para cada um, comparar o horário de conclusão do check 'Gate Final - Deploy Ready' do push com o horário do status `success` do deployment de produção.
  3. Conferir que commit com Gate Final vermelho no push não tem deployment de produção `success`.
  4. Registrar o resultado e fechar ou devolver à capacidade.
- **Escopo — NÃO fazer:** Não alterar vercel.json nem o script (de outra etapa). Não usar `GATE_VERCEL_FORCE`.
- **Arquivos/objetos esperados:** `vercel.json`; `scripts/check-vercel-promotion-gate.mjs`
- **Checklist de conclusão:**
  - [ ] Reconfirmar a evidência: para o commit mais recente de código na main, `gh api repos/adm01-debug/Promo_Gifts_V4/commits/<sha>/check-runs --jq '.check_runs[] | select(.name=="Gate Final - Deploy Ready") | .completed_at'` e `gh api repos/adm01-debug/Promo_Gifts_V4/deployments?sha=<sha>` + statuses → os dois horários registrados.
  - [ ] Em 5 de 5 commits de código: horário do `success` do deployment de produção ≥ horário de conclusão do Gate Final (success) do mesmo sha.
  - [ ] Nenhum sha com Gate Final `failure` no push tem deployment de produção `success` nos últimos 20 commits da main (lista registrada).
  - [ ] Resultado registrado no plano + decisão de fluxo (fechar itens / devolver a E086 com os shas que falharam)
  - [ ] Inventário atualizado: CI-002 → resolvido (E087)
  - [ ] Inventário atualizado: CI-106 → resolvido (E087)
- **Evidência a anexar:** Tabela sha × horário do gate × horário do deploy.
- **Rollback:** Não se aplica (somente leitura).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E088 — Concluir a correção já escrita para os 13 erros do verificador de segurança do Supabase (views e tabelas de backup)

- **Rastreio:** BD-012, BD-041, BD-051, B-BD-07, BD-316; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 4 · depois de: E003, E085 · paralelizável com: E068 a E083, E086, E087, E090, E091
- **Objetivo de negócio:** O verificador de segurança do banco volta a ficar verde e passa a avisar de verdade quando aparecer um problema novo.
- **Tipo:** banco-migration · **Risco:** R3 · **Esforço:** M · **Aprovação humana:** sim
- **Decisão pendente:** D08
- **Contexto mínimo:** Anexo B, 'Linter de segurança do banco reativado mas vermelho em 100% das execuções' (B-BD-07) e anexo A l.93, l.116, l.124 (BD-012, BD-041, BD-051; evidência de BD-041 e BD-051 omitida). Em 25/12 02:00 UTC a run 51705896759 de supabase-linter-gate.yml falhou com '1303 findings (26 ERROR, 1263 WARN); 13 ERROR não revisados'; todas as execuções listadas de 21/12 a 25/12 falharam. A correção já existe em PRs abertas e não deve ser reescrita: #5748 (2 migrations + scripts/check-supabase-linter.mjs + .security/rls-no-policy-allowlist.json), #5749 (as mesmas 2 migrations) e #5801 (o mesmo SQL renumerado, sem o script). A ordem das duas migrations é inversa entre #5748 e #5801 (⚠ conferir dependência). Regra de negócio P06 (docs/pendencias/_regras-de-negocio.md): duas views ficam DEFINER de propósito e entram na lista revisada do script, não na migration. O que pode ser conferido sem o anexo: os 13 ERROR do log público. O fechamento de BD-041 e BD-051 exige o anexo privado. **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5748 (já contém as 2 migrations, o script e a allowlist — é a etapa: concluir com o autor/dono); #5749 (repete as 2 migrations da #5748); #5801 (repete o SQL renumerado (20261227154000 e 20261227170000), sem o script); #5769 (corrige a view de faixa de preço do site (uma das apontadas pelo linter)).
- **Escopo — fazer:**
  1. Ler a lista atual de ERROR do gate (run mais recente na main).
  2. Na PR escolhida pelo dono em D08, conferir erro a erro: tratado pela migration (security_invoker na view; RLS/REVOKE na tabela de backup) ou por entrada revisada e justificada no script.
  3. Para cada view que muda para security_invoker, conferir quem a lê (busca em src/ e supabase/functions/) e se esse papel tem policy nas tabelas de base.
  4. Se a PR escolhida for a #5801: pedir ao autor da #5748 que a reduza ao script e à allowlist (ou abrir PR só com esses dois arquivos — governança, fica aberta para o dono).
  5. Conferir a lista do anexo privado de BD-041/BD-051 contra o que as migrations tratam e registrar o que ficar de fora.
  6. Deixar a PR pronta (CI verde) para aprovação; não escrever migration nova.
- **Escopo — NÃO fazer:** Não escrever outra migration para o mesmo assunto; não converter as duas views que a regra P06 mantém DEFINER; não ampliar a lista de revisadas sem justificativa por view; não aplicar.
- **Arquivos/objetos esperados:** `scripts/check-supabase-linter.mjs`; `.security/rls-no-policy-allowlist.json`; `.github/workflows/supabase-linter-gate.yml`; `supabase/migrations/20261227154000_fecha_backups_e_view_do_aviso_supabase.sql (PR #5801)` ⚠ confirmar; `supabase/migrations/20261227170000_linter_views_e_backups.sql (PR #5801)` ⚠ confirmar; `docs/pendencias/_regras-de-negocio.md`; banco: views de public apontadas pelo linter (10), tabelas de backup apontadas pelo verificador, pg_class.reloptions (security_invoker)
- **Checklist de conclusão:**
  - [ ] Reconfirmar a evidência: `gh run list --workflow supabase-linter-gate.yml --branch main --limit 1 --json conclusion,databaseId` → conclusion registrada (25/12: failure, 13 ERROR não revisados; se success: fechar como 'resolvido por terceiros')
  - [ ] Tabela 'ERROR do log → tratado por migration | tratado por entrada revisada' com 13 linhas → 0 linhas sem tratamento
  - [ ] Para cada view convertida: busca do nome em src/ e supabase/functions/ registrada e policy de leitura existente para o papel leitor nas tabelas de base (query em pg_policies) → 0 views que deixariam tela sem dado
  - [ ] As duas views da regra P06 continuam sem security_invoker na migration: `rg -n '<nome>' <migrations da PR>` → 0 ocorrências de alteração
  - [ ] Lista do anexo privado de BD-041/BD-051 conferida → número de views fora das migrations registrado (0, ou lista levada ao dono)
  - [ ] CI da PR com o passo 'Validate static allowlist (PR only)' de supabase-linter-gate.yml em success (a checagem ao vivo só roda em push/agendamento — fica para a E089)
  - [ ] PR escolhida com CI verde e número registrado; PR de script/allowlist (se separada) aberta para o dono
  - [ ] Aprovação humana registrada (quem/quando) antes de qualquer merge ou aplicação; sem ela, a PR fica aberta
  - [ ] Inventário atualizado: BD-012, BD-041, BD-051, B-BD-07, BD-316 → parcial (E088); o fechamento depende de E089
- **Evidência a anexar:** Tabela dos 13 erros, link das PRs, saída do script.
- **Rollback:** Nenhuma mudança aplicada nesta etapa; fechar a PR complementar se aberta.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E089 — Aplicar a correção das views e tabelas de backup e deixar o verificador de segurança verde

- **Rastreio:** BD-012, BD-041, BD-051, B-BD-07, BD-316; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 4 · depois de: E003, E016, E088 · paralelizável com: E068, E071, E072, E074 a E076, E079 a E081, E086, E087, E090
- **Objetivo de negócio:** O aviso semanal de segurança do Supabase para de acusar erro e o portão do repositório volta a passar.
- **Tipo:** banco-aplicacao · **Risco:** R3 · **Esforço:** P · **Aprovação humana:** sim
- **Decisão pendente:** D08
- **Contexto mínimo:** Aplica as duas migrations conferidas na E088, uma versão por vez, na ordem definida lá. O workflow sempre faz checkout da main (db-apply-migration.yml:81) e exige o campo approved_by (:105-114): a PR da migration precisa estar mergeada antes do disparo. Se a PR escolhida for a #5801, as outras 7 migrations dela pertencem a outros assuntos e todas precisam entrar em ordem de versão. **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5801 (PR candidata; contém outras 7 migrations de outros assuntos); #5748 (PR candidata alternativa); #5749 (duplicata da #5748).
- **Escopo — fazer:**
  1. Com a aprovação do dono, mergear a PR escolhida (e a do script/allowlist, se separada).
  2. Disparar db-apply-migration.yml para cada uma das duas versões, na ordem, com approved_by.
  3. Disparar supabase-linter-gate.yml na main e ler o resultado.
  4. Abrir cada tela/relatório que lê uma view convertida com um usuário de cada papel leitor e conferir que os dados continuam vindo.
- **Escopo — NÃO fazer:** Não aplicar por MCP/painel; não pular a ordem de versão; não marcar ERROR como revisado só para o gate passar.
- **Arquivos/objetos esperados:** `.github/workflows/db-apply-migration.yml`; `supabase/MIGRATIONS_SYNC_LOG.md`; `.github/workflows/supabase-linter-gate.yml`; banco: views de public apontadas pelo linter, tabelas de backup apontadas pelo verificador, supabase_migrations.schema_migrations
- **Checklist de conclusão:**
  - [ ] Estado anterior/backup registrado: `select c.relname, c.reloptions from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='v'` salvo antes da aplicação
  - [ ] Aprovação humana registrada (quem/quando)
  - [ ] PR mergeada na main
  - [ ] Deploy de produção confirmado (id/URL registrado): 2 runs do db-apply-migration.yml com conclusion success, na ordem
  - [ ] As duas versões presentes no ledger (query → 2 linhas) e recibos em MIGRATIONS_SYNC_LOG.md
  - [ ] `select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r' and c.relname like '\_bkp\_%' and not c.relrowsecurity` → 0
  - [ ] Run de supabase-linter-gate.yml na main → conclusion success com '0 ERROR não revisados' no log (id registrado)
  - [ ] Comportamento observado em produção: cada view convertida devolve linhas para o papel leitor esperado (query com `set local role` em transação com ROLLBACK) → 0 views vazias que antes tinham dado
  - [ ] Inventário atualizado: BD-012 → resolvido (E089); B-BD-07 → resolvido (E089); BD-316 → resolvido (E089); BD-041 → resolvido (E089); BD-051 → resolvido (E089)
- **Evidência a anexar:** Ids das runs (aplicação e gate), recibos, saída das queries.
- **Rollback:** Arquivos de rollback das duas migrations (existem nas PRs), aplicados como migration compensatória pela mesma esteira.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E090 — Escrever a migration que recria o índice em uso derrubado por engano no lote de 14/12

- **Rastreio:** BD-450; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 4 · depois de: E002 · paralelizável com: E068 a E083, E086 a E089
- **Objetivo de negócio:** As consultas de histórico de estoque por variação voltam a usar índice em vez de varrer a tabela inteira.
- **Tipo:** banco-migration · **Risco:** R3 · **Esforço:** P · **Aprovação humana:** sim
- **Decisão pendente:** D11
- **Contexto mínimo:** docs/pendencias/_decisao-3-migrations-destrutivas-2026-12-02.md, seção 2: veredito 'NÃO APLICAR como está (causaria regressão)' para a 20261022100011 — idx_sds_variant_id tinha 3.501 varreduras e 26 MB; idx_snapshots_captured_at, 14. Mesmo assim a versão entrou no ledger no lote e teve efeito: o CHANGELOG do retrato (coleta de 14/12 01:53 UTC) lista os 6 índices em 'indexes removido' e acrescenta o lint fk_without_index para stock_daily_summary.stock_daily_summary_variant_id_fkey. idx_pi_content_hash já precisou voltar (20261226090000_indice_hash_das_fotos_volta, aplicada). Não há arquivo de rollback para a 20261022100011 e a definição original do índice não está no repositório (⚠ recuperar do histórico do retrato anterior a 14/12 ou do baseline anterior). A PR pode ser aberta sem a resposta de D11; a aplicação espera a aprovação. **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5802 (edita o arquivo irmão 20261022100010_perf_rls_auth_uid_wrapper.sql, que o mesmo veredito manda não aplicar).
- **Escopo — fazer:**
  1. Reconfirmar que o índice não existe e medir as varreduras sequenciais em public.stock_daily_summary desde 14/12.
  2. Recuperar a definição original (coluna(s), tipo, cláusula WHERE se houver) do histórico do retrato ou do baseline anterior a 14/12.
  3. Decidir, com números, se idx_snapshots_captured_at volta junto (14 varreduras em 02/12): medir consultas por captured_at em stock_snapshots.
  4. Escrever a migration (CREATE INDEX IF NOT EXISTS, no molde da 20261226090000) com rollback (DROP INDEX) e estimativa de tempo/bloqueio; abrir a PR.
- **Escopo — NÃO fazer:** Não recriar os 4 índices que o veredito deu como sem uso; não editar a 20261022100011; não usar CONCURRENTLY sem conferir que a esteira roda fora de transação (o apply usa psql -1); não aplicar.
- **Arquivos/objetos esperados:** `docs/pendencias/_decisao-3-migrations-destrutivas-2026-12-02.md`; `supabase/migrations/20261022100011_perf_drop_unused_indexes.sql`; `supabase/migrations/20261226090000_indice_hash_das_fotos_volta.sql`; `supabase/migrations/<nova>_indice_variacao_do_resumo_de_estoque_volta.sql` ⚠ confirmar; `supabase/rollbacks/<nova>_rollback.sql` ⚠ confirmar; banco: public.stock_daily_summary, índice idx_sds_variant_id, índice idx_snapshots_captured_at, pg_stat_user_tables
- **Checklist de conclusão:**
  - [ ] Reconfirmar a evidência: `select count(*) from pg_indexes where schemaname='public' and indexname='idx_sds_variant_id'` → 0 (se 1: fechar como 'resolvido por terceiros')
  - [ ] `select seq_scan, idx_scan, n_live_tup from pg_stat_user_tables where relname='stock_daily_summary'` → valores registrados
  - [ ] Definição original recuperada e citada na PR com a fonte (arquivo e data do retrato/baseline)
  - [ ] Decisão sobre idx_snapshots_captured_at registrada com o número medido (entra / não entra)
  - [ ] Migration com cabeçalho `-- Rollback:` e arquivo de rollback; `rg -n -i 'drop index' <arquivo da migration>` → 0
  - [ ] CI da PR verde (Gate 1.3 e contrato de nome de arquivo); PR aberta (número registrado), sem merge
  - [ ] Aprovação humana registrada (quem/quando) antes de qualquer merge ou aplicação; sem ela, a PR fica aberta
  - [ ] Inventário atualizado: BD-450 → parcial (E090); o fechamento depende de E091
- **Evidência a anexar:** Link da PR, saída das queries, fonte da definição do índice.
- **Rollback:** Fechar a PR; nada foi aplicado.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E091 — Aplicar a volta do índice de estoque por variação e medir o uso

- **Rastreio:** BD-450; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 4 · depois de: E016, E090 · paralelizável com: E068, E071, E072, E074 a E076, E079 a E081, E086 a E088
- **Objetivo de negócio:** A consulta de histórico de estoque volta ao tempo de antes de 14/12.
- **Tipo:** banco-aplicacao · **Risco:** R3 · **Esforço:** P · **Aprovação humana:** sim
- **Decisão pendente:** D11
- **Contexto mínimo:** Aplica a migration da E090. O workflow sempre faz checkout da main (db-apply-migration.yml:81) e exige o campo approved_by (:105-114): a PR da migration precisa estar mergeada antes do disparo. Criar índice em tabela grande bloqueia escrita durante a criação: aplicar em horário de baixo uso.
- **Escopo — fazer:**
  1. Com a aprovação do dono, mergear a PR da E090 e disparar db-apply-migration.yml com a versão e approved_by, em horário de baixo uso.
  2. Conferir que o índice existe e é válido, e que o lint de FK sem índice sumiu na coleta seguinte do retrato.
  3. Medir idx_scan 24 h depois.
- **Escopo — NÃO fazer:** Não aplicar por MCP/painel; não aplicar em horário de carga de estoque.
- **Arquivos/objetos esperados:** `.github/workflows/db-apply-migration.yml`; `supabase/MIGRATIONS_SYNC_LOG.md`; banco: public.stock_daily_summary, índice idx_sds_variant_id, supabase_migrations.schema_migrations
- **Checklist de conclusão:**
  - [ ] Estado anterior/backup registrado: seq_scan e idx_scan de stock_daily_summary antes da aplicação
  - [ ] Aprovação humana registrada (quem/quando)
  - [ ] PR mergeada na main
  - [ ] Deploy de produção confirmado (id/URL registrado): run do db-apply-migration.yml com conclusion success
  - [ ] `select indisvalid from pg_index where indexrelid='public.idx_sds_variant_id'::regclass` → true; versão no ledger (query → 1); recibo em MIGRATIONS_SYNC_LOG.md
  - [ ] Retrato seguinte: `rg -n 'stock_daily_summary_variant_id_fkey' docs/contexto/supabase/lints.md` → 0 ocorrências
  - [ ] Comportamento observado em produção: `select idx_scan from pg_stat_user_indexes where indexrelname='idx_sds_variant_id'` → maior que 0 após 24 h
  - [ ] Inventário atualizado: BD-450 → resolvido (E091)
- **Evidência a anexar:** Id da run, recibo, saída das queries antes/depois.
- **Rollback:** DROP INDEX do arquivo de rollback da E090, como migration compensatória pela mesma esteira.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E092 — Verificação da onda 4: rotinas, integrações e publicação

- **Rastreio:** 41 IDs — AUT-001, AUT-054, AX-05, AX-06, AX-09, AX-14, AX-16, AX-18, B-BD-01, B-BD-07, B-CI-03, B-EST-01, B-INF-01, B-INF-02, B-X-04, B-X-12, B-X-24, BD-007, BD-012, BD-040, BD-041, BD-043, BD-044, BD-049, BD-051, BD-054, BD-061, BD-316, BD-450, CI-002, CI-106, CRM-002, CRM-013, EDG-012, EST-001, EST-010, EST-011, INF-002, INF-003, INF-048, MOC-016
- **Onda / ordem:** Onda 4 · depois de: E068 a E091 (concluídas ou marcadas ⛔) · paralelizável com: nenhuma
- **Objetivo de negócio:** O dono sabe o que a onda 4 entregou de verdade, com prova, e o que ficou parado e por quê.
- **Tipo:** verificacao · **Risco:** R0 · **Esforço:** P · **Aprovação humana:** não
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Fecha a onda 4 (E068 a E091). Etapa bloqueada por decisão, por anexo privado ou por PR de terceiro não segura a onda: ela entra no relatório como ⛔, com o motivo, e a onda seguinte começa.
- **Escopo — fazer:**
  1. Para cada etapa concluída de E068 a E091, repetir o último item de comportamento do checklist dela.
  2. Conferir se a linha da etapa no CSV e os IDs na matriz estão com o mesmo estado.
  3. Escrever o resumo da onda em até 10 linhas, em linguagem de negócio.
- **Escopo — NÃO fazer:** Não corrigir falha encontrada: reabrir a etapa como ↩ ou registrar em "Achados fora de escopo".
- **Arquivos/objetos esperados:** `docs/plano-execucao-2026-12-25/PLANO_200_ETAPAS.md`; `docs/plano-execucao-2026-12-25/plano_200_etapas.csv`
- **Checklist de conclusão:**
  - [ ] Tabela E068 a E091 × estado × prova sem célula vazia
  - [ ] `awk -F, 'NR>1' docs/plano-execucao-2026-12-25/plano_200_etapas.csv` das etapas da onda → 0 com status "pendente" ou "em andamento"
  - [ ] Loja em produção responde: `curl -s -o /dev/null -w "%{http_code}" https://www.promogifts.com.br` → 200 (data e hora registradas)
  - [ ] Falhas encontradas: 0, ou cada uma ligada à etapa reaberta
  - [ ] Resultado registrado no plano + decisão de fluxo (seguir para a onda seguinte / reabrir etapa)
  - [ ] Inventário atualizado: cada ID da linha de rastreio com o estado final da onda
- **Evidência a anexar:** Tabela da onda e resumo de até 10 linhas.
- **Rollback:** Não se aplica (somente leitura).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### Onda 5 — Bases que destravam o resto

_Pôr de pé testes, portões e ambiente que hoje impedem provar as outras entregas._

### E093 — Classificar os alertas graves abertos da análise de código

- **Rastreio:** AUT-058; origem 11/10: A08:CI-062, A09:PCB-010, A11:AQ-052
- **Onda / ordem:** Onda 5 · depois de: E002 · paralelizável com: E094 a E118, E120 a E123
- **Objetivo de negócio:** O dono sabe quantos alertas são risco de verdade e quantos são ruído.
- **Tipo:** verificacao · **Risco:** R0 · **Esforço:** M · **Aprovação humana:** não
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** A última fotografia versionada é de 14/10: 62 alertas, 38 graves (docs/ci/CODEQL_ALERTS_BASELINE.json). A auditoria estimou ~25 graves abertos em 28/11. A API devolve 403 para o acesso desta leitura; o executor usa o conector GITHUB - MCP - FOREVER.
- **Escopo — fazer:**
  1. Baixar a lista de alertas abertos.
  2. Classificar cada alerta grave: corrigir, descartar com motivo, ou já resolvido no código.
  3. Agrupar os de "corrigir" por regra e estimar tamanho.
  4. Entregar a lista detalhada ao dono em privado e só os números no plano.
- **Escopo — NÃO fazer:** Não descartar alerta nesta etapa; não publicar arquivo e linha de alerta aberto.
- **Arquivos/objetos esperados:** `docs/ci/CODEQL_ALERTS_BASELINE.json`; `.github/workflows/codeql.yml`
- **Checklist de conclusão:**
  - [ ] Total e número de graves abertos registrados com a data da leitura
  - [ ] Tabela de classificação com 1 linha por alerta grave e 0 sem classe
  - [ ] Resultado registrado no plano + decisão de fluxo (há "corrigir" → E125; nenhum → descartar com motivo e fechar)
  - [ ] Inventário atualizado: AUT-058 → parcial (E093); o fechamento depende de E125
- **Evidência a anexar:** Contagens e tabela (privada).
- **Rollback:** Não se aplica (somente leitura).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E094 — Listar os conectores que os agentes usam e o que cada um consegue alterar

- **Rastreio:** AUT-027; origem 11/10: A08:CI-076
- **Onda / ordem:** Onda 5 · depois de: E002 · paralelizável com: E093, E095 a E123
- **Objetivo de negócio:** O dono vê quais integrações podem mexer na produção e corta as que não precisam.
- **Tipo:** verificacao · **Risco:** R0 · **Esforço:** M · **Aprovação humana:** não
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Nunca foi feito (A08 CI-076). As regras do repositório já citam conectores com papel diferente (GITHUB - MCP - FOREVER, SUPABASE - GESTÃO DE PRODUTOS), e a regra 'execute_sql só leitura' é combinado, não trava técnica.
- **Escopo — fazer:**
  1. Listar cada conector disponível para os agentes: sistema, projeto, só leitura ou escrita.
  2. Marcar os que alcançam a produção deste sistema e se a escrita é usada.
  3. Propor ao dono a redução (modo somente leitura, projeto único).
  4. Guardar a lista fora do repositório público e publicar só o resumo.
- **Escopo — NÃO fazer:** Não desconectar nada; não publicar nome interno, endereço ou alcance de conector em documento público.
- **Arquivos/objetos esperados:** `docs/agentes/banco-migrations.md`
- **Checklist de conclusão:**
  - [ ] Tabela entregue ao dono em privado com 1 linha por conector e as colunas sistema, alcance, escrita (sim/não) e uso
  - [ ] Contagem no plano: total, com escrita na produção, com escrita não usada
  - [ ] Resultado registrado no plano + decisão de fluxo (escrita não usada > 0 → dono reduz o acesso no painel do conector; senão fechar)
  - [ ] Inventário atualizado: AUT-027 → resolvido (E094)
- **Evidência a anexar:** Contagens e data de entrega.
- **Rollback:** Não se aplica (somente leitura).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E095 — Registrar as decisões do Kit Maker (D1 a D8 do plano antigo) e do mockup (D1 e D2) num documento versionado

- **Rastreio:** KIT-034, DOC-002, DOC-003, DOC-004, DOC-005; origem 11/10: A04:KMX-004
- **Onda / ordem:** Onda 5 · depois de: E004 · paralelizável com: E093, E094, E096 a E123
- **Objetivo de negócio:** As regras do Kit Maker que só o dono pode dar ficam escritas num lugar só; quem for mexer no kit para de presumir.
- **Tipo:** docs · **Risco:** R0 · **Esforço:** P · **Aprovação humana:** não
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** D1–D8 estão definidas em `docs/plans/KIT_MAKER_PLANO_CORRECOES_50_ETAPAS_2026-09-27.md:76-83` (D1 fechamento, D2 dados de embalagem, D3 templates, D4 frete, D5 PDF, D6 selos, D7 publicação, D8 validação externa). Só há rastro de D1 (comentário em `src/lib/kit-builder/types.ts:419`, 21/11) e de D7 (`src/lib/kit-builder/__tests__/status-classification.test.ts:4-8`, 21/11). `docs/decisoes/` não existe; `docs/pendencias/_p1-revalidado-2026-12-02.md:2356` sugere `docs/decisoes/KIT_MAKER_D1_D8.md`. Neste plano as pendentes viraram: D1/D2 → D02; D3 → D35; D4 → D34; D5/D6 → D68; D7 → D69; D8 → D01.
- **Escopo — fazer:**
  1. Criar `docs/decisoes/KIT_MAKER_D1_D8.md` com uma linha de tabela por decisão: pergunta, estado (decidida em <data> / pendente), resposta do dono quando houver, chave deste plano e etapas afetadas.
  2. Registrar D1 e D7 com a data de 21/11 e a fonte no código; as demais como pendentes, apontando a chave D_* correspondente.
  3. Ligar o documento em `docs/pendencias/_regras-de-negocio.md`.
  4. Atualizar o documento a cada resposta do dono, na mesma PR da etapa que a usa.
  5. Na seção 4 de docs/MOCKUP_DECISOES_2026-10-08.md, registrar as duas respostas do mockup quando vierem (D70).
- **Escopo — NÃO fazer:** Não escrever resposta que o dono não deu; não transformar recomendação em decisão.
- **Arquivos/objetos esperados:** `docs/decisoes/KIT_MAKER_D1_D8.md` ⚠ confirmar; `docs/pendencias/_regras-de-negocio.md`; `docs/plans/KIT_MAKER_PLANO_CORRECOES_50_ETAPAS_2026-09-27.md`; `docs/MOCKUP_DECISOES_2026-10-08.md`
- **Checklist de conclusão:**
  - [ ] `test -f docs/decisoes/KIT_MAKER_D1_D8.md` → existe.
  - [ ] `grep -c -E '^\| *D[1-8] ' docs/decisoes/KIT_MAKER_D1_D8.md` → 8.
  - [ ] `grep -c KIT_MAKER_D1_D8 docs/pendencias/_regras-de-negocio.md` → ≥ 1.
  - [ ] PR mergeada na main (só documentação; 'Gate Final - Deploy Ready' = pass).
  - [ ] Inventário atualizado: KIT-034, DOC-003, DOC-004 e DOC-005 → resolvido (E095) quando `grep -c -i pendente docs/decisoes/KIT_MAKER_D1_D8.md` → 0; DOC-002 → resolvido quando `rg -n 'Pendente — espera o dono' docs/MOCKUP_DECISOES_2026-10-08.md` → 0; até lá, parciais com a decisão correspondente aberta
- **Evidência a anexar:** Link do documento na main com as 8 linhas.
- **Rollback:** Reverter a PR de documentação.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E096 — Zerar as falhas do noturno que não são imagem: 2 testes de selo sem dado e 1 teste de bolinha de cor

- **Rastreio:** B-TST-05, B-TST-08, TST-022, CI-011; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 5 · depois de: E004 · paralelizável com: E093 a E095, E098 a E123
- **Objetivo de negócio:** O teste noturno para de ficar vermelho por ruído, e uma quebra real de catálogo, kit ou login volta a chamar atenção.
- **Tipo:** codigo-front · **Risco:** R1 · **Esforço:** P · **Aprovação humana:** não
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Anexo B l.267 e l.281; _p1-revalidado l.1241-1248. Run 51711735506 (25/12): shard 1 = 5 failed / 34 passed — 3 por imagem de referência ausente (E097) e 2 por '[E108] Nenhum produto Hot Item/Best-seller no dataset atual' (e2e/catalog/product-card-badges-visual.spec.ts:72 e :88, que procuram o selo em /produtos); job 'E2E Visual Focused · color-swatch' = 1 failed em e2e/catalog/color-swatch-selected-no-clip.spec.ts:43 (recebido 586,45 contra limite 585,25; tolerância de 1 px em :24). Shard 2 foi cancelado, então o estado de replenishment-grid hoje é ⚠ confirmar na execução.
- **Escopo — fazer:**
  1. Para os 2 testes de selo: primeiro medir se o catálogo de produção realmente não exibe nenhum selo Hot Item/Best-seller (se não exibe, registrar em "Achados fora de escopo"); depois tornar o teste independente do dado vivo, interceptando a resposta da listagem com um produto de fixture que tenha o selo.
  2. Para a bolinha de cor: medir no viewport mobile se a bolinha selecionada realmente vaza do grupo (defeito de layout) ou se é arredondamento; corrigir o layout se vazar — ajustar a tolerância só com a medição registrada.
  3. Rodar as 2 specs localmente no projeto chromium-authed quando houver credencial; sem credencial, validar pelo run da PR no e2e-critical-flows/nightly por dispatch.
  4. Mergear com CI verde.
- **Escopo — NÃO fazer:** Não trocar falha por `test.skip`. Não remover as specs da lista do noturno. Não tocar nightly-full.yml nesta etapa. Não semear dado em produção.
- **Arquivos/objetos esperados:** `e2e/catalog/product-card-badges-visual.spec.ts`; `e2e/catalog/color-swatch-selected-no-clip.spec.ts`; `e2e/routes/app/replenishment-grid-visual.spec.ts`
- **Checklist de conclusão:**
  - [ ] Reconfirmar: no run agendado mais recente de nightly-full.yml, `grep -c 'E108' <log do job Playwright E2E (1)>` → se 0 e o job color-swatch = success, fechar esta parte como 'resolvido por terceiros'.
  - [ ] `grep -n "E108" e2e/catalog/product-card-badges-visual.spec.ts` → os 2 testes de tooltip não dependem mais de produto vivo (fixture/rota interceptada presente no arquivo).
  - [ ] Medição do selo em produção registrada (existe / não existe selo em /produtos) e, se não existe, achado enviado ao grupo de catálogo/BI.
  - [ ] Medição da bolinha registrada (px medidos no viewport mobile) e a correção aplicada coerente com ela.
  - [ ] PR mergeada na main.
  - [ ] Deploy de produção confirmado (id/URL registrado).
  - [ ] Run agendado seguinte do nightly-full: nenhuma falha com '[E108]' e job 'E2E Visual Focused · color-swatch' = success (id registrado).
  - [ ] Resultado anotado no inventário: B-TST-05/B-TST-08/TST-022/CI-011 seguem abertos até E097 (imagens) fechar o vermelho do noturno.
  - [ ] Inventário atualizado: B-TST-05, B-TST-08, TST-022, CI-011 → parcial (E096); o fechamento depende de E097, E143, E166
- **Evidência a anexar:** Link da PR, id do run noturno seguinte e as duas medições.
- **Rollback:** Reverter o commit; as specs voltam ao comportamento de hoje.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E097 — Gravar as imagens de referência linux que faltam ao noturno e fechar 3 noites verdes

- **Rastreio:** B-TST-05, B-TST-08, B-X-27, TST-022; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 5 · depois de: E096 · paralelizável com: E093 a E095, E098 a E118, E120 a E123
- **Objetivo de negócio:** A única malha noturna de testes de tela fica verde de verdade e passa a servir de alarme.
- **Tipo:** codigo-front · **Risco:** R1 · **Esforço:** P · **Aprovação humana:** não
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Anexo B l.267 ('baseline ausente') e l.407 (B-X-27: o pré-requisito 'nightly verde' agora depende de consertar os testes). No HEAD não existem as pastas e2e/catalog/product-card-badges-visual.spec.ts-snapshots nem e2e/routes/app/replenishment-grid-visual.spec.ts-snapshots (`ls` → No such file). O log de 25/12 pede product-card-{mobile,tablet,desktop}-chromium-authed-linux.png. O caminho oficial de geração é o workflow update-snapshots.yml, hoje `disabled_manually`; o artefato `playwright-report-shard-1` do run 51711735506 (1,9 MB, não expirado) contém as capturas reais do runner.
- **Escopo — fazer:**
  1. Se o dono tiver religado update-snapshots.yml (D39, opção A): disparar com `spec` das 2 specs, `project=chromium-authed`, `mode=pr` e revisar a PR que o robô abre.
  2. Sem o workflow: baixar o artefato do relatório do noturno mais recente (depois de E096), extrair as capturas 'actual' de cada viewport, conferir visualmente cada uma (card inteiro, sem estado de carregamento) e commitar em `<spec>-snapshots/` com o nome exato pedido no log.
  3. Conferir se replenishment-grid-visual ainda pede imagem (shard 2) e repetir o procedimento para ela.
  4. Mergear e acompanhar 3 noites.
- **Escopo — NÃO fazer:** Não gerar imagem em macOS/Windows (o sufixo é `-linux`). Não commitar captura com esqueleto de carregamento. Não aumentar `maxDiffPixels` para passar. Não tocar o workflow nightly-full.yml.
- **Arquivos/objetos esperados:** `e2e/catalog/product-card-badges-visual.spec.ts`; `e2e/routes/app/replenishment-grid-visual.spec.ts`; `.github/workflows/update-snapshots.yml`; `e2e/catalog/product-card-badges-visual.spec.ts-snapshots/product-card-mobile-chromium-authed-linux.png` ⚠ confirmar; `e2e/catalog/product-card-badges-visual.spec.ts-snapshots/product-card-tablet-chromium-authed-linux.png` ⚠ confirmar; `e2e/catalog/product-card-badges-visual.spec.ts-snapshots/product-card-desktop-chromium-authed-linux.png` ⚠ confirmar
- **Checklist de conclusão:**
  - [ ] Reconfirmar no HEAD: `ls e2e/catalog/product-card-badges-visual.spec.ts-snapshots 2>/dev/null | wc -l` → se ≥ 3, fechar esta parte como 'resolvido por terceiros'.
  - [ ] `ls e2e/catalog/product-card-badges-visual.spec.ts-snapshots | grep -c 'chromium-authed-linux.png'` → 3.
  - [ ] `node scripts/check-workflow-contracts.mjs --gate` e o Gate 1.4 (visual baselines commitados) = success no head da PR.
  - [ ] PR mergeada na main.
  - [ ] Deploy de produção confirmado (id/URL registrado).
  - [ ] `gh api 'repos/adm01-debug/Promo_Gifts_V4/actions/workflows/nightly-full.yml/runs?event=schedule&per_page=3'` → 3 runs seguidos com `conclusion: success` (ids registrados).
  - [ ] Resultado anotado: B-TST-08 fecha a parte do noturno; a parte do e2e-stock segue em E143.
  - [ ] Inventário atualizado: B-TST-05 → resolvido (E097)
  - [ ] Inventário atualizado: B-X-27 → resolvido (E097)
  - [ ] Inventário atualizado: TST-022 → resolvido (E097) quanto ao noturno; a bateria completa segue em D39
- **Evidência a anexar:** Link da PR, as 3 imagens, ids dos 3 runs noturnos verdes.
- **Rollback:** Reverter o commit das imagens; o noturno volta a acusar imagem ausente.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E098 — Registrar o estado real da proteção da main (regras, aprovações, checks exigidos, duplicados)

- **Rastreio:** CI-003, CI-015, CI-007, AUT-016, AUT-046, AUT-062; origem 11/10: A08:CI-126, A09:PCB-008, A08:CI-030
- **Onda / ordem:** Onda 5 · depois de: E004 · paralelizável com: E093 a E097, E099 a E102, E104, E105, E107 a E122
- **Objetivo de negócio:** O dono decide sobre aprovação obrigatória e checks exigidos olhando o que está de fato configurado hoje, não o retrato de 02/12.
- **Tipo:** verificacao · **Risco:** R0 · **Esforço:** P · **Aprovação humana:** não
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Anexo A l.173-175, l.179 e l.185. Leitura de 25/12 pela API: ruleset 16764622 atualizado em 2026-12-16T11:06:29Z, `bypass_actors: []`, `current_user_can_bypass: never` (CI-001 fechado), `required_approving_review_count: 0`, `require_code_owner_review: true`, `strict_required_status_checks_policy: false`, único check exigido 'Gate Final - Deploy Ready'; ruleset 24121385 ainda `active`; proteção clássica não legível com este token (403). docs/agentes/ci-gates.md:14 afirma `strict=true` e .github/required-checks.json lista 3 checks.
- **Escopo — fazer:**
  1. Reler os dois rulesets e `rules/branches/main` pela API.
  2. Ler a proteção clássica com um token que tenha leitura de administração (ou registrar 'não verificável' se D27 não tiver sido atendida).
  3. Conferir nos 10 merges mais recentes se o check exigido estava verde antes do merge.
  4. Escrever a tabela 'configurado × documentado' e entregar ao dono junto das decisões D19 e D25.
- **Escopo — NÃO fazer:** Não alterar ruleset, proteção ou arquivo. Não propor mudança de visibilidade do repositório (decisão de outra etapa).
- **Arquivos/objetos esperados:** `.github/required-checks.json`; `docs/agentes/ci-gates.md`; `scripts/check-required-checks.mjs`
- **Checklist de conclusão:**
  - [ ] `gh api repos/adm01-debug/Promo_Gifts_V4/rulesets/16764622 --jq '{bypass_actors, updated_at}'` → saída registrada.
  - [ ] `gh api repos/adm01-debug/Promo_Gifts_V4/rules/branches/main --jq '[.[] | {type, ruleset_id}]'` → saída registrada (inclui ou não o 24121385).
  - [ ] `gh api repos/adm01-debug/Promo_Gifts_V4/branches/main/protection` → saída registrada, ou o código 403 com a nota 'não verificável sem token de administração'.
  - [ ] Para os 10 últimos merges: `conclusion` do check 'Gate Final - Deploy Ready' no head de cada PR registrado (esperado: 10× success).
  - [ ] Tabela configurado × documentado entregue (aprovações, bypass, strict, checks exigidos, duplicados).
  - [ ] Resultado registrado no plano + decisão de fluxo (seguir para E187 quando D19 e D25 forem respondidas / fechar CI-015 se os duplicados já tiverem sido apagados)
  - [ ] Inventário atualizado: CI-003, CI-015, CI-007, AUT-016, AUT-046, AUT-062 → parcial (E098); o fechamento depende de E111, E187
- **Evidência a anexar:** Saídas da API e a tabela.
- **Rollback:** Não se aplica (somente leitura).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E099 — Rodar a comparação automática da padronização de variantes e entregar o número ao dono

- **Rastreio:** CAT-005; origem 11/10: A02:FD-008, A06:DB-081
- **Onda / ordem:** Onda 5 · depois de: E002 · paralelizável com: E093 a E098, E100 a E116, E118 a E123
- **Objetivo de negócio:** O dono decide sobre unificar a padronização dos 4 fornecedores com o tamanho real do risco na mão.
- **Tipo:** verificacao · **Risco:** R0 · **Esforço:** P · **Aprovação humana:** não
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Anexo A l.165: decidir entre unificar ou remover as migrations 20260610120100 e 20260610120500, então fora do ledger. Em 25/12: as duas estão no ledger (aplicadas em 12/12, supabase/MIGRATIONS_SYNC_LOG.md:1615-1616), fn_parity_standardize_variant(p_limit) existe no retrato (STABLE, devolve raw_id, supplier, field, old_val, new_val) e fn_standardize_variant continua com um bloco por fornecedor. A alternativa 'remover as órfãs' não existe mais.
- **Escopo — fazer:**
  1. SQL: select supplier, field, count(*) from public.fn_parity_standardize_variant(500) group by 1, 2 order by 3 desc
  2. Repetir com 5000 se couber no tempo limite da sessão
  3. Montar o resumo para o dono: diferença zero = unificar é seguro; diferença > 0 = campos e fornecedores divergentes
- **Escopo — NÃO fazer:** Não alterar fn_standardize_variant nem supplier_field_mappings; não reaplicar migration.
- **Arquivos/objetos esperados:** `supabase/MIGRATIONS_SYNC_LOG.md`; banco: função fn_parity_standardize_variant, função fn_standardize_variant, public.supplier_products_raw (somente leitura)
- **Checklist de conclusão:**
  - [ ] Reconfirmação: select count(*) from supabase_migrations.schema_migrations where version in ('20260610120100', '20260610120500') → 2
  - [ ] Consulta de paridade executada e saída (fornecedor, campo, quantidade) registrada
  - [ ] Resultado registrado no plano + decisão de fluxo: levar D53 ao dono com o número medido; se ele optar por manter → Inventário atualizado: CAT-005 → fechado por decisão (E099)
- **Evidência a anexar:** Saída da consulta de paridade com data/hora.
- **Rollback:** Não se aplica (somente leitura).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E100 — Concluir a PR que põe os testes de acesso do Kit Maker (e as outras suítes SQL) para rodar no portão de CI

- **Rastreio:** BD-074, B-BD-05; origem 11/10: A04:KMX-009
- **Onda / ordem:** Onda 5 · depois de: E004 · paralelizável com: E093 a E099, E101, E102, E104, E107 a E118, E121 a E123
- **Objetivo de negócio:** Uma mudança que quebre o isolamento entre vendedores no Kit Maker passa a ser barrada antes de chegar à produção.
- **Tipo:** ci-workflow · **Risco:** R3 · **Esforço:** P · **Aprovação humana:** sim
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Anexo A l.140 (BD-074): a suíte tests/sql/custom-kits-rls passa 79/79, mas `npm run test:custom-kits-rls:postgres` (package.json:101) não é chamado por nenhum workflow; anexo B, 'Teste de RLS e concorrência do Kit Maker não roda em nenhum pipeline' (B-BD-05). Em 25/12: `rg custom-kits-rls .github/workflows` → 0 ocorrências. A PR #5528 (aberta, toca .github/) liga 10 suítes SQL, inclusive esta, ao Gate 2.5 — a etapa é conferir e concluir essa PR com o autor/dono, não escrever outra. **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5528 (já resolve o item: liga 10 suítes SQL ao Gate 2.5 — concluir com o autor/dono).
- **Escopo — fazer:**
  1. Ler a PR #5528 e conferir que a suíte custom-kits-rls roda em Postgres descartável no job proposto e que o job falha quando um teste falha.
  2. Rebasear/atualizar a PR com o autor se estiver atrás da main; conferir CI verde.
  3. Deixar a PR aberta para aprovação do dono (governança: .github/).
  4. Depois do merge, conferir a primeira execução na main.
- **Escopo — NÃO fazer:** Não abrir outra PR para o mesmo fim; não apontar a suíte para o banco de produção; não marcar o job como opcional (continue-on-error).
- **Arquivos/objetos esperados:** `tests/sql/custom-kits-rls/run-tests.py`; `package.json`; `.github/workflows/deploy-gates.yml`; banco: public.custom_kits (em Postgres descartável)
- **Checklist de conclusão:**
  - [ ] Reconfirmar a evidência: `rg -n 'custom-kits-rls' .github/workflows/` → 0 ocorrências na main (se > 0: fechar como 'resolvido por terceiros' com o commit)
  - [ ] Na branch da PR #5528: `rg -n 'custom-kits-rls' .github/workflows/` → ≥ 1 ocorrência e `rg -n 'continue-on-error' <job da suíte>` → 0
  - [ ] Run de CI da PR com o job das suítes SQL concluído em success (id registrado)
  - [ ] Aprovação humana registrada (quem/quando)
  - [ ] PR mergeada na main
  - [ ] Deploy de produção confirmado (id/URL registrado): primeira run do workflow na main com o job das suítes SQL em success
  - [ ] Comportamento observado: log do job mostra a suíte custom-kits-rls com 0 falhas (79 verificações em 24/12)
  - [ ] Inventário atualizado: BD-074 → resolvido (E100); B-BD-05 → resolvido (E100)
- **Evidência a anexar:** Link da PR #5528 mergeada e id da run na main.
- **Rollback:** Reverter o commit do workflow (PR de revert, também com aprovação do dono).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E101 — Fazer a esteira de migration conferir o certificado do banco (verify-full com CA)

- **Rastreio:** BD-072; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 5 · depois de: E016 · paralelizável com: E093 a E100, E102 a E116, E118, E120 a E123
- **Objetivo de negócio:** A esteira que altera o banco de produção passa a recusar conexão com servidor que não seja o do Supabase.
- **Tipo:** ci-workflow · **Risco:** R3 · **Esforço:** P · **Aprovação humana:** sim
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Anexo A l.139 (BD-072): 'faltam verify-full com CA e ledger no mesmo psql -1'. O ledger na mesma transação já foi feito (db-apply-migration.yml:281-289, commit b9d3b7ca, #4658). Em 25/12 o workflow segue com `PGSSLMODE: require` nas linhas 183 e 226, sem certificado raiz. ⚠ confirmar na execução qual CA o endpoint usado (pooler) apresenta.
- **Escopo — fazer:**
  1. Obter o certificado raiz publicado pelo Supabase para o projeto (é público) e versioná-lo no repositório.
  2. No workflow, trocar PGSSLMODE para verify-full e apontar PGSSLROOTCERT para o arquivo.
  3. Conferir que o host usado nos segredos bate com o nome do certificado (verify-full valida o nome).
  4. Abrir a PR e deixá-la para o dono; depois do merge, validar com uma execução real de leitura (preflight) antes da próxima aplicação.
- **Escopo — NÃO fazer:** Não mexer nos outros workflows que usam `PGSSLMODE: require` (registrar quantos são); não alterar segredos; não mudar o restante do fluxo de aplicação.
- **Arquivos/objetos esperados:** `.github/workflows/db-apply-migration.yml`; `supabase/certs/<ca>.crt` ⚠ confirmar
- **Checklist de conclusão:**
  - [ ] Reconfirmar a evidência: `rg -n 'PGSSLMODE: require' .github/workflows/db-apply-migration.yml` → 2 ocorrências (se 0: fechar como 'resolvido por terceiros')
  - [ ] Na branch da PR: `rg -n 'PGSSLMODE: require' .github/workflows/db-apply-migration.yml` → 0 e `rg -n 'verify-full|PGSSLROOTCERT' .github/workflows/db-apply-migration.yml` → ≥ 2
  - [ ] Aprovação humana registrada (quem/quando)
  - [ ] PR mergeada na main
  - [ ] Deploy de produção confirmado (id/URL registrado): run do db-apply-migration.yml após o merge com o passo de preflight em success
  - [ ] Comportamento observado: log da run mostra conexão com sslmode verify-full e nenhuma falha de certificado
  - [ ] Contagem dos demais workflows com `PGSSLMODE: require` registrada no plano
  - [ ] Inventário atualizado: BD-072 → resolvido (E101)
- **Evidência a anexar:** Link da PR e id da run.
- **Rollback:** PR de revert do workflow (com aprovação do dono); a esteira volta a `require`.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E102 — Levar os testes de aprovação de desconto para o workflow de orçamentos que roda e aposentar o workflow desligado

- **Rastreio:** ORC-040; origem 11/10: A08:CI-051
- **Onda / ordem:** Onda 5 · depois de: E022 · paralelizável com: E093 a E101, E103 a E118, E120 a E123
- **Objetivo de negócio:** A fila de aprovação de desconto volta a ser testada de ponta a ponta — hoje nenhum workflow ativo roda esses testes.
- **Tipo:** ci-workflow · **Risco:** R3 · **Esforço:** M · **Aprovação humana:** sim
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** ORC-040 (anexo A: parcial/codigo). Em 25/12, pela API do GitHub: e2e-discount-approval.yml está disabled_manually desde 2026-11-14 (o cabeçalho do arquivo explica que os PRs apontavam o E2E para o banco de produção); e2e-quotes.yml está ativo e a matriz dele (bloco matrix_plan, l.59-162) não tem nenhuma linha com os specs 04c; existem 20 arquivos e2e/flows/04c*.spec.ts. Esses testes escrevem pedidos de aprovação de desconto (tabela com 0 linhas hoje): no modo 'live' gravam em produção, e o e2e-quotes.yml já tem limpeza antes/depois para esse modo. ⚠ confirmar na execução se os 04c rodam no modo mock de PR.
- **Escopo — fazer:**
  1. Acrescentar na matriz de .github/workflows/e2e-quotes.yml uma linha 'discount-approval' com spec 'e2e/flows/04c*.spec.ts', no padrão das linhas vizinhas (l.80-146).
  2. Conferir que a linha nova respeita a regra do workflow (PR = mock; 'live' só na main/agenda) e que o passo 'Rejeitar suíte vazia' cobre a suíte nova.
  3. Na mesma PR, remover .github/workflows/e2e-discount-approval.yml e atualizar as referências (`rg -n "e2e-discount-approval" .github docs scripts`).
  4. Deixar a PR aberta para o dono (governança: .github/**).
- **Escopo — NÃO fazer:** Não reativar o workflow antigo; não rodar os 04c contra produção em PR; não alterar os specs nem os helpers de E2E.
- **Arquivos/objetos esperados:** `.github/workflows/e2e-quotes.yml`; `.github/workflows/e2e-discount-approval.yml`
- **Checklist de conclusão:**
  - [ ] `rg -n "04c" .github/workflows/e2e-quotes.yml` → 1 ou mais ocorrências dentro da matriz
  - [ ] `test -f .github/workflows/e2e-discount-approval.yml` → falha (arquivo removido)
  - [ ] `rg -n "e2e-discount-approval" .github docs scripts` → 0 referências a arquivo inexistente
  - [ ] Run de e2e-quotes.yml na PR com o job 'E2E · discount-approval' concluído e não vazio (id do run registrado)
  - [ ] Aprovação humana registrada (quem/quando)
  - [ ] PR mergeada na main
  - [ ] Run de e2e-quotes.yml na main depois do merge com o job 'discount-approval' verde (id do run registrado)
  - [ ] Inventário atualizado: ORC-040 → resolvido (E102)
- **Evidência a anexar:** Link da PR; ids dos dois runs.
- **Rollback:** Reverter a PR (o workflow antigo volta ao repositório e continua desligado no GitHub).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E103 — Fazer o portão de segredos olhar todos os commits da PR, não só a árvore final

- **Rastreio:** CI-006; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 5 · depois de: E020, E021 · paralelizável com: E093 a E097, E099, E101, E102, E106 a E118, E121 a E123
- **Objetivo de negócio:** Chave colocada e removida dentro da mesma PR deixa de entrar no histórico público sem alerta.
- **Tipo:** ci-workflow · **Risco:** R3 · **Esforço:** P · **Aprovação humana:** sim
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Anexo A l.184 (CI-006; evidência omitida no anexo — a correção proposta é pública em _p1-revalidado-2026-12-02.md:1976-1983). Confirmado no HEAD: a correção proposta não foi aplicada (`grep -c log-opts .github/workflows/deploy-gates.yml` → 0) e nenhuma PR aberta trata do assunto. O job é `secret-scan` (deploy-gates.yml:978), cujo `name:` é check listado em .github/required-checks.json. **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5528 (altera .github/workflows/deploy-gates.yml (Gate 2.5)); #5591 (altera deploy-gates.yml (concurrency por job)); #5667 (altera deploy-gates.yml (concurrency do Gate 3)); #5775 (altera deploy-gates.yml (novo Gate 2.8)); #5777 (altera deploy-gates.yml (lighthouse em PR docs-only)); #5793 (altera deploy-gates.yml (11 steps novos no Gate 1)).
- **Escopo — fazer:**
  1. Esperar a fila de PRs do deploy-gates.yml (E020 e E021 mergeadas ou fechadas; conferir #5591, #5775, #5777 e #5793).
  2. Acrescentar ao job secret-scan um passo bloqueante, só em `pull_request`, que varre o intervalo de commits da PR conforme a correção proposta no documento citado; manter a varredura da árvore para push.
  3. Rodar o passo novo na própria PR e tratar cada achado antigo por fingerprint (nunca por pasta).
  4. PR fica aberta para o dono (regra 7).
- **Escopo — NÃO fazer:** Não mudar o `name:` do job (é check listado em .github/required-checks.json). Não acrescentar pasta à allowlist. Não varrer o histórico inteiro neste job (isso é do gitleaks-history-audit.yml).
- **Arquivos/objetos esperados:** `.github/workflows/deploy-gates.yml`; `.gitleaks.toml`; `.github/required-checks.json`
- **Checklist de conclusão:**
  - [ ] Reconfirmar no HEAD: `grep -c 'log-opts' .github/workflows/deploy-gates.yml` → se ≥ 1, fechar como 'resolvido por terceiros'.
  - [ ] `npx --yes actionlint .github/workflows/deploy-gates.yml` → exit 0.
  - [ ] `grep -n 'name: Gate E23 - Secret Scan (gitleaks)' .github/workflows/deploy-gates.yml` → 1 ocorrência (nome preservado).
  - [ ] No run da própria PR: job 'Gate E23 - Secret Scan (gitleaks)' = success com o passo novo executado (id registrado).
  - [ ] Prova negativa registrada: em branch descartável, commit com um segredo de teste seguido de commit que o remove → o passo novo falha (id do run; branch apagada depois).
  - [ ] Aprovação humana registrada (quem/quando).
  - [ ] PR mergeada na main.
  - [ ] Deploy de produção confirmado ou registrado como ignorado pelo porteiro (id do deployment).
  - [ ] Primeira PR aberta depois do merge: o passo novo aparece executado no job secret-scan (id registrado).
  - [ ] Inventário atualizado: CI-006 → resolvido (E103)
- **Evidência a anexar:** Link da PR, ids dos runs (positivo e negativo), saída do actionlint.
- **Rollback:** Reverter o commit: o job volta a varrer só a árvore.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E104 — Tirar docs/, tests/ e e2e/ da lista de pastas que o detector de segredos ignora

- **Rastreio:** CI-010; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 5 · depois de: E004 · paralelizável com: E093 a E102, E105 a E123
- **Objetivo de negócio:** As pastas onde credencial de verdade costuma entrar por engano voltam a ser vigiadas pelo único portão de segredo que barra o merge.
- **Tipo:** ci-workflow · **Risco:** R3 · **Esforço:** M · **Aprovação humana:** sim
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Anexo A l.177 (CI-010; evidência omitida no anexo — a correção proposta é pública em _p1-revalidado-2026-12-02.md:2048-2055: trocar regras de pasta por fingerprints). Confirmado no HEAD: as três pastas do título seguem na lista de isenção e a #5641 (22/12) acrescentou mais uma pasta. Existe teste de contrato do arquivo em tests/security/gitleaks-config.contract.test.ts.
- **Escopo — fazer:**
  1. Rodar o gitleaks localmente com as três regras de pasta removidas e listar os achados.
  2. Classificar cada achado: falso positivo → fingerprint individual com comentário; credencial real → parar e avisar o dono (entra em D05), sem commitar o valor em lugar nenhum.
  3. Atualizar o teste de contrato do arquivo, se ele fixar a lista.
  4. Abrir a PR e deixá-la aberta para o dono (.gitleaks.toml é governança).
- **Escopo — NÃO fazer:** Não remover as isenções de fixtures específicas que têm justificativa escrita. Não colar valor de achado em PR, issue ou log. Não tocar em `audit/`, `analise-*` ou `dist/` nesta etapa (o item cita docs/tests/e2e).
- **Arquivos/objetos esperados:** `.gitleaks.toml`; `tests/security/gitleaks-config.contract.test.ts`
- **Checklist de conclusão:**
  - [ ] Reconfirmar no HEAD: `grep -nE "'''(docs|tests|e2e)/\.\*'''" .gitleaks.toml` → se 0 linhas, fechar como 'resolvido por terceiros'.
  - [ ] `grep -cE "'''(docs|tests|e2e)/\.\*'''" .gitleaks.toml` → 0 no head da PR.
  - [ ] `gitleaks detect --source . --config .gitleaks.toml --no-git --exit-code 1` → exit 0 no head da PR.
  - [ ] `npx vitest run tests/security/gitleaks-config.contract.test.ts` → 0 failed.
  - [ ] Contagem de achados tratados registrada na PR (N fingerprints, 0 valores expostos); se houve credencial real, aviso ao dono registrado com data.
  - [ ] Aprovação humana registrada (quem/quando).
  - [ ] PR mergeada na main.
  - [ ] Deploy de produção confirmado ou registrado como ignorado pelo porteiro (id do deployment).
  - [ ] Run push-main do Deploy Gates após o merge: 'Gate E23 - Secret Scan (gitleaks)' = success.
  - [ ] Inventário atualizado: CI-010 → resolvido (E104)
- **Evidência a anexar:** Link da PR, saída do gitleaks (sem valores), id do run push-main.
- **Rollback:** Reverter o commit do .gitleaks.toml.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E105 — Ligar a bateria SQL da revista ao Gate 2.5

- **Rastreio:** B-TST-04, TST-020; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 5 · depois de: E020 · paralelizável com: E093 a E099, E101, E102, E104, E107 a E118, E121 a E123
- **Objetivo de negócio:** A prova de integridade da revista (publicar, repetir operação, duas pessoas ao mesmo tempo) passa a rodar de fato, como a revalidação de 02/12 afirmava.
- **Tipo:** ci-workflow · **Risco:** R3 · **Esforço:** P · **Aprovação humana:** sim
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Anexo B l.263-266 (B-TST-04): a revalidação de 02/12 deu #20/#32 como resolvidos citando uma bateria que só é chamada por magazine-unit-tests.yml:140, `disabled_manually` (confirmado na API em 25/12). A bateria é scripts/test-magazine-hardening-v2.sh (`npm run test:magazine:sql`), que sobe um postgres:17.6 descartável — mesma classe das suítes do Gate 2.5. A PR #5528 não a inclui. **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5528 (altera .github/workflows/deploy-gates.yml (Gate 2.5)); #5591 (altera deploy-gates.yml (concurrency por job)); #5667 (altera deploy-gates.yml (concurrency do Gate 3)); #5775 (altera deploy-gates.yml (novo Gate 2.8)); #5777 (altera deploy-gates.yml (lighthouse em PR docs-only)); #5793 (altera deploy-gates.yml (11 steps novos no Gate 1)).
- **Escopo — fazer:**
  1. Depois da #5528 (E020), acrescentar ao job database-integrity um passo `npm run test:magazine:sql`.
  2. Rodar na própria PR e conferir a duração total do job contra `timeout-minutes: 10` (deploy-gates.yml:577).
  3. Corrigir em docs/pendencias a frase que dá a bateria como executada só depois do primeiro run verde.
  4. PR fica aberta para o dono.
- **Escopo — NÃO fazer:** Não religar magazine-unit-tests.yml (workflow abandonado em 14/11). Não reescrever o script. Não incluir os testes vitest da revista.
- **Arquivos/objetos esperados:** `.github/workflows/deploy-gates.yml`; `scripts/test-magazine-hardening-v2.sh`; `package.json`; `.github/workflows/magazine-unit-tests.yml`; banco: RPCs de revista exercitadas em banco descartável
- **Checklist de conclusão:**
  - [ ] Reconfirmar no HEAD: `grep -c 'test:magazine:sql' .github/workflows/deploy-gates.yml` → se ≥ 1, fechar como 'resolvido por terceiros'.
  - [ ] `npx --yes actionlint .github/workflows/deploy-gates.yml` → exit 0.
  - [ ] No run da PR: passo da bateria da revista = success dentro do job 'Gate 2.5 - PostgreSQL Transactional Integrity' e duração do job < 10 min (id registrado).
  - [ ] Aprovação humana registrada (quem/quando).
  - [ ] PR mergeada na main.
  - [ ] Deploy de produção confirmado ou registrado como ignorado pelo porteiro (id do deployment).
  - [ ] Run push-main do Deploy Gates após o merge: passo da bateria da revista = success.
  - [ ] Inventário atualizado: B-TST-04 → resolvido (E105)
  - [ ] Inventário atualizado: TST-020 → resolvido (E105)
- **Evidência a anexar:** Link da PR e ids dos jobs (PR e push-main).
- **Rollback:** Reverter o commit: o Gate 2.5 deixa de rodar a bateria.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E106 — Rodar a suíte inteira de testes toda noite, com recibo, no workflow noturno

- **Rastreio:** TST-030, CI-008; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 5 · depois de: E004 · paralelizável com: E093 a E097, E099, E101 a E104, E108 a E118, E120 a E122
- **Objetivo de negócio:** Os ~2.100 arquivos de teste que hoje ninguém executa passam a rodar todo dia; uma quebra aparece em 24 horas em vez de nunca.
- **Tipo:** ci-workflow · **Risco:** R3 · **Esforço:** M · **Aprovação humana:** sim
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Anexo A l.443 (TST-030): suíte verde em worktree (PR #5277: 2121 arquivos / 36.417 testes, 725 s com 6 workers) e falta travar. Confirmado em 25/12: ci.yml `disabled_manually`; Gate 2 roda a lista fixa (deploy-gates.yml:564, 69 arquivos); nightly-full.yml:72 roda só o recorte de cobertura, num job com `timeout-minutes: 30` (:29). Anexo A l.186 (CI-008): o mesmo arquivo repete setup-node em :43, :115, :230, :278 e cache em :50, :122, :133, :236 em vez de ./.github/actions/setup-node-ci. Esta etapa executa o caminho (B) de D54, que é também o `se_sem_resposta` — por isso não fica bloqueada pela decisão. Nenhuma PR aberta toca nightly-full.yml. **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5775 (reconecta 3 suítes ao Gate 2.8 — complementar, não substitui o noturno completo); #5724 (reorganiza ci.yml (workflow desligado) e p0-suites.yml). Estado conferido em 25/12: #5277 mergeada.
- **Escopo — fazer:**
  1. Medir em branch o tempo de `TZ=America/Sao_Paulo npx vitest run` num runner ubuntu-24.04 (dispatch do nightly na branch).
  2. Acrescentar ao nightly-full.yml um job próprio 'Nightly — suíte completa (vitest)' com `timeout-minutes` ≤ 60 (classe Full job), que grava no resumo do job a linha final de contagem e falha com qualquer teste vermelho.
  3. No mesmo arquivo, trocar os 4 pares setup-node + cache pela action composta.
  4. Corrigir ou pôr em quarentena nomeada (com issue) o que estiver vermelho no runner e não estava no worktree.
  5. PR fica aberta para o dono.
- **Escopo — NÃO fazer:** Não mexer no Gate 2 nem apagar `test:ci-core` (é a opção A da decisão). Não religar ci.yml. Não usar `continue-on-error` no job novo. Não mudar o cron (02:43).
- **Arquivos/objetos esperados:** `.github/workflows/nightly-full.yml`; `.github/actions/setup-node-ci/action.yml`; `package.json`; `docs/agentes/ci-gates.md`
- **Checklist de conclusão:**
  - [ ] Reconfirmar no HEAD: `grep -nE 'vitest run *$|npm (run )?test *$' .github/workflows/nightly-full.yml` → se já houver passo da suíte completa, fechar TST-030 como 'resolvido por terceiros'.
  - [ ] `grep -c 'setup-node-ci' .github/workflows/nightly-full.yml` → ≥ 4 e `grep -c 'actions/setup-node@' .github/workflows/nightly-full.yml` → 0.
  - [ ] `npx --yes actionlint .github/workflows/nightly-full.yml` → exit 0 e `node scripts/check-workflow-contracts.mjs --gate` → exit 0.
  - [ ] Run por dispatch na branch: job da suíte completa = success, com a linha 'Test Files … passed' no resumo e duração registrada (< 60 min).
  - [ ] Aprovação humana registrada (quem/quando).
  - [ ] PR mergeada na main.
  - [ ] Deploy de produção confirmado ou registrado como ignorado pelo porteiro (id do deployment).
  - [ ] Primeiro run agendado depois do merge: job da suíte completa = success (id e contagem de testes registrados no plano como recibo).
  - [ ] Inventário atualizado: TST-030 → resolvido (E106)
  - [ ] Inventário atualizado: CI-008 → resolvido (E106)
- **Evidência a anexar:** Link da PR, id do run agendado, linha de contagem da suíte.
- **Rollback:** Reverter o commit: o noturno volta ao recorte de cobertura.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E107 — Ler no primeiro noturno completo o resultado dos testes de autorização de edge e de RLS e decidir o destino

- **Rastreio:** TST-029; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 5 · depois de: E106 · paralelizável com: E093 a E105, E108 a E118, E120 a E123
- **Objetivo de negócio:** Sai do 'não dá para saber' se as falhas de segurança/autorização apontadas em junho continuam vermelhas.
- **Tipo:** verificacao · **Risco:** R0 · **Esforço:** P · **Aprovação humana:** não
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Anexo A l.441 (TST-029, não verificável; evidência omitida). O catálogo (testes-qa-e2e.md:50) pede 'rodar a suíte ou ler o último run concluído'. tests/security/edge-authz-bypass.test.ts e tests/security/rls-validation.test.ts existem no HEAD e não estão em `test:ci-core`; passam a ser executados pelo job de E106.
- **Escopo — fazer:**
  1. No primeiro run agendado do noturno completo, localizar no log os dois arquivos e anotar passed/failed/skipped de cada um.
  2. Se algum teste estiver skipped por falta de variável de ambiente, registrar qual variável (sem valor).
  3. Registrar o resultado e decidir: tudo verde → fechar; vermelho ou pulado → pedir o anexo privado e abrir a correção.
- **Escopo — NÃO fazer:** Não alterar os testes. Não descrever em documento público como uma falha de autorização seria explorada.
- **Arquivos/objetos esperados:** `tests/security/edge-authz-bypass.test.ts`; `tests/security/rls-validation.test.ts`; `.github/workflows/nightly-full.yml`
- **Checklist de conclusão:**
  - [ ] Id do run agendado do nightly-full usado na leitura registrado.
  - [ ] Contagem `passed/failed/skipped` de tests/security/edge-authz-bypass.test.ts registrada a partir do log.
  - [ ] Contagem `passed/failed/skipped` de tests/security/rls-validation.test.ts registrada a partir do log.
  - [ ] Se failed > 0 ou skipped > 0: pedido do anexo privado registrado (E003) e etapa de correção aberta com `bloqueada_por_anexo_privado: true`.
  - [ ] Resultado registrado no plano + decisão de fluxo (seguir para correção com E003 / fechar item)
  - [ ] Inventário atualizado: TST-029 → resolvido (E107) se as duas contagens tiverem failed = 0 e skipped = 0
- **Evidência a anexar:** Id do run e as duas contagens.
- **Rollback:** Não se aplica (somente leitura).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E108 — Gravar a série do monitor de disponibilidade, incluindo /api/ready

- **Rastreio:** INF-013; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 5 · depois de: E004 · paralelizável com: E093 a E107, E109 a E118, E120 a E123
- **Objetivo de negócio:** Passa a existir histórico de disponibilidade e de latência do login e da API para provar ou descartar instabilidade, em vez de discutir de memória.
- **Tipo:** ci-workflow · **Risco:** R3 · **Esforço:** P · **Aprovação humana:** sim
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Anexo A l.260: não existe série histórica de /api/ready. No HEAD, scripts/uptime-probe.sh:42-52 sonda site, health-check, check-login e auth-health e só escreve em GITHUB_OUTPUT; uptime-monitor.yml (agendado a cada 30 min) abre/fecha issue e não guarda resultado. api/ready.ts devolve os checks de auth e postgrest (l.110-147). As quedas de 17, 22 e 24–25/12 só puderam ser reconstruídas pelo histórico de runs.
- **Escopo — fazer:**
  1. Reconfirmar que o probe não sonda /api/ready nem persiste resultado.
  2. Acrescentar o probe de https://www.promogifts.com.br/api/ready (status e latência de auth e postgrest, sem corpo sensível).
  3. Gravar cada execução como linha (horário, probe, HTTP, latência) em artifact com retenção declarada, sem chave nem cabeçalho.
  4. Abrir PR e deixá-la para o dono (governança: .github/**).
- **Escopo — NÃO fazer:** Não criar tabela nem migration para a série (artifact basta para o que o item pede). Não mudar a frequência do monitor. Não mexer na lógica de abrir/fechar issue.
- **Arquivos/objetos esperados:** `.github/workflows/uptime-monitor.yml`; `scripts/uptime-probe.sh`; `api/ready.ts`
- **Checklist de conclusão:**
  - [ ] Reconfirmar: grep -n 'api/ready' scripts/uptime-probe.sh .github/workflows/uptime-monitor.yml → 0 ocorrências (se já houver, fechar como 'resolvido por terceiros')
  - [ ] npx --yes actionlint .github/workflows/uptime-monitor.yml → 0 erros; bash -n scripts/uptime-probe.sh → exit 0
  - [ ] Aprovação humana registrada (quem/quando) na PR
  - [ ] PR mergeada na main
  - [ ] Deploy de produção confirmado (id/URL registrado) do commit do merge
  - [ ] Dois runs agendados seguidos de uptime-monitor.yml com artifact contendo uma linha por probe, incluindo 'ready' com HTTP e latência
  - [ ] Inventário atualizado: INF-013 → resolvido (E108)
- **Evidência a anexar:** Link da PR, ids dos dois runs e conteúdo do artifact (sem segredo).
- **Rollback:** git revert do squash; o monitor volta a só abrir/fechar issue.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E109 — Criar o caminho oficial de rollback de edge function (publicar uma versão anterior pelo workflow)

- **Rastreio:** EDG-008; origem 11/10: A08:CI-047, A09:PC-019
- **Onda / ordem:** Onda 5 · depois de: E014 · paralelizável com: E093 a E108, E110 a E118, E120 a E123
- **Objetivo de negócio:** Se uma publicação de edge quebrar orçamento, checkout ou CRM, dá para voltar à versão anterior em minutos, com recibo.
- **Tipo:** ci-workflow · **Risco:** R3 · **Esforço:** P · **Aprovação humana:** sim
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Anexo A l.233 (confirmado em 13/12): nenhum workflow de rollback. No HEAD de 25/12: ls .github/workflows | grep -i rollback = vazio; deploy-edge-functions.yml só tem os inputs function_name, functions_json e dry_run (l.11-41) e fixa ref: ${{ github.sha }} nos três checkouts (l.74, l.230, l.329). Correção proposta na revalidação pública (_p1-revalidado-2026-12-02.md:1601-1608): input de ref (SHA ou tag) + script que recebe nome e SHA. **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5607 (mesmo arquivo (deploy-edge-functions.yml); toca o bloco de concorrência).
- **Escopo — fazer:**
  1. Reconfirmar no HEAD que não há input de ref nem workflow de rollback.
  2. Acrescentar ao workflow_dispatch de deploy-edge-functions.yml o input opcional 'ref' (SHA de 40 caracteres ou tag) e usá-lo nos três checkouts; vazio mantém github.sha.
  3. Fazer o recibo (job ledger) gravar o SHA realmente publicado e o método 'rollback'.
  4. Abrir PR e deixá-la para o dono (governança: .github/**).
  5. Depois do merge: provar com dry_run=true e ref de um commit anterior que o workflow lista as funções daquele ref.
- **Escopo — NÃO fazer:** Não editar por cima da PR #5607 (mesmo arquivo): esperar a decisão dela ou combinar ordem. Não tirar o environment production. Não publicar versão anterior em produção só para testar (o teste é dry_run).
- **Arquivos/objetos esperados:** `.github/workflows/deploy-edge-functions.yml`; `scripts/append-edge-deploy-receipt.mjs`; `docs/DEPLOYMENT.md`
- **Checklist de conclusão:**
  - [ ] Reconfirmar: grep -n 'ref:' .github/workflows/deploy-edge-functions.yml → 3 linhas com ${{ github.sha }} e nenhum 'inputs.ref' (se já existir, fechar como 'resolvido por terceiros')
  - [ ] npx --yes actionlint .github/workflows/deploy-edge-functions.yml → 0 erros e node scripts/check-workflow-contracts.mjs --gate → exit 0
  - [ ] Aprovação humana registrada (quem/quando) na PR
  - [ ] PR mergeada na main
  - [ ] Deploy de produção confirmado (id/URL registrado) do commit do merge
  - [ ] Run de deploy-edge-functions.yml com dry_run=true e ref=<SHA anterior> = success, com o resumo listando as funções daquele ref (id registrado)
  - [ ] Inventário atualizado: EDG-008 → resolvido (E109)
- **Evidência a anexar:** Link da PR e id do run de dry_run com ref.
- **Rollback:** git revert do squash; o workflow volta a publicar só o SHA do dispatch.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E110 — Gerar o relatório, objeto a objeto, do que existe no banco sem migration e do que as migrations dizem e o banco não tem

- **Rastreio:** BD-025, BD-028; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 5 · depois de: E084 · paralelizável com: E093 a E109, E111 a E122
- **Objetivo de negócio:** Fica conhecido o tamanho real da diferença entre o banco e o repositório — base para um dia recriar o banco a partir do código.
- **Tipo:** verificacao · **Risco:** R0 · **Esforço:** G · **Aprovação humana:** não
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Anexo A l.105 (BD-025): 'Não existe relatório objeto a objeto do que foi mudado no banco fora de migration'; l.108 (BD-028) depende dele. Em 25/12: 'E031' só aparece em planos e na própria auditoria; docs/ci/DDL_OUT_OF_BAND_REPORT.md diz 'Nenhuma divergência detectada'; o drift-check diário está verde desde 16/12 (baseline rotacionado) — ele compara com um dump do próprio banco, não com as migrations. A PR #5593 (rascunho) traz um ensaio de replay e relata centenas de pontos de quebra na cadeia. banco-migrations.md: supabase/migrations não reconstrói o banco do zero. **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5593 (rascunho do ensaio de replay — usar, não duplicar); #5802 (muda 45 migrations antigas; altera o resultado do replay).
- **Escopo — fazer:**
  1. Usar o ensaio de replay da PR #5593 (ou o mesmo método, sem mergear) para montar o banco só a partir das migrations num Postgres descartável.
  2. Comparar com o catálogo de produção e classificar cada objeto nas três classes do plano original (linha BD-025 do catálogo: relatório a/b/c).
  3. Contar por classe e por tipo de objeto e registrar a lista da classe (a) — objetos de produção sem migration.
  4. Decidir o fluxo de BD-028 com o número: migrations espelho só para a classe (a), em etapas novas.
- **Escopo — NÃO fazer:** Não criar migration espelho nesta etapa; não rodar nada contra produção além de SELECT; não copiar o baseline para supabase/migrations.
- **Arquivos/objetos esperados:** `docs/ci/DDL_OUT_OF_BAND_REPORT.md`; `scripts/drift-baseline.mjs`; `scripts/check-ddl-out-of-band.mjs`; `supabase/baseline/` ⚠ confirmar; banco: pg_catalog de produção (somente leitura), Postgres descartável
- **Checklist de conclusão:**
  - [ ] Reconfirmar a evidência: `rg -l 'E031' docs/ supabase/ scripts/` → nenhum arquivo de relatório de drift a/b/c (se existir: fechar BD-025 como 'resolvido por terceiros')
  - [ ] Relatório com 1 linha por objeto divergente e exatamente uma classe (a/b/c) → 0 linhas sem classe
  - [ ] Contagem por classe e por tipo de objeto registrada no plano
  - [ ] Lista da classe (a) anexada (pode ser vazia)
  - [ ] Resultado registrado no plano + decisão de fluxo (classe (a) > 0 → abrir etapas de migrations espelho para BD-028, fora desta cota / classe (a) = 0 → fechar BD-028)
  - [ ] Inventário atualizado: BD-025 → resolvido (E110)
- **Evidência a anexar:** Relatório anexado ao plano e contagens.
- **Rollback:** Não se aplica (somente leitura).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E111 — Levantar o que quebra se o repositório virar privado e registrar a decisão do dono

- **Rastreio:** AUT-008, AUT-016, AUT-017; origem 11/10: A08:CI-061, A11:AQ-012
- **Onda / ordem:** Onda 5 · depois de: E004 · paralelizável com: E093 a E110, E112 a E123
- **Objetivo de negócio:** A troca pode ser feita num dia marcado, sem parar o site nem os avisos.
- **Tipo:** verificacao · **Risco:** R0 · **Esforço:** P · **Aprovação humana:** não
- **Decisão pendente:** D19
- **Contexto mínimo:** O repositório é público (API, 25/12) e a decisão nunca foi registrada. Dependências já vistas: a edge ci-vitality-monitor lê a API pública sem token; scripts/check-vercel-promotion-gate.mjs lê a API do GitHub no deploy (detalhe em D19). As regras da main ficam em E098 e E187.
- **Escopo — fazer:**
  1. Procurar no repositório, nas edges e nos outros sistemas tudo que lê api.github.com, raw.githubusercontent.com ou a branch contexto sem token.
  2. Conferir no painel o que muda de plano: minutos de Actions, análise de código, detecção de segredos, artefatos.
  3. Escrever a lista de passos na ordem certa.
  4. Registrar em docs/ci/PADRAO_WORKFLOW.md a decisão (ou "pendente") com data de revisão.
- **Escopo — NÃO fazer:** Não mudar a visibilidade; não criar token.
- **Arquivos/objetos esperados:** `supabase/functions/ci-vitality-monitor/index.ts`; `scripts/check-vercel-promotion-gate.mjs`; `docs/ci/PADRAO_WORKFLOW.md`
- **Checklist de conclusão:**
  - [ ] `rg -ln "api.github.com|raw.githubusercontent.com" supabase scripts .github src` → lista registrada, cada arquivo marcado "precisa de token" ou "não afeta"
  - [ ] Tabela de custo e recursos que mudam com o repositório privado, com valores lidos no painel e data
  - [ ] Seção "Visibilidade do repositório" presente em docs/ci/PADRAO_WORKFLOW.md com decisão ou "pendente" e data de revisão
  - [ ] Resultado registrado no plano + decisão de fluxo (privado → dono executa a lista na ordem; público → aceite de risco registrado)
  - [ ] Depois da decisão: `gh api repos/adm01-debug/Promo_Gifts_V4 --jq .visibility` igual ao decidido
  - [ ] Inventário atualizado: AUT-008, AUT-016, AUT-017 → resolvido (E111)
- **Evidência a anexar:** Lista, tabela e link do documento.
- **Rollback:** Não se aplica (somente leitura e documentação).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E112 — Rodar a jornada completa da revista (criar, publicar, ler pelo link, despublicar) em ambiente autorizado

- **Rastreio:** MAG-002; origem 11/10: A09:PCB-035
- **Onda / ordem:** Onda 5 · depois de: E003, E012, E022 · paralelizável com: E093 a E111, E113 a E123
- **Objetivo de negócio:** Provar que a revista funciona do começo ao fim para vendedor e leitor antes de mandar o próximo link a um cliente.
- **Tipo:** dados · **Risco:** R2 · **Esforço:** M · **Aprovação humana:** sim
- **Decisão pendente:** D01
- **Contexto mínimo:** A evidência da auditoria é omitida (anexo A l.330) e é conferida na E012. O contrato RPC-only da revista está aplicado desde 01/12 (MAG-001) e os ciclos de publicar/duplicar/revogar têm testes unitários e de integração (MAG-004) que não rodam no GitHub Actions. `e2e/flows/magazine-publish-smoke.spec.ts` existe. As 5 edges da revista (magazine-import-local, magazine-public-react, magazine-public-view, magazine-reader-state-read e -write) constam como divergentes na issue #4622 em 24/12. **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5701 (Rascunho que toca `magazine-public-view/index.ts`; pode mudar a resposta do link público.); #5815 (Toca teste de `magazine-print-public`.). A #5815 substituiu a #5592 em 25/12.
- **Escopo — fazer:**
  1. Ler na E012 o que a evidência privada exige da jornada e ajustar os passos.
  2. Rodar `e2e/flows/magazine-publish-smoke.spec.ts` no ambiente autorizado; completar com leitura pelo link público e despublicação.
  3. Rodar `npm run test:magazine:sql`.
  4. Arquivar a revista de teste e registrar.
- **Escopo — NÃO fazer:** Não enviar o link de teste a cliente; não alterar grants ou policies da revista; não deixar revista de teste publicada.
- **Arquivos/objetos esperados:** `e2e/flows/magazine-publish-smoke.spec.ts`; `src/pages/magazine/PublicMagazineView.tsx`; `supabase/functions/magazine-public-view/index.ts`; banco: public.magazines, public.magazine_items
- **Checklist de conclusão:**
  - [ ] Estado anterior registrado (saída da consulta de conferência antes da mudança)
  - [ ] Reconfirmar: `SELECT count(*) FROM information_schema.role_table_grants WHERE table_schema = 'public' AND table_name = 'magazines' AND grantee = 'authenticated' AND privilege_type IN ('INSERT','UPDATE','DELETE');` → 0 (contrato RPC-only em vigor).
  - [ ] Aprovação humana registrada (quem/quando) — resposta de D01.
  - [ ] `npx playwright test e2e/flows/magazine-publish-smoke.spec.ts` → 0 failed e 0 skipped (relatório anexado).
  - [ ] `npm run test:magazine:sql` → exit 0.
  - [ ] GET do link público da revista de teste → HTTP 200 enquanto publicada; depois de despublicar → resposta de indisponível (os dois status registrados).
  - [ ] `SELECT status FROM public.magazines WHERE id = '<revista de teste>';` → diferente de publicada.
  - [ ] Resultado registrado no plano + decisão de fluxo (fechar item / abrir etapa de correção com o ponto da falha).
  - [ ] Inventário atualizado: MAG-002 → resolvido (E112).
- **Evidência a anexar:** Relatório do Playwright, saída do teste SQL e os dois status HTTP do link.
- **Rollback:** Arquivar a revista de teste pelo próprio app.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E113 — Levar o botão 'Falar com o comercial' do montador de kit ao canal escolhido pelo dono

- **Rastreio:** CRM-009, KIT-030; origem 11/10: A03:KM2-169
- **Onda / ordem:** Onda 5 · depois de: E004 · paralelizável com: E093 a E112, E114 a E123
- **Objetivo de negócio:** O pedido de ajuda do montador de kit cai no mesmo canal de atendimento que o resto do sistema usa, em vez de um WhatsApp sem destinatário.
- **Tipo:** codigo-front · **Risco:** R1 · **Esforço:** P · **Aprovação humana:** não
- **Decisão pendente:** D33
- **Contexto mínimo:** CRM-009 e KIT-030 pedem o mesmo. O botão já leva a composição do kit na mensagem (src/components/kit-builder/BoxSelector.tsx:530-538 e src/lib/kit-builder/commercial-inquiry.ts). Falta o destino: commercial-inquiry.ts:55 monta https://wa.me/?text= sem número; o resto do app abre o Zapp Web V2 por buildZappConversaUrl (src/lib/zapp-web.ts:43).
- **Escopo — fazer:**
  1. Reconfirmar commercial-inquiry.ts:55.
  2. Trocar a montagem do link pelo canal decidido, com a mesma mensagem (Zapp Web V2: usar buildZappConversaUrl, ⚠ confirmar na execução se o helper exige contato; número fixo: ler de configuração).
  3. Atualizar BoxSelector.comercial.test.tsx com o caso 'URL aponta para o canal configurado'.
- **Escopo — NÃO fazer:** Não mudar o texto da mensagem; não gravar número pessoal no código; não mexer no BoxSelector além da chamada.
- **Arquivos/objetos esperados:** `src/lib/kit-builder/commercial-inquiry.ts`; `src/lib/zapp-web.ts`; `src/components/kit-builder/BoxSelector.tsx`; `src/components/kit-builder/__tests__/BoxSelector.comercial.test.tsx`
- **Checklist de conclusão:**
  - [ ] Evidência reconfirmada: `rg -n "wa.me/\?text=" src/lib/kit-builder/commercial-inquiry.ts` → 1 ocorrência; se 0, fechar como resolvido por terceiros com o commit
  - [ ] D33 registrada (opção, quem/quando)
  - [ ] Depois da mudança: `rg -n "wa.me/\?text=" src/lib/kit-builder/commercial-inquiry.ts` → 0
  - [ ] `npx vitest run src/components/kit-builder/__tests__/BoxSelector.comercial.test.tsx src/lib/kit-builder` → 0 falhas
  - [ ] CI da PR verde (id do run registrado)
  - [ ] PR mergeada na main
  - [ ] Deploy de produção confirmado (id/URL registrado)
  - [ ] Em produção, o botão abre o canal decidido com a mensagem do kit (endereço capturado, sem dado de cliente)
  - [ ] Inventário atualizado: CRM-009 e KIT-030 → resolvido (E113)
- **Evidência a anexar:** Link da PR, id do deploy, captura.
- **Rollback:** Reverter a PR.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E114 — Confirmar que a guarda da política do GitHub Actions passou a ler a política de verdade

- **Rastreio:** AX-15, B-CI-05; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 5 · depois de: E004 · paralelizável com: E093 a E113, E115 a E118, E120, E121
- **Objetivo de negócio:** Mudança indevida na política de Actions (como a de 01/12, que parou a CI) passa a gerar alerta no mesmo dia.
- **Tipo:** verificacao · **Risco:** R0 · **Esforço:** P · **Aprovação humana:** não
- **Decisão pendente:** D27
- **Contexto mínimo:** Anexo A l.477 (AX-15) e anexo B l.118 (B-CI-05). O job `actions-policy-guard` (required-checks-guard.yml:138-170) lê a política com o segredo BRANCH_PROTECTION_READ_TOKEN (documentado em docs/ci/SEGREDOS.md:139); sem ele o script sai em `static-pass`. Run agendado 51549170595 (24/12): '[actions-policy] static-pass … política viva não conferida (sem GH_TOKEN/GITHUB_TOKEN)' + warning. A criação do token é ação do dono. **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5790 (altera docs/ci/SEGREDOS.md).
- **Escopo — fazer:**
  1. Depois que o dono gravar o segredo, ler o próximo run agendado (diário, 08:49 UTC) do required-checks-guard.
  2. Conferir no log do job a linha de resultado do script.
  3. Se continuar `static-pass`, registrar a mensagem de erro (403/escopo) e devolver ao dono com o escopo que falta.
- **Escopo — NÃO fazer:** Não criar token. Não imprimir o segredo. Não alterar o workflow nem .github/actions-policy.json.
- **Arquivos/objetos esperados:** `.github/workflows/required-checks-guard.yml`; `scripts/check-actions-policy.mjs`; `.github/actions-policy.json`; `docs/ci/SEGREDOS.md`
- **Checklist de conclusão:**
  - [ ] Reconfirmar: no log do job 'Assert Actions policy matches SSOT' do run agendado mais recente, `grep -c '"status":"passed"'` → se ≥ 1, fechar já.
  - [ ] Log do job no primeiro run agendado depois da ação do dono contém `"status":"passed"` (id do run registrado).
  - [ ] O mesmo log não contém 'política viva não conferida'.
  - [ ] Resultado registrado no plano + decisão de fluxo (fechar itens / devolver a D27 com o erro lido)
  - [ ] Inventário atualizado: AX-15 → resolvido (E114)
  - [ ] Inventário atualizado: B-CI-05 → resolvido (E114)
- **Evidência a anexar:** Id do run e a linha de resultado do script.
- **Rollback:** Não se aplica (somente leitura).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E115 — Fazer a varredura somente leitura do n8n e guardar a exportação dos fluxos dos fornecedores

- **Rastreio:** OUT-003, EST-004; origem 11/10: A07:IN-033
- **Onda / ordem:** Onda 5 · depois de: E002, E003 · paralelizável com: E093 a E114, E116 a E123
- **Objetivo de negócio:** A ingestão que roda fora do repositório deixa de ser uma caixa-preta: fica auditada e com cópia versionável.
- **Tipo:** verificacao · **Risco:** R0 · **Esforço:** M · **Aprovação humana:** não
- **Decisão pendente:** D30
- **Contexto mínimo:** OUT-003 (anexo A l.413): não verificável; evidência omitida (segurança). A lista pública do que conferir está em _p1-revalidado l.2425 (rotação da chave usada pelos fluxos, fluxo de erro global, credencial dos fluxos de imagem, autenticação dos webhooks, retenção de execuções, agendador único de kits). EST-004 (anexo A l.247): nenhum workflow n8n versionado — confirmado em 25/12 (git ls-files | grep -i n8n devolve só 2 docs e N8nTab.tsx).
- **Escopo — fazer:**
  1. Com o acesso de leitura dado pelo dono, listar os fluxos e identificar os de SPOT, XBZ, Só Marcas e imagens
  2. Conferir cada ponto da lista pública do OUT-003 e os pontos do anexo privado, registrando sim/não com a tela ou resposta da API
  3. Exportar os fluxos de fornecedores em JSON, sem credenciais, e entregar ao dono
  4. Não versionar nada nesta etapa: a cópia limpa (sem segredos nem endereços de webhook) entra no repositório em etapa posterior, a criar com o aval do dono e de preferência depois de D19 (o repositório é público)
- **Escopo — NÃO fazer:** Não alterar, ativar ou desativar fluxo; não copiar credencial; não commitar exportação crua no repositório público; não criar workflow de CI de comparação (governança, outra etapa).
- **Arquivos/objetos esperados:** `medallion/fornecedores/PLANO_INGESTAO_N8N.md`
- **Checklist de conclusão:**
  - [ ] Reconfirmação: git ls-files | grep -ci n8n → 3 (se já houver fluxos versionados, reavaliar o escopo)
  - [ ] Lista de fluxos do n8n registrada (nome, ativo, última execução)
  - [ ] Cada ponto da lista do OUT-003 marcado sim/não com evidência
  - [ ] Exportação JSON dos fluxos de fornecedores entregue ao dono (sem credenciais)
  - [ ] Nenhum arquivo adicionado ao repositório nesta etapa (git status limpo registrado)
  - [ ] Resultado registrado no plano + decisão de fluxo: achado de segurança → etapa nova de segurança, com o detalhe em canal privado; tudo ok → Inventário atualizado: OUT-003 → resolvido (E115); EST-004 → exportação entregue ao dono, segue aberto até a cópia limpa ser versionada (etapa a criar depois de D19)
- **Evidência a anexar:** Relatório da varredura e a exportação entregue ao dono.
- **Rollback:** Não se aplica (somente leitura).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E116 — Escrever a migration do acesso somente leitura para as checagens automáticas (BD-036)

- **Rastreio:** BD-036; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 5 · depois de: E003 · paralelizável com: E093 a E115, E120 a E123
- **Objetivo de negócio:** As checagens automáticas deixam de precisar da credencial que consegue alterar o banco.
- **Tipo:** banco-migration · **Risco:** R3 · **Esforço:** P · **Aprovação humana:** sim
- **Decisão pendente:** D07
- **Contexto mínimo:** Anexo A l.112 (BD-036, 'Role Postgres somente-leitura para o CI', não iniciado): evidência omitida (segurança). Público: roles.md do retrato de 25/12 não tem papel ci_readonly. _p1-revalidado-2026-12-02.md l.167-174 registra que a senha é gerada e cadastrada pelo dono. O alcance exato do papel vem do anexo privado.
- **Escopo — fazer:**
  1. Receber o anexo privado e definir o alcance mínimo do papel (leitura de catálogo e do ledger; sem leitura de dados de negócio, salvo o que o anexo pedir).
  2. Escrever a migration que cria o papel sem senha no arquivo e concede só esse alcance, com rollback (DROP ROLE após REVOKE).
  3. Abrir a PR e deixá-la para o dono.
- **Escopo — NÃO fazer:** Não escrever senha ou segredo em migration; não conceder pg_read_all_data nem escrita; não alterar workflows nesta etapa; não aplicar.
- **Arquivos/objetos esperados:** `supabase/migrations/<nova>_papel_ci_somente_leitura.sql` ⚠ confirmar; `supabase/rollbacks/<nova>_rollback.sql` ⚠ confirmar; banco: papel ci_readonly (novo)
- **Checklist de conclusão:**
  - [ ] Reconfirmar a evidência: `select count(*) from pg_roles where rolname='ci_readonly'` → 0 (se 1: fechar como 'resolvido por terceiros')
  - [ ] `rg -n -i 'password' <arquivo da migration>` → 0 ocorrências
  - [ ] `rg -n -i 'pg_read_all_data|insert|update|delete|truncate' <arquivo da migration>` → 0 ocorrências fora de comentário
  - [ ] Cabeçalho `-- Rollback:` e arquivo de rollback presentes; CI da PR verde (Gate 1.3)
  - [ ] PR aberta (número registrado), sem merge, aguardando aprovação do dono
  - [ ] Aprovação humana registrada (quem/quando) antes de qualquer merge ou aplicação; sem ela, a PR fica aberta
  - [ ] Inventário atualizado: BD-036 → parcial (E116); o fechamento depende de E117, E118
- **Evidência a anexar:** Link da PR.
- **Rollback:** Fechar a PR; nada foi aplicado.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E117 — Aplicar a criação do acesso somente leitura e registrar que o dono cadastrou a senha

- **Rastreio:** BD-036; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 5 · depois de: E003, E016, E116 · paralelizável com: E093 a E098, E100, E102 a E115, E120 a E123
- **Objetivo de negócio:** O acesso somente leitura passa a existir em produção, com a senha só nas mãos do dono.
- **Tipo:** banco-aplicacao · **Risco:** R3 · **Esforço:** P · **Aprovação humana:** sim
- **Decisão pendente:** D07
- **Contexto mínimo:** Aplica a migration da E116. O workflow sempre faz checkout da main (db-apply-migration.yml:81) e exige o campo approved_by (:105-114): a PR da migration precisa estar mergeada antes do disparo. A senha do papel e o segredo do repositório são ação do dono (D07).
- **Escopo — fazer:**
  1. Com a aprovação do dono, mergear a PR da E116 e disparar db-apply-migration.yml com a versão e approved_by.
  2. Pedir ao dono que defina a senha do papel e cadastre os segredos novos do repositório; registrar a data em que ele confirmou.
  3. Conferir, por query, que o papel não tem privilégio de escrita em nenhuma tabela de public.
- **Escopo — NÃO fazer:** Não definir senha por agente; não imprimir segredo em log; não aplicar por MCP/painel.
- **Arquivos/objetos esperados:** `.github/workflows/db-apply-migration.yml`; `supabase/MIGRATIONS_SYNC_LOG.md`; banco: papel ci_readonly, supabase_migrations.schema_migrations
- **Checklist de conclusão:**
  - [ ] Estado anterior registrado (saída da consulta de conferência antes da mudança)
  - [ ] Aprovação humana registrada (quem/quando)
  - [ ] PR mergeada na main
  - [ ] Deploy de produção confirmado (id/URL registrado): run do db-apply-migration.yml com conclusion success
  - [ ] `select count(*) from pg_roles where rolname='ci_readonly'` → 1; versão no ledger (query → 1); recibo em MIGRATIONS_SYNC_LOG.md
  - [ ] `select count(*) from information_schema.role_table_grants where grantee='ci_readonly' and privilege_type in ('INSERT','UPDATE','DELETE','TRUNCATE')` → 0
  - [ ] Confirmação do dono registrada (quem/quando): senha definida e segredos cadastrados (`gh secret list` mostra os nomes novos; valores nunca exibidos)
  - [ ] Comportamento observado em produção: `select rolsuper, rolcreatedb, rolcreaterole, rolbypassrls, has_schema_privilege('ci_readonly','public','CREATE') from pg_roles where rolname='ci_readonly'` → false em todas as colunas
  - [ ] Inventário atualizado: BD-036 → parcial (E117); o fechamento depende de E118
- **Evidência a anexar:** Id da run, recibo, saída das queries, registro da confirmação do dono.
- **Rollback:** Arquivo de rollback da E116 como migration compensatória; o dono remove os segredos.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E118 — Trocar as checagens que só leem o banco para o acesso somente leitura

- **Rastreio:** BD-036; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 5 · depois de: E003, E117 · paralelizável com: E093 a E115, E120 a E123
- **Objetivo de negócio:** Um vazamento de segredo das checagens automáticas deixa de dar poder de alterar o banco.
- **Tipo:** ci-workflow · **Risco:** R3 · **Esforço:** M · **Aprovação humana:** sim
- **Decisão pendente:** D07
- **Contexto mínimo:** Completa BD-036 depois que o papel existe e os segredos foram cadastrados. Quais workflows trocar e em que ordem vem do anexo privado; a esteira de aplicação (db-apply-migration.yml) continua com a credencial de escrita.
- **Escopo — fazer:**
  1. Listar os workflows que só leem o banco e hoje recebem a credencial de escrita.
  2. Trocar, um workflow por commit, os segredos de conexão pelos do papel somente leitura.
  3. Abrir a PR para o dono; depois do merge, conferir uma execução de cada workflow alterado.
- **Escopo — NÃO fazer:** Não alterar db-apply-migration.yml nem workflows que escrevem; não remover os segredos antigos (ação do dono, depois).
- **Arquivos/objetos esperados:** `.github/workflows/db-schema-drift-check.yml`; `.github/workflows/supabase-linter-gate.yml`; `.github/workflows/ddl-out-of-band-detector.yml` ⚠ confirmar; `.github/workflows/schema-snapshot-export.yml`; banco: papel ci_readonly
- **Checklist de conclusão:**
  - [ ] Lista dos workflows somente leitura registrada no plano (N workflows)
  - [ ] Na branch da PR: cada um dos N workflows referencia os segredos do papel somente leitura e 0 deles referencia a credencial de escrita
  - [ ] Aprovação humana registrada (quem/quando)
  - [ ] PR mergeada na main
  - [ ] Deploy de produção confirmado (id/URL registrado): 1 run em success de cada workflow alterado na main
  - [ ] Comportamento observado: em pelo menos um dos workflows, passo de teste negativo (`create temp table` ou equivalente negado) registrado no log
  - [ ] Inventário atualizado: BD-036 → resolvido (E118)
- **Evidência a anexar:** Link da PR e ids das runs.
- **Rollback:** PR de revert dos workflows (com aprovação do dono).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E119 — Tirar as credenciais de acesso total dos jobs que rodam em PR e travar a volta

- **Rastreio:** AUT-068; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 5 · depois de: E003, E118 · paralelizável com: E094 a E096, E098, E099, E104, E110 a E113, E115, E121
- **Objetivo de negócio:** Uma mudança proposta por qualquer agente deixa de rodar com a chave que abre tudo.
- **Tipo:** ci-workflow · **Risco:** R3 · **Esforço:** M · **Aprovação humana:** sim
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Título público: 'Nenhum job de pull_request recebe PAT da Management API nem service_role' (parcial; evidência omitida no anexo A). A correção proposta está em docs/pendencias/_p1-revalidado-2026-12-02.md. E118 troca as checagens que só leem o banco para o acesso somente leitura; aqui entra o que sobrar e a trava. **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5793 (move checagens entre jobs do deploy-gates.yml); #5667 (edita deploy-gates.yml); #5591 (edita o deploy-gates.yml).
- **Escopo — fazer:**
  1. Depois de E118, listar os jobs acionados por PR que ainda recebem as duas credenciais.
  2. Passar cada um para o acesso somente leitura ou para rodar só depois do merge ou em agenda.
  3. Acrescentar ao verificador de contratos de workflow a regra que recusa essas credenciais em job acionado por PR.
  4. Atualizar docs/ci/SEGREDOS.md.
- **Escopo — NÃO fazer:** Não desligar nenhum portão de segurança; não mexer em workflow que só roda em push, agenda ou disparo manual.
- **Arquivos/objetos esperados:** `.github/workflows/`; `scripts/check-workflow-contracts.mjs`; `docs/ci/SEGREDOS.md`
- **Checklist de conclusão:**
  - [ ] Lista de jobs restantes depois de E118 registrada (em privado) com contagem no plano
  - [ ] `node scripts/check-workflow-contracts.mjs --gate` → sai com 0 e a regra nova aparece na saída
  - [ ] Teste da regra: workflow fictício com a credencial em PR → o verificador falha
  - [ ] Aprovação humana registrada (quem/quando)
  - [ ] PR mergeada na main
  - [ ] Uma PR posterior ao merge com "Gate Final - Deploy Ready" = success (número registrado)
  - [ ] Os portões que saíram da PR têm 1 execução com sucesso no gatilho novo (ids registrados)
  - [ ] Inventário atualizado: AUT-068 → resolvido (E119)
- **Evidência a anexar:** Link da PR, ids das execuções.
- **Rollback:** Reverter a PR.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E120 — Fazer os testes de acesso por papel rodarem antes de qualquer mudança de regra de acesso (BD-070)

- **Rastreio:** BD-070; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 5 · depois de: E003, E022, E100 · paralelizável com: E093 a E099, E101, E102, E104, E106 a E118, E121 a E123
- **Objetivo de negócio:** Nenhuma mudança de regra de acesso entra sem um teste automático mostrar quem enxerga o quê antes e depois.
- **Tipo:** ci-workflow · **Risco:** R3 · **Esforço:** M · **Aprovação humana:** sim
- **Decisão pendente:** D01
- **Contexto mínimo:** Anexo A l.138 (BD-070, 'Testes de acesso antes de mutar RLS', parcial): evidência omitida (segurança). Público em 25/12: a suíte de personas em tests/rls/ só roda quando há credenciais de teste e não bloqueia a PR; existe tests/sql/isolamento-2x2.sql ('prova, contra o banco real, que dois usuários em duas organizações não se veem'), não chamada por workflow. Depende de usuário de teste válido (E022) e de onde rodar: staging (D01) ou transação com ROLLBACK. **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5528 (liga 10 suítes SQL ao Gate 2.5; conferir se inclui a 2×2 antes de começar); #5560 (ativa fluxos E2E P0; mesmo usuário de teste).
- **Escopo — fazer:**
  1. Receber o anexo privado e fechar a lista de tabelas/papéis que o teste precisa cobrir.
  2. Completar a suíte de personas para essa lista, reaproveitando o padrão da suíte 2×2.
  3. Ligar a suíte a um workflow que rode em toda PR que toque supabase/migrations com CREATE/ALTER/DROP POLICY.
  4. Abrir a PR para o dono.
- **Escopo — NÃO fazer:** Não rodar teste que escreve em produção fora de transação com ROLLBACK; não criar usuário de teste por conta própria (é da E022); não marcar o job como opcional.
- **Arquivos/objetos esperados:** `tests/rls/personas.test.ts`; `tests/sql/isolamento-2x2.sql`; `.github/workflows/ci.yml`; `.github/workflows/deploy-gates.yml`; banco: policies das tabelas listadas no anexo privado
- **Checklist de conclusão:**
  - [ ] Reconfirmar a evidência: última run de ci.yml na main → passo da suíte tests/rls pulado ou com testes 'skipped' (registrar o id) e `rg -n 'isolamento-2x2' .github/workflows/` → 0 ocorrências (se rodando e bloqueante: fechar como 'resolvido por terceiros' com o commit)
  - [ ] Suíte cobre 100% das tabelas/papéis da lista do anexo privado (contagem registrada, sem nomes no repositório público)
  - [ ] Run de CI da PR com o job da suíte em success e 0 testes pulados (id registrado)
  - [ ] Aprovação humana registrada (quem/quando)
  - [ ] PR mergeada na main
  - [ ] Deploy de produção confirmado (id/URL registrado): primeira run do workflow na main com o job em success
  - [ ] Comportamento observado: PR de teste que altera uma policy dispara o job (id da run registrado)
  - [ ] Inventário atualizado: BD-070 → resolvido (E120)
- **Evidência a anexar:** Link da PR e ids das runs.
- **Rollback:** PR de revert do workflow e da suíte.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E121 — Rodar a jornada real de mockup e de IA com teto de gasto e registrar o custo

- **Rastreio:** MOC-011, MOC-008; origem 11/10: A04:KMX-035, A09:PCB-036
- **Onda / ordem:** Onda 5 · depois de: E002, E014, E022, E046 · paralelizável com: E093 a E120, E122, E123
- **Objetivo de negócio:** Provar que a geração de mockup com a área real do produto e as gerações de IA funcionam para um usuário de verdade, e saber quanto custa cada uma.
- **Tipo:** dados · **Risco:** R3 · **Esforço:** M · **Aprovação humana:** sim
- **Decisão pendente:** D01
- **Contexto mínimo:** Retrato de 25/12: generated_mockups 1 linha, magic_up_generations 0, ai_workflow_runs 0. `e2e/mockup-generate.spec.ts` existe; a auditoria registra que os testes e2e só checam login (anexo A l.338). O deploy oficial de edges não conclui desde 08/12 e a issue #4622 lista `generate-ad-image`, `magic-up-score` e `mockup-assistant` como divergentes em 24/12: a prova só vale depois de E014 e do resultado da E046. É R3 porque gasta IA paga e grava dado em produção. **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5705 (Rascunho que muda a validação de upload em arquivos de mockup e do Magic Up (`MockupConfigPanel.tsx`, `useMockupGenerator.ts`, `useMagicUpState.ts`); pode alterar a jornada.); #5802 (Reescreve como idempotentes as migrations 20261206080000 (buckets de mockup) e 20261208200000 (leitura do Magic Up); confirmar o estado antes da jornada.); #5764 (Toca `src/lib/mockup-storage.ts`.); #5817 (Toca `src/components/mockup/MockupProductSelector.tsx`.). A #5817 substituiu a #5637 em 25/12.
- **Escopo — fazer:**
  1. Com D01 respondida: fixar o teto (2 mockups, 1 geração do Magic Up, 1 pergunta ao assistente do mockup).
  2. Rodar `e2e/mockup-generate.spec.ts` no ambiente autorizado; completar com os passos do Magic Up e do assistente pela conta de teste, com trace.
  3. Conferir no banco as linhas novas (generated_mockups, magic_up_generations, ai_usage_logs) e somar o custo estimado.
  4. Limpar ou marcar os registros de teste e registrar o custo da rodada.
- **Escopo — NÃO fazer:** Não rodar sem teto aprovado; não repetir geração paga para 'ver de novo'; não usar logo ou cliente real; não mexer em configuração de provedor de IA.
- **Arquivos/objetos esperados:** `e2e/mockup-generate.spec.ts`; `supabase/functions/generate-mockup/index.ts`; `src/components/ai/AIMockupAssistant.tsx`; `src/hooks/intelligence/useMagicUpGeneration.ts`; banco: public.generated_mockups, public.magic_up_generations, public.ai_usage_logs, storage.objects (bucket mockup-assets)
- **Checklist de conclusão:**
  - [ ] Aprovação humana registrada (quem/quando), com o teto de chamadas pagas.
  - [ ] Estado anterior/backup registrado: `SELECT (SELECT count(*) FROM public.generated_mockups) AS mockups, (SELECT count(*) FROM public.magic_up_generations) AS magic_up, (SELECT count(*) FROM public.ai_usage_logs) AS uso_ia;` anotado (25/12: 1, 0, não medido).
  - [ ] `npx playwright test e2e/mockup-generate.spec.ts --project=chromium-authed` → 0 failed e 0 skipped (relatório anexado).
  - [ ] `SELECT count(*) FROM public.generated_mockups WHERE created_at > '<início>' AND asset_path IS NOT NULL;` → ≥ 1.
  - [ ] `SELECT count(*) FROM public.magic_up_generations WHERE created_at > '<início>';` → 1.
  - [ ] `SELECT function_name, count(*), sum(estimated_cost_usd) FROM public.ai_usage_logs WHERE created_at > '<início>' GROUP BY 1;` → linhas registradas e total ≤ teto aprovado.
  - [ ] Resultado registrado no plano + decisão de fluxo (fechar item / abrir etapa de correção com o ponto da falha).
  - [ ] Inventário atualizado: MOC-011 → resolvido (E121); MOC-008 → resolvido (E121) se D01 = B, senão segue em D01.
- **Evidência a anexar:** Relatório do Playwright, contagens antes/depois e custo da rodada.
- **Rollback:** Marcar como excluídos (soft delete) só os mockups e gerações criados pela rodada.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E122 — Provar o fluxo de aprovação de desconto contra um banco de teste (escopo definido pelo anexo privado)

- **Rastreio:** ORC-035; origem 11/10: A09:PCB-030
- **Onda / ordem:** Onda 5 · depois de: E003, E022 · paralelizável com: E093 a E113, E115 a E118, E120, E121
- **Objetivo de negócio:** Fica registrado, com teste que roda sozinho, que o pedido de aprovação de desconto funciona de ponta a ponta fora da produção.
- **Tipo:** ci-workflow · **Risco:** R3 · **Esforço:** M · **Aprovação humana:** sim
- **Decisão pendente:** D01
- **Contexto mínimo:** ORC-035 (anexo A: parcial/dono; evidência omitida — não deduzida aqui). O que é público e foi conferido em 25/12: tests/integration/discountApprovalFlow.test.ts é o único arquivo que usa as variáveis INTEGRATION_TEST_SUPABASE_*; nenhum workflow as define; não existe ambiente de homologação (ORC-021). A lógica de alçada já tem prova em Postgres descartável (tests/sql/quote-discount-invariant e tests/sql/quote_discount_amount_threshold_test.sql). O que exatamente falta provar está no anexo privado. **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5790 (mexe em docs/ci/SEGREDOS.md).
- **Escopo — fazer:**
  1. Ler o anexo privado (E003) e registrar, em canal privado, o escopo exato desta etapa.
  2. Com D01 respondida: se houver banco de teste, apontar o teste de integração para ele por segredo próprio e ligá-lo a um workflow ativo; se não houver, propor ao dono fechar o item com as suítes SQL descartáveis.
  3. Documentar os segredos em docs/ci/SEGREDOS.md (nome e finalidade, sem valor).
- **Escopo — NÃO fazer:** Não apontar o teste de integração para o banco de produção; não gravar segredo; não deduzir nem publicar o conteúdo do anexo privado.
- **Arquivos/objetos esperados:** `tests/integration/discountApprovalFlow.test.ts`; `docs/ci/SEGREDOS.md` ⚠ confirmar; banco: public.discount_approval_requests
- **Checklist de conclusão:**
  - [ ] Anexo privado lido e escopo registrado em canal privado (data registrada)
  - [ ] Decisão D01 registrada (opção, quem/quando)
  - [ ] Com banco de teste: `rg -n "INTEGRATION_TEST_SUPABASE" .github/workflows docs/ci/SEGREDOS.md` → 1 ou mais em cada, e run verde do workflow com o teste de integração (id registrado). Sem banco de teste: saída de `python3 tests/sql/quote-discount-invariant/run-tests.py --output-dir work/quote-discount-invariant-sql` anexada e resposta do dono à proposta de fechamento registrada
  - [ ] Aprovação humana registrada (quem/quando)
  - [ ] PR mergeada na main
  - [ ] Inventário atualizado: ORC-035 → resolvido (E122)
- **Evidência a anexar:** Registro do escopo, decisão, id do run ou saída da suíte, link da PR.
- **Rollback:** Reverter a PR (workflow e documento); o segredo pode ficar gravado sem uso.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E123 — Religar as verificações de segurança do banco a um workflow ativo

- **Rastreio:** CI-019, B-CI-02; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 5 · depois de: E020, E021 · paralelizável com: E093 a E097, E099 a E105, E107 a E109, E111 a E113, E115 a E118, E120, E121
- **Objetivo de negócio:** PR que dê permissão de escrita a visitante, exponha uma RPC ou crie função privilegiada sem trava volta a ser barrada antes de chegar à produção.
- **Tipo:** ci-workflow · **Risco:** R3 · **Esforço:** M · **Aprovação humana:** sim
- **Decisão pendente:** D26
- **Contexto mínimo:** Anexo A l.182 (CI-019, abandonado; evidência omitida no anexo — o estado e a correção proposta são públicos em _p1-revalidado-2026-12-02.md:2039-2046) e anexo B l.106 (B-CI-02). Reconferido em 25/12 no HEAD e na API: nada mudou desde 02/12 — os scripts citados no documento público só são chamados por workflows `disabled_manually` (supabase-security-gate.yml, security.yml, ci-security-drift.yml e os dois da sentinela). Item abandonado: só se executa com a opção (A) aprovada. **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5748 (altera scripts/check-supabase-linter.mjs (linter do banco)); #5749 (idem); #5793 (move os static-checks para o deploy-gates.yml).
- **Escopo — fazer:**
  1. Rodar cada script contra a main em modo relatório e registrar o exit code (os que precisam de banco usam os mesmos segredos de migration-dry-run.yml).
  2. Criar um job 'security-gates' num workflow ativo, com gatilho em PR que toque `supabase/**` (R12: incluir o próprio arquivo nos paths), chamando só os scripts que passam hoje; os que acusam dívida antiga entram como relatório com issue aberta, não como bloqueio.
  3. Documentar os segredos usados em docs/ci/SEGREDOS.md e a linha do gate em docs/agentes/ci-gates.md.
  4. PR fica aberta para o dono; depois do merge, remover os 5 workflows desligados em PR separada, se o dono aprovar.
- **Escopo — NÃO fazer:** Não religar os workflows antigos no painel. Não pôr o job novo em `needs` do Gate Final sem medir duração. Não descrever em documento público o que cada script acusou em detalhe explorável.
- **Arquivos/objetos esperados:** `.github/workflows/supabase-security-gate.yml`; `.github/workflows/ci-security-drift.yml`; `.github/workflows/security.yml`; `scripts/check-secdef-search-path-safety.mjs`; `docs/ci/SEGREDOS.md`; `docs/agentes/ci-gates.md`; banco: leitura de pg_catalog pelos scripts (sem escrita)
- **Checklist de conclusão:**
  - [ ] Reconfirmar no HEAD: `grep -lE 'check-anon-write-grants|check-rpc-permissions|check:secdef-search-path' .github/workflows/*.yml` → se algum arquivo listado estiver `active` na API, fechar a parte correspondente como 'resolvido por terceiros'.
  - [ ] Tabela script × exit code na main registrada (6 scripts + check:secdef-search-path).
  - [ ] `npx --yes actionlint` no workflow alterado → exit 0 e `node scripts/check-workflow-contracts.mjs --gate` → exit 0.
  - [ ] `node scripts/check-secrets-inventory.mjs --gate` → exit 0 (segredos documentados).
  - [ ] Aprovação humana registrada (quem/quando).
  - [ ] PR mergeada na main.
  - [ ] Deploy de produção confirmado ou registrado como ignorado pelo porteiro (id do deployment).
  - [ ] Primeira PR que toca `supabase/**` depois do merge: job 'security-gates' executado com conclusão registrada (id).
  - [ ] Inventário atualizado: CI-019 → resolvido (E123)
  - [ ] Inventário atualizado: B-CI-02 → resolvido (E123)
- **Evidência a anexar:** Link da PR, tabela de exit codes, id do primeiro run do job.
- **Rollback:** Reverter o commit: o job novo deixa de existir; nada em produção muda.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E124 — Verificação da onda 5: bases que destravam o resto

- **Rastreio:** 51 IDs — AUT-008, AUT-016, AUT-017, AUT-027, AUT-046, AUT-058, AUT-062, AUT-068, AX-15, B-BD-05, B-CI-02, B-CI-05, B-TST-04, B-TST-05, B-TST-08, B-X-27, BD-025, BD-028, BD-036, BD-070, BD-072, BD-074, CAT-005, CI-003, CI-006, CI-007, CI-008, CI-010, CI-011, CI-015, CI-019, CRM-009, DOC-002, DOC-003, DOC-004, DOC-005, EDG-008, EST-004, INF-013, KIT-030, KIT-034, MAG-002, MOC-008, MOC-011, ORC-035, ORC-040, OUT-003, TST-020, TST-022, TST-029, TST-030
- **Onda / ordem:** Onda 5 · depois de: E093 a E123 (concluídas ou marcadas ⛔) · paralelizável com: nenhuma
- **Objetivo de negócio:** O dono sabe o que a onda 5 entregou de verdade, com prova, e o que ficou parado e por quê.
- **Tipo:** verificacao · **Risco:** R0 · **Esforço:** P · **Aprovação humana:** não
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Fecha a onda 5 (E093 a E123). Etapa bloqueada por decisão, por anexo privado ou por PR de terceiro não segura a onda: ela entra no relatório como ⛔, com o motivo, e a onda seguinte começa.
- **Escopo — fazer:**
  1. Para cada etapa concluída de E093 a E123, repetir o último item de comportamento do checklist dela.
  2. Conferir se a linha da etapa no CSV e os IDs na matriz estão com o mesmo estado.
  3. Escrever o resumo da onda em até 10 linhas, em linguagem de negócio.
- **Escopo — NÃO fazer:** Não corrigir falha encontrada: reabrir a etapa como ↩ ou registrar em "Achados fora de escopo".
- **Arquivos/objetos esperados:** `docs/plano-execucao-2026-12-25/PLANO_200_ETAPAS.md`; `docs/plano-execucao-2026-12-25/plano_200_etapas.csv`
- **Checklist de conclusão:**
  - [ ] Tabela E093 a E123 × estado × prova sem célula vazia
  - [ ] `awk -F, 'NR>1' docs/plano-execucao-2026-12-25/plano_200_etapas.csv` das etapas da onda → 0 com status "pendente" ou "em andamento"
  - [ ] Loja em produção responde: `curl -s -o /dev/null -w "%{http_code}" https://www.promogifts.com.br` → 200 (data e hora registradas)
  - [ ] Falhas encontradas: 0, ou cada uma ligada à etapa reaberta
  - [ ] Resultado registrado no plano + decisão de fluxo (seguir para a onda seguinte / reabrir etapa)
  - [ ] Inventário atualizado: cada ID da linha de rastreio com o estado final da onda
- **Evidência a anexar:** Tabela da onda e resumo de até 10 linhas.
- **Rollback:** Não se aplica (somente leitura).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### Onda 6 — Completar o que está pela metade

_Terminar as funções já iniciadas de maior impacto._

### E125 — Corrigir os alertas graves confirmados e descartar os demais com motivo

- **Rastreio:** AUT-058; origem 11/10: A08:CI-062, A09:PCB-010, A11:AQ-052
- **Onda / ordem:** Onda 6 · depois de: E093 · paralelizável com: E126 a E147
- **Objetivo de negócio:** A análise de código volta a zero alerta grave e passa a servir de alarme.
- **Tipo:** codigo-front · **Risco:** R1 · **Esforço:** M · **Aprovação humana:** não
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Depende da classificação de E093. As regras da fotografia de outubro são de poucos tipos (arquivo temporário, expressão regular sem âncora, aleatoriedade fraca, endereço conferido por trecho), em geral 1 ajuste por ocorrência. **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5614 (atualiza a versão da análise de código); #5616 (idem).
- **Escopo — fazer:**
  1. Corrigir os alertas "corrigir" de E093, um commit por regra.
  2. Descartar os demais pela API com motivo preenchido.
  3. Atualizar docs/ci/CODEQL_ALERTS_BASELINE.json.
- **Escopo — NÃO fazer:** Não refatorar arquivo além da linha do alerta; se o conjunto passar de 15 arquivos, abrir uma PR por regra; correção em .github/ ou scripts/check-* vai em PR separada para o dono.
- **Arquivos/objetos esperados:** `docs/ci/CODEQL_ALERTS_BASELINE.json`
- **Checklist de conclusão:**
  - [ ] Resultado de E093 anexado; se não houver "corrigir", fechar sem PR
  - [ ] PR mergeada na main
  - [ ] Deploy de produção confirmado (id/URL registrado)
  - [ ] Alertas graves abertos pela API depois da análise da main → 0
  - [ ] Todo alerta descartado tem motivo preenchido (contagem sem motivo → 0)
  - [ ] Produção: site abre e login funciona no deploy registrado
  - [ ] Inventário atualizado: AUT-058 → resolvido (E125)
- **Evidência a anexar:** Link da PR, contagem final.
- **Rollback:** Reverter a PR; reabrir os alertas descartados.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E126 — Entregar o relatório de revisão de segurança do Kit Maker (checklist 188)

- **Rastreio:** AUT-063; origem 11/10: A03:KM2-188
- **Onda / ordem:** Onda 6 · depois de: E003 · paralelizável com: E125, E127 a E129, E131 a E147
- **Objetivo de negócio:** O módulo que gera orçamento de kit tem uma revisão com achados classificados, e não impressões soltas.
- **Tipo:** verificacao · **Risco:** R0 · **Esforço:** M · **Aprovação humana:** não
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Falta o relatório 188.10 e os subitens .02, .03, .04, .05 e .08 (A03 KM2-188): entrada adulterada, arquivo malformado, credencial no código do site, links assinados e auditoria de desconto. Parte já se fechou sozinha: as duas funções citadas não são mais executáveis por visitante e há suítes SQL (custom-kits-rls, kit-quote) que E100 e E020 põem no CI. **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5813 (reabre link público do kit; muda o que precisa ser revisado); #5747 (arte por dono); #5751 (arte por dono). A #5813 substituiu a #5670 em 25/12.
- **Escopo — fazer:**
  1. Montar a tabela com um subitem por linha e a prova que já existe (teste, policy, commit).
  2. Rodar somente leitura o que faltar: permissões das funções do módulo e busca de chave nos arquivos publicados.
  3. Classificar cada achado (grave, médio, baixo, sem achado) e entregar em privado.
- **Escopo — NÃO fazer:** Não corrigir nesta etapa; não testar entrada adulterada contra a produção; não repetir a arte por dono (E025, E012, E030 e E031).
- **Arquivos/objetos esperados:** `tests/sql/custom-kits-rls`; `tests/sql/kit-quote`; banco: public.custom_kits, funções do módulo de kit
- **Checklist de conclusão:**
  - [ ] Tabela com os 6 subitens (.02, .03, .04, .05, .08, .10) e exatamente uma classificação em cada
  - [ ] `has_function_privilege` de visitante nas funções do módulo → false em todas, ou exceção com motivo
  - [ ] Relatório entregue ao dono em privado (data registrada); no plano só a contagem por gravidade
  - [ ] Resultado registrado no plano + decisão de fluxo (achado grave ou médio → etapa nova com o ID AUT-063; senão fechar)
  - [ ] Inventário atualizado: AUT-063 → resolvido (E126)
- **Evidência a anexar:** Contagem por gravidade e data de entrega.
- **Rollback:** Não se aplica (somente leitura).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E127 — Fazer o estoque da caixa entrar na recomendação de caixas do kit

- **Rastreio:** KIT-045, KIT-048; origem 11/10: A03:KM2-096, A04:KMC-054, A03:KM2-102, A04:KMX-029
- **Onda / ordem:** Onda 6 · depois de: E004 · paralelizável com: E125, E126, E128, E129, E132 a E147
- **Objetivo de negócio:** O vendedor deixa de receber como 'recomendada' uma caixa sem estoque para a quantidade do kit e só descobrir isso na hora de confirmar.
- **Tipo:** codigo-front · **Risco:** R1 · **Esforço:** M · **Aprovação humana:** não
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** `rankBoxesForItems` (`src/lib/kit-builder/box-recommendations.ts:111-136`) ordena por encaixe, peso, ocupação e preço. O comentário em :107-109 registra que o estoque fica fora porque `KitBox` (`src/lib/kit-builder/types.ts:13-43`) não tem campo de estoque; a checagem só acontece em `useKitStockValidation`, quando o vendedor confirma o kit. As caixas vêm de `KIT_PACKAGING_SELECT` (`src/hooks/kit-builder/useKitBuilderQueries.ts:33-34`), que não pede estoque. A outra metade de KIT-048 (versão da regra) está nas E130/E131. **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5590 (Mexe no kit-builder (ItemCard 'Medidas a confirmar' e `e2e/kit-builder.spec.ts`); mesma área, arquivos diferentes.).
- **Escopo — fazer:**
  1. Descobrir a fonte de estoque que `useKitStockValidation` já usa e reaproveitá-la para as caixas, pedindo só colunas liberadas.
  2. Dar a `KitBox` um campo opcional de estoque (desconhecido é diferente de zero) e preenchê-lo no transformer.
  3. No ranking: caixa com estoque conhecido e insuficiente para a quantidade de kits desce; estoque desconhecido não rebaixa (mesma regra já usada para o peso).
  4. Mostrar no cartão da caixa o aviso de estoque insuficiente.
  5. Testes de tabela: empate resolvido por estoque; estoque desconhecido; estoque zero.
- **Escopo — NÃO fazer:** Não pedir custo de fornecedor nem coluna restrita; não bloquear a escolha manual da caixa; não mudar a validação final de estoque.
- **Arquivos/objetos esperados:** `src/lib/kit-builder/box-recommendations.ts`; `src/lib/kit-builder/types.ts`; `src/hooks/kit-builder/useKitBuilderQueries.ts`; `src/hooks/kit-builder/useKitBuilderTransformers.ts`; `src/hooks/kit-builder/useKitStockValidation.ts`; `src/lib/kit-builder/__tests__/box-recommendations-weight.test.ts`; `src/components/kit-builder/BoxSelector.tsx`
- **Checklist de conclusão:**
  - [ ] Reconfirmar no HEAD: `grep -c 'Stock is NOT part of the ranking' src/lib/kit-builder/box-recommendations.ts` → 1 (se 0, conferir se o estoque já entrou e fechar como 'resolvido por terceiros' com o sha).
  - [ ] Depois da mudança: o mesmo grep → 0.
  - [ ] `npx vitest run src/lib/kit-builder/__tests__` → 0 falhas, incluindo o teste novo de estoque no ranking.
  - [ ] `npm run check:select-columns` → exit 0.
  - [ ] `npm run typecheck` → exit 0.
  - [ ] PR mergeada na main.
  - [ ] Deploy de produção confirmado (id/URL registrado).
  - [ ] Em produção, em /montar-kit: com uma caixa de estoque insuficiente para a quantidade pedida, ela não aparece em 1º lugar na recomendação e mostra o aviso de estoque (trace do Playwright registrado).
  - [ ] Inventário atualizado: KIT-045 → resolvido (E127); KIT-048 → parcial (falta a versão da regra, E131).
- **Evidência a anexar:** PR mergeada, id do deploy e trace da recomendação em produção.
- **Rollback:** Reverter a PR (sem mudança de banco).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E128 — Retomar o salvamento do kit quando a rede volta, sem o vendedor perder o que montou

- **Rastreio:** KIT-014; origem 11/10: A03:KM2-046
- **Onda / ordem:** Onda 6 · depois de: E004 · paralelizável com: E125 a E127, E129 a E147
- **Objetivo de negócio:** Se a internet cair no meio da montagem, o kit volta a salvar sozinho quando a conexão retorna e o vendedor vê o que está acontecendo.
- **Tipo:** codigo-front · **Risco:** R1 · **Esforço:** M · **Aprovação humana:** não
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** `src/hooks/kit-builder/useKitAutoSave.ts` (486 linhas) já cobre fechar a aba (backup em :373-420), conflito entre editores (:230) e nova tentativa manual (`retryLastSave`, :282). Não há nenhuma reação a queda ou retorno de rede nas pastas do kit-builder (grep de online/offline → 0). O hook `src/hooks/common/useNetworkStatus.ts` (isOnline/isOffline) já existe e tem teste. **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5590 (Mexe no kit-builder; arquivos diferentes.).
- **Escopo — fazer:**
  1. Usar `useNetworkStatus` no autosave: ao ficar offline, pausar as tentativas e guardar o rascunho local (mesmo mecanismo do backup de fechamento).
  2. Ao voltar online, chamar `retryLastSave` uma vez; em conflito (40001), seguir o fluxo de conflito já existente.
  3. Mostrar o estado 'sem conexão — alterações guardadas neste aparelho' e, ao concluir, 'salvo'.
  4. Testes: queda durante a edição → retorno → 1 gravação; queda + fechamento da aba → restauração.
- **Escopo — NÃO fazer:** Não criar fila de sincronização nova; não sobrescrever versão mais nova do servidor; não mudar a RPC de salvar.
- **Arquivos/objetos esperados:** `src/hooks/kit-builder/useKitAutoSave.ts`; `src/hooks/common/useNetworkStatus.ts`; `tests/hooks/useKitAutoSave.validation-recovery.test.tsx`; `src/pages/kit-builder/KitBuilderPage.tsx`
- **Checklist de conclusão:**
  - [ ] Reconfirmar no HEAD: `grep -rlE "useNetworkStatus|addEventListener\('online'" src/hooks/kit-builder src/pages/kit-builder src/components/kit-builder | wc -l` → 0 (se > 0, conferir e fechar como 'resolvido por terceiros' com o sha).
  - [ ] Depois da mudança: `grep -c useNetworkStatus src/hooks/kit-builder/useKitAutoSave.ts` → ≥ 1.
  - [ ] `npx vitest run tests/hooks/useKitAutoSave` → 0 falhas, incluindo o caso novo 'offline → online grava 1 vez'.
  - [ ] `npm run typecheck` → exit 0.
  - [ ] PR mergeada na main.
  - [ ] Deploy de produção confirmado (id/URL registrado).
  - [ ] Em produção, em /montar-kit com a rede do navegador desligada e religada (Playwright `context.setOffline(true)` → `false`): 1 requisição de salvar com HTTP 200 depois de religar e o indicador 'salvo' visível (trace registrado).
  - [ ] Inventário atualizado: KIT-014 → resolvido (E128).
- **Evidência a anexar:** PR mergeada, id do deploy e trace offline → online em produção.
- **Rollback:** Reverter a PR (sem mudança de banco).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E129 — Remedir quantos produtos ativos ainda estão sem foto depois das correções de 16/12

- **Rastreio:** CAT-011; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 6 · depois de: E002 · paralelizável com: E125 a E128, E130 a E147
- **Objetivo de negócio:** Saber se a meta de 99% de produtos com foto foi atingida e, se não, entregar ao dono a lista exata do que falta.
- **Tipo:** verificacao · **Risco:** R0 · **Esforço:** P · **Aprovação humana:** não
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Anexo A l.153: 844 de 8.098 ativos sem foto em 13/12, classificado como trabalho de dados. Desde 16/12, no ledger: 20261225140000 (fotos pela API do fornecedor; previsão no cabeçalho: 724 dos 845 ganham foto, 121 da XBZ têm link sem arquivo) e 20261226010000 (foto por cor da XBZ). No retrato: cron 782 fotos-api-enfileirar 'succeeded' em 25/12 e cron 327 xbz-image-cycle ativo. **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5806 (fotos de área de gravação (outro assunto, mesma tabela de imagens no front); sem sobreposição com a medição).
- **Escopo — fazer:**
  1. SQL A: select s.code, count(*) from public.products p join public.suppliers s on s.id = p.supplier_id where p.is_active and not exists (select 1 from public.product_images pi where pi.product_id = p.id and coalesce(pi.is_active, true) and pi.deleted_at is null) group by 1 (de suppliers, só as colunas id e code)
  2. SQL B: select count(*) from public.products where is_active
  3. SQL C: select status, count(*) from public.xbz_gallery_staging group by 1
  4. Calcular cobertura = 1 - sem_foto / ativos e exportar a lista dos produtos restantes (id, nome, fornecedor)
- **Escopo — NÃO fazer:** Não inserir nem apagar imagem; não reprocessar fila; não usar select * em suppliers.
- **Arquivos/objetos esperados:** nenhum arquivo do repositório (etapa somente leitura no banco ou em painel); banco: public.products, public.product_images, public.suppliers (colunas id, code), public.xbz_gallery_staging, cron 782 fotos-api-enfileirar, cron 327 xbz-image-cycle
- **Checklist de conclusão:**
  - [ ] SQL A, B e C executadas e saídas registradas
  - [ ] Cobertura calculada e comparada com 99%
  - [ ] Lista dos produtos ativos sem foto anexada ao plano
  - [ ] Resultado registrado no plano + decisão de fluxo: cobertura >= 99% → Inventário atualizado: CAT-011 → resolvido (E129); abaixo disso → lista entregue ao dono como trabalho de dados (coleta na origem) e item segue aberto
- **Evidência a anexar:** Saída das consultas e o arquivo da lista.
- **Rollback:** Não se aplica (somente leitura).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E130 — Preparar a migration que grava a versão da regra de encaixe/peso e da recomendação de caixa em cada orçamento de kit

- **Rastreio:** KIT-056, KIT-048; origem 11/10: A03:KM2-099, A03:KM2-102, A04:KMX-029
- **Onda / ordem:** Onda 6 · depois de: E127 · paralelizável com: E125, E128, E129, E132 a E147
- **Objetivo de negócio:** Quando a regra de encaixe ou de recomendação mudar, dá para saber com qual versão cada orçamento de kit foi aprovado — base para explicar ou refazer um orçamento antigo.
- **Tipo:** banco-migration · **Risco:** R3 · **Esforço:** M · **Aprovação humana:** sim
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** A paridade TS↔SQL do encaixe está fechada (`20261213130000_kit_fit_parity_packing_efficiency` no ledger; `fn_check_item_fits` de produção idêntica à do HEAD). O que falta em KIT-056 e na 2ª metade de KIT-048 é gravar a versão da regra. Hoje `kit_quote_requests` tem só request_id, user_id, quote_id, payload_hash e created_at, e `rule_version` não existe em `src/` nem em `supabase/`. `create_kit_quote_transactional` insere nessa tabela. O harness `tests/sql/kit-quote/run-tests.py` extrai a função da migration `20261201060002` e trava o md5: precisa acompanhar a função nova. O harness não roda em nenhum workflow hoje (PR #5528 propõe ligar). **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5528 (Liga as suítes de `tests/sql` ao gate; o harness kit-quote passaria a rodar em CI — coordenar a ordem de merge.).
- **Escopo — fazer:**
  1. Definir duas constantes de versão: a da regra de encaixe/peso no servidor (SQL) e a da recomendação de caixa no front (`box-recommendations.ts`, já com o estoque da E127).
  2. Escrever a migration: coluna(s) de versão em `kit_quote_requests` (nulas para registros antigos) e `create_kit_quote_transactional` passando a gravá-las; a versão do front chega no payload e é só registrada, nunca usada para decidir.
  3. No front, enviar a versão da recomendação no payload do orçamento (⚠ confirmar na execução que a função atual ignora chave desconhecida, para o front poder ir antes da aplicação).
  4. Incluir bloco de rollback e atualizar o harness `tests/sql/kit-quote` e o teste de contrato para a função nova.
  5. Abrir a PR e deixá-la aberta para o dono.
- **Escopo — NÃO fazer:** Não alterar a lógica de preço, encaixe ou mínimo; não aplicar; não dar GRANT novo; não usar a versão enviada pelo navegador para validar nada.
- **Arquivos/objetos esperados:** `supabase/migrations/<nova>_kit_quote_rule_version.sql` ⚠ confirmar; `tests/sql/kit-quote/run-tests.py`; `tests/contracts/kit-quote-server-personalization-migration.test.ts`; `src/lib/kit-builder/box-recommendations.ts`; `src/pages/kit-builder/useKitBuilderQuote.ts`; `supabase/migrations/20261201060002_kit_quote_server_fit_weight_min_qty.sql`; banco: public.kit_quote_requests, public.create_kit_quote_transactional, public.fn_check_item_fits
- **Checklist de conclusão:**
  - [ ] Reconfirmar no HEAD: `grep -rl rule_version src supabase/migrations | wc -l` → 0 (se > 0, conferir e fechar como 'resolvido por terceiros' com o sha).
  - [ ] `ls supabase/migrations | grep -c kit_quote_rule_version` → 1.
  - [ ] `grep -c -i rollback supabase/migrations/*kit_quote_rule_version*.sql` → ≥ 1.
  - [ ] `npm run test:kit-quote:postgres` → todos os casos PASS, incluindo o caso novo 'versão gravada'.
  - [ ] `npx vitest run tests/contracts/kit-quote-server-personalization-migration.test.ts` → 0 falhas.
  - [ ] `gh pr checks <PR>` → 'Gate Final - Deploy Ready' = pass.
  - [ ] PR aberta para o dono (número registrado); nada aplicado.
  - [ ] Aprovação humana registrada (quem/quando) antes de qualquer merge ou aplicação; sem ela, a PR fica aberta
  - [ ] Inventário atualizado: KIT-056, KIT-048 → parcial (E130); o fechamento depende de E131
- **Evidência a anexar:** Número da PR verde com migration, rollback e harness atualizados.
- **Rollback:** Fechar a PR sem merge.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E131 — Aplicar a migration da versão da regra do kit e conferir coluna e função em produção

- **Rastreio:** KIT-056, KIT-048; origem 11/10: A03:KM2-099, A03:KM2-102, A04:KMX-029
- **Onda / ordem:** Onda 6 · depois de: E016, E130 · paralelizável com: E125, E126, E128, E129, E132 a E136, E138 a E144, E146
- **Objetivo de negócio:** Os orçamentos de kit criados daqui em diante passam a guardar a versão da regra que os aprovou.
- **Tipo:** banco-aplicacao · **Risco:** R3 · **Esforço:** P · **Aprovação humana:** sim
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Aplicação da PR da E130. `kit_quote_requests` tem 0 linhas em produção, então a prova aqui é estrutural (coluna e função); a prova com uma linha real preenchida vem da jornada da E038. **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5528 (Suítes SQL no gate; ver E130.).
- **Escopo — fazer:**
  1. Registrar a aprovação do dono e fazer o merge da PR da E130.
  2. Guardar a definição atual de `create_kit_quote_transactional` fora do repositório.
  3. Disparar `db-apply-migration.yml` com a version nova (modo apply) e conferir o recibo.
  4. Conferir coluna e função em produção e que a RPC segue recusando payload inválido sem gravar.
- **Escopo — NÃO fazer:** Não aplicar por MCP, painel ou `supabase db push`; não usar repair-only; não preencher versão em registros antigos.
- **Arquivos/objetos esperados:** `supabase/migrations/<nova>_kit_quote_rule_version.sql` ⚠ confirmar; `supabase/MIGRATIONS_SYNC_LOG.md`; `.github/workflows/db-apply-migration.yml`; banco: public.kit_quote_requests, public.create_kit_quote_transactional, supabase_migrations.schema_migrations
- **Checklist de conclusão:**
  - [ ] Aprovação humana registrada (quem/quando).
  - [ ] Estado anterior/backup registrado: `SELECT pg_get_functiondef(p.oid) FROM pg_proc p WHERE p.proname = 'create_kit_quote_transactional';` guardado fora do repositório e `SELECT count(*) FROM public.kit_quote_requests;` anotado (25/12: 0).
  - [ ] PR mergeada na main (sha registrado).
  - [ ] Run de `db-apply-migration.yml` (version=<nova>) com conclusion=success (id registrado).
  - [ ] `SELECT count(*) FROM supabase_migrations.schema_migrations WHERE version = '<nova>';` → 1 e `grep -c <nova> supabase/MIGRATIONS_SYNC_LOG.md` → ≥ 1.
  - [ ] `SELECT count(*) FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'kit_quote_requests' AND column_name LIKE '%rule_version%';` → ≥ 1.
  - [ ] `SELECT count(*) FROM pg_proc p WHERE p.proname = 'create_kit_quote_transactional' AND pg_get_functiondef(p.oid) LIKE '%rule_version%';` → 1.
  - [ ] Deploy de produção confirmado (id/URL registrado).
  - [ ] Em produção, pela conta de teste: chamada da RPC com payload de teste sem itens → mesmo erro de validação de antes (sem erro 42703/42883) e `SELECT count(*) FROM public.kit_quote_requests;` inalterado.
  - [ ] Inventário atualizado: KIT-056 → resolvido (E131); KIT-048 → resolvido (E131).
- **Evidência a anexar:** Id do run, linha do ledger, recibo no SYNC LOG e as 2 consultas de estrutura.
- **Rollback:** Aplicar o bloco de rollback da migration pelo mesmo workflow (a coluna nula não quebra o front).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E132 — Contar quantos produtos ativos estão sem área de gravação cadastrada, por fornecedor

- **Rastreio:** ORC-032; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 6 · depois de: E002 · paralelizável com: E125 a E131, E133 a E147
- **Objetivo de negócio:** O dono recebe o número atual e a lista por fornecedor dos produtos em que o vendedor não consegue montar a personalização no orçamento.
- **Tipo:** verificacao · **Risco:** R0 · **Esforço:** P · **Aprovação humana:** não
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** ORC-032 (anexo A: parcial/dono; 4,3 mil produtos ativos sem área em 28/11). Em 25/12: public.print_area_techniques tem ~30,3 mil linhas (retrato stats.md:58), com product_id; o retrato não traz contagem por produto, então o número de 28/11 não foi remedido. O cadastro que falta é dado, e quem cadastra é decisão do dono (D73).
- **Escopo — fazer:**
  1. SQL só leitura: total de produtos ativos; total de ativos sem nenhuma linha em print_area_techniques; quebra por fornecedor (20 maiores). ⚠ confirmar na execução as colunas de 'ativo' e de fornecedor em products.
  2. Comparar com o número de 28/11 (4,3 mil) e registrar a variação.
  3. Entregar ao dono a lista por fornecedor para a decisão D73.
- **Escopo — NÃO fazer:** Nenhuma carga nem alteração de produto; não mudar tela.
- **Arquivos/objetos esperados:** nenhum arquivo do repositório (etapa somente leitura no banco ou em painel); banco: public.print_area_techniques, public.products
- **Checklist de conclusão:**
  - [ ] Evidência reconfirmada: resultado de `select count(*) from public.print_area_techniques` registrado (retrato: ~30,3 mil)
  - [ ] Total de produtos ativos e total de ativos sem área registrados (query e números)
  - [ ] Quebra por fornecedor (20 maiores) registrada
  - [ ] Variação contra 28/11 registrada
  - [ ] Resultado registrado no plano + decisão de fluxo (seguir para D73 / fechar item se o total sem área for 0)
  - [ ] Inventário atualizado: ORC-032 → parcial (E132); fecha com o resultado registrado nesta etapa
- **Evidência a anexar:** Queries e números no registro da etapa.
- **Rollback:** Nada a desfazer (somente leitura).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E133 — Fazer as contas de dinheiro do orçamento usarem um único arredondamento

- **Rastreio:** B-X-11, ORC-058, ORC-060; origem 11/10: A09:PC-046, A09:PC-041
- **Onda / ordem:** Onda 6 · depois de: E004 · paralelizável com: E125 a E132, E134 a E140, E142 a E147
- **Objetivo de negócio:** Tela, detalhe do item e pedido passam a arredondar valores do mesmo jeito; some a diferença de 1 centavo entre lugares.
- **Tipo:** codigo-front · **Risco:** R1 · **Esforço:** M · **Aprovação humana:** não
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** B-X-11 (anexo B l.338-341), ORC-058 e ORC-060 (anexo C l.234-235: parciais). Confirmado em 25/12: src/lib/money.ts (centavos; roundMoney, sumMoney) já é usado por 4 arquivos de produção (quoteMarkup.ts, quoteHelpers.ts, QuoteItemsTable.tsx, QuoteTotalsSummary.tsx), mas seguem 7 definições locais de round2 — src/logic/quotes/calculations.ts:15, src/services/orderService.ts:58, src/hooks/quotes/quoteHelpers.ts:18, src/lib/format.ts:44, src/lib/freight/units.ts:69, src/components/ui/currency-input.tsx:22 e LogoSizeControls.tsx:40 — e Math.round(x * 100) / 100 solto em src/components/quotes/QuoteItemDetailSheet.tsx:126, 130, 226, 271 e 274. docs/adr tem 0001–0010 + ADR-001 e nenhuma sobre dinheiro. A PR #5817 mexe em src/lib/format.ts. **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5817 (mexe em src/lib/format.ts (uma das 7 definições) e em QuoteBuilderProductSearch.tsx; por isso format.ts fica fora desta etapa). A #5817 substituiu a #5637 em 25/12. Estado conferido em 25/12: #5637 fechada sem merge.
- **Escopo — fazer:**
  1. Em calculations.ts, orderService.ts e quoteHelpers.ts, trocar o round2 local por roundMoney de @/lib/money, conferindo meio centavo nos testes existentes.
  2. Em QuoteItemDetailSheet.tsx, trocar os 5 arredondamentos manuais por roundMoney.
  3. Não tocar em format.ts (PR #5817), freight/units.ts (unidade física), currency-input.tsx (entrada) nem LogoSizeControls.tsx (medida); registrar na ADR por que ficam.
  4. ADR curta em docs/adr (próximo número livre): 'dinheiro em centavos por @/lib/money'.
  5. Teste-guarda que falha se surgir nova definição de round2 em src/logic/quotes, src/hooks/quotes, src/services ou src/components/quotes.
- **Escopo — NÃO fazer:** Não mudar o cálculo do banco (é E060); não alterar a formatação exibida; não refatorar componentes além da troca do arredondamento.
- **Arquivos/objetos esperados:** `src/lib/money.ts`; `src/logic/quotes/calculations.ts`; `src/services/orderService.ts`; `src/hooks/quotes/quoteHelpers.ts`; `src/components/quotes/QuoteItemDetailSheet.tsx`; `src/lib/format.ts`; `docs/adr/<próximo número>-dinheiro-em-centavos.md` ⚠ confirmar
- **Checklist de conclusão:**
  - [ ] `rg -n "const round2|function round2" src/logic/quotes src/hooks/quotes src/services/orderService.ts` → 0 ocorrências
  - [ ] `rg -n "Math\.round" src/components/quotes/QuoteItemDetailSheet.tsx` → 0 ocorrências
  - [ ] `rg -c "@/lib/money" src/logic/quotes/calculations.ts src/services/orderService.ts src/components/quotes/QuoteItemDetailSheet.tsx` → 1 ou mais em cada arquivo
  - [ ] `ls docs/adr | rg -i "dinheiro|money"` → 1 arquivo
  - [ ] Teste-guarda presente e aprovado (`npx vitest run <arquivo do teste>`)
  - [ ] `npx vitest run src/logic/quotes src/hooks/quotes src/services` verde
  - [ ] CI da PR verde (id do run registrado)
  - [ ] PR mergeada na main
  - [ ] Deploy de produção confirmado (id/URL registrado)
  - [ ] Em produção, em 1 orçamento com 3 ou mais itens: o total da tabela de itens e o total do resumo são iguais ao centavo (captura anexada, sem nome de cliente)
  - [ ] Inventário atualizado: B-X-11, ORC-058 e ORC-060 → resolvido (E133)
- **Evidência a anexar:** Link da PR, id do deploy, saídas do rg e do vitest, captura.
- **Rollback:** Reverter a PR.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E134 — Resolver os 5 testes P0 de edge que ainda são só título

- **Rastreio:** TST-014; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 6 · depois de: E004 · paralelizável com: E125 a E133, E136 a E147
- **Objetivo de negócio:** Fica provado, entre outros, que a limpeza de contas de teste só apaga conta de teste — pré-condição para ligar essa limpeza na produção.
- **Tipo:** codigo-front · **Risco:** R1 · **Esforço:** P · **Aprovação humana:** não
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Anexo A l.423 (TST-014): 'as falhas de edge seguem em parte só com título'. No HEAD, tests/p0/edge-functions-failing.test.ts tem 7 `it(` e 5 `it.todo`: :232 e :236 (crm-db-bridge, com motivo MANUAL/BLOQUEADO escrito), :275 (e2e-cleanup remove apenas usuários de teste), :278 (force-global-logout) e :281 (nenhuma edge vaza `error: unknown`) — os três últimos sem motivo. tests/p0/README.md está desatualizado (linhas 17, 21 e 43 ainda falam em `it.skip` e em ponte 'removida'). **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5560 (toca tests/p0/webhooks-resilience.test.ts).
- **Escopo — fazer:**
  1. Implementar :275, :278 e :281 contra os handlers reais, no padrão dos testes já ativos do arquivo (tests/p0/_mocks.ts).
  2. Para :232 e :236, manter como `it.todo` com o motivo, ou mover para a suíte Deno das edges se o runtime permitir; registrar a escolha.
  3. Atualizar tests/p0/README.md para a contagem real.
  4. Mergear com o job 'P0 — vitest' verde.
- **Escopo — NÃO fazer:** Não usar `it.skip`. Não criar CRM falso para 'provar' o fallback. Não tocar a edge e2e-cleanup (só testá-la).
- **Arquivos/objetos esperados:** `tests/p0/edge-functions-failing.test.ts`; `tests/p0/README.md`; `supabase/functions/e2e-cleanup/index.ts`
- **Checklist de conclusão:**
  - [ ] Reconfirmar no HEAD: `grep -cE '\bit\.todo\(' tests/p0/edge-functions-failing.test.ts` → se ≤ 2, fechar como 'resolvido por terceiros'.
  - [ ] `grep -cE '\bit\.todo\(' tests/p0/edge-functions-failing.test.ts` → ≤ 2, e cada restante com o motivo na mesma chamada.
  - [ ] `grep -rcE '\b(it|describe)\.skip\(' tests/p0` → 0 em todos os arquivos.
  - [ ] `TZ=America/Sao_Paulo npx vitest run tests/p0` → 0 failed (contagem registrada).
  - [ ] `grep -c 'it.skip' tests/p0/README.md` → 0.
  - [ ] Job 'P0 — vitest (edge, RLS, webhooks)' do p0-suites = success no head da PR (id registrado).
  - [ ] PR mergeada na main.
  - [ ] Deploy de produção confirmado ou registrado como ignorado pelo porteiro (id do deployment).
  - [ ] Inventário atualizado: TST-014 → resolvido (E134)
- **Evidência a anexar:** Link da PR, saída do vitest e id do job.
- **Rollback:** Reverter o commit de teste.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E135 — Escrever os testes de edge function que ainda estão como 'a fazer'

- **Rastreio:** EDG-010; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 6 · depois de: E004 · paralelizável com: E125 a E133, E136 a E147
- **Objetivo de negócio:** Regressão em limpeza de dados de teste, logout global e vazamento de erro interno deixa de passar na CI sem ninguém ver.
- **Tipo:** codigo-edge · **Risco:** R1 · **Esforço:** M · **Aprovação humana:** não
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Anexo A l.219 (parcial; evidência omitida). No HEAD: tests/p0/edge-functions-failing.test.ts tem 7 it() ativos, 0 it.skip e 5 it.todo — :232 e :236 (crm-db-bridge, marcados no próprio texto como MANUAL/BLOQUEADO), :275 (e2e-cleanup), :278 (force-global-logout) e :281 (nenhuma edge vaza 'error: unknown'); tests/edge-functions/catalog-integration.test.ts:8-9 tem 2 it.todo (categories-api, product-webhook). tests/p0/README.md:17 ainda conta '4 it.skip + 3 it.todo'.
- **Escopo — fazer:**
  1. Reconfirmar a contagem com grep.
  2. Escrever os três casos automatizáveis de edge-functions-failing.test.ts (:275, :278, :281) chamando o handler real, no padrão dos casos de full-op-diagnostics do mesmo arquivo.
  3. Escrever os dois casos de catalog-integration.test.ts (:8-9) com entradas inválidas e status esperado.
  4. Para os dois de crm-db-bridge (:232, :236): manter it.todo com o roteiro manual escrito no arquivo, e registrar no inventário que dependem de ambiente externo.
  5. Atualizar a linha do arquivo em tests/p0/README.md.
- **Escopo — NÃO fazer:** Não alterar o código das edges para o teste passar (bug achado vira 'Próximos passos'). Não chamar produção. Não desmarcar it.todo sem asserção real.
- **Arquivos/objetos esperados:** `tests/p0/edge-functions-failing.test.ts`; `tests/edge-functions/catalog-integration.test.ts`; `tests/p0/README.md`
- **Checklist de conclusão:**
  - [ ] Reconfirmar: grep -c 'it.todo' tests/p0/edge-functions-failing.test.ts → 5 e grep -c 'it.todo' tests/edge-functions/catalog-integration.test.ts → 2 (se menor, ajustar o escopo ao que resta)
  - [ ] grep -c 'it.todo' tests/p0/edge-functions-failing.test.ts → 2 (só os dois de crm-db-bridge) e grep -c 'it.todo' tests/edge-functions/catalog-integration.test.ts → 0
  - [ ] npx vitest run tests/p0/edge-functions-failing.test.ts tests/edge-functions/catalog-integration.test.ts → 0 falhas, com os 5 casos novos listados como passed
  - [ ] npm run lint e npm run qa:typecheck sem erro novo nos arquivos tocados
  - [ ] PR mergeada na main
  - [ ] Deploy de produção confirmado (id/URL registrado) do commit do merge
  - [ ] Run de deploy-gates.yml do merge com 'Gate 2' (testes unitários) = success incluindo os dois arquivos
  - [ ] Inventário atualizado: EDG-010 → resolvido (E135), com a nota dos 2 casos manuais de crm-db-bridge
- **Evidência a anexar:** Link da PR e saída do vitest dos dois arquivos.
- **Rollback:** git revert do squash (só testes).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E136 — Escrever a migration da tabela de hosts liberados para destino de webhook, com rollback

- **Rastreio:** EDG-011, B-EDG-02; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 6 · depois de: E004 · paralelizável com: E125 a E135, E140 a E147
- **Objetivo de negócio:** Hoje o aviso automático para sistemas de fora (n8n, Zapier, Bitrix, cliente) é recusado sempre, e só um deploy de código libera um endereço. A tabela é o lugar onde o admin vai registrar os endereços liberados.
- **Tipo:** banco-migration · **Risco:** R3 · **Esforço:** P · **Aprovação humana:** sim
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Anexo A l.220 e anexo B l.152-154 têm a evidência omitida; a descrição pública do mesmo defeito está em docs/pendencias/_p1-revalidado-2026-12-02.md:1556-1563 e é a única fonte usada aqui: o webhook-dispatcher valida o destino com a lista fixa de CDNs de imagem de fornecedor, e a correção proposta é uma tabela public.webhook_allowed_hosts (host, criado_por, motivo) com RLS para admin. No HEAD cdadf5b6a: supabase/functions/webhook-dispatcher/index.ts:24, :174 e :350 seguem usando validateExternalUrl de _shared/url-allowlist.ts (listas fixas em :26 e :45). No retrato do banco (25/12 05:30Z) não existe tabela com esse nome; as tabelas de webhook de saída são public.outbound_webhooks, public.webhook_deliveries e public.webhook_outbox. Padrão de RLS a copiar: policies.md:613 ('Admins manage outbound_webhooks', ALL, is_admin((select auth.uid()))). Convenções do repo: supabase/MIGRATIONS_README.md (nome YYYYMMDDHHMMSS_descricao.sql) e supabase/rollbacks/<versão>_rollback.sql. Esta etapa só escreve os arquivos; a aplicação é a etapa seguinte.
- **Escopo — fazer:**
  1. Reconfirmar que a tabela não existe no banco nem em supabase/migrations.
  2. Criar supabase/migrations/<timestamp UTC>_webhook_allowed_hosts.sql: tabela public.webhook_allowed_hosts com id, host, motivo, criado_por e created_at; host em minúsculas e único; CHECK que só aceita nome de domínio (sem esquema, caminho, porta, curinga nem IP literal); RLS ligada; uma policy para admin no mesmo padrão de public.outbound_webhooks; REVOKE ALL para anon; COMMENT na tabela dizendo para que serve.
  3. Criar supabase/rollbacks/<mesma versão>_rollback.sql com o DROP da policy e da tabela.
  4. Rodar os checks de contrato de migration do repositório e pedir o dry-run ao revisor.
  5. Abrir a PR e deixá-la aberta para aprovação do dono (R3).
- **Escopo — NÃO fazer:** Não aplicar no banco (MCP, painel e 'supabase db push' são proibidos; a aplicação é a próxima etapa, pelo workflow). Não inserir host nenhum na migration: a tabela nasce vazia e o comportamento em produção não muda. Não dar acesso a anon. Não alterar public.outbound_webhooks.
- **Arquivos/objetos esperados:** `supabase/migrations/<timestamp>_webhook_allowed_hosts.sql` ⚠ confirmar; `supabase/rollbacks/<timestamp>_rollback.sql` ⚠ confirmar; banco: public.webhook_allowed_hosts (tabela nova), policy de admin em public.webhook_allowed_hosts (nova), public.is_admin(uuid) (existente, só referenciada)
- **Checklist de conclusão:**
  - [ ] Reconfirmar: SQL somente leitura select to_regclass('public.webhook_allowed_hosts') → NULL e rg -l 'webhook_allowed_hosts' supabase/migrations → 0 arquivos (se já existir, fechar como 'resolvido por terceiros' com o nome da migration)
  - [ ] node scripts/check-migration-filename-contract.mjs → exit 0
  - [ ] rg -c 'enable row level security' no arquivo da migration → 1; rg -ci 'revoke all .* from anon' → 1; rg -ci 'insert into' → 0
  - [ ] ls supabase/rollbacks/<timestamp>_rollback.sql → 1 arquivo, com 'drop table if exists public.webhook_allowed_hosts'
  - [ ] Run de migration-dry-run.yml disparado pelo revisor para o arquivo = success (id registrado) ⚠ confirmar na execução se o dry-run aceita arquivo de supabase/migrations ou só de qa/migrations-draft/
  - [ ] Aprovação humana registrada (quem/quando) na PR
  - [ ] PR mergeada na main
  - [ ] Resultado registrado no plano: versão da migration anotada como 'mergeada, não aplicada' → seguir para E137
  - [ ] Inventário atualizado: EDG-011, B-EDG-02 → parcial (E136); o fechamento depende de E137, E138, E139
- **Evidência a anexar:** Link da PR, versão (timestamp) da migration e id do run de dry-run.
- **Rollback:** git revert do squash (a migration ainda não foi aplicada; nada a desfazer no banco).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E137 — Aplicar em produção a migration da tabela de hosts liberados, pelo workflow, com recibo

- **Rastreio:** EDG-011, B-EDG-02; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 6 · depois de: E016, E136 · paralelizável com: E125 a E130, E132 a E135, E140 a E144, E146
- **Objetivo de negócio:** A tabela passa a existir em produção, vazia e fechada para quem não é admin; sem isso a função de envio e a tela das etapas seguintes não têm onde ler.
- **Tipo:** banco-aplicacao · **Risco:** R3 · **Esforço:** P · **Aprovação humana:** sim
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Único caminho permitido para DDL em produção (doufsxqlfjyuvxuezpln): .github/workflows/db-apply-migration.yml, workflow_dispatch com os inputs version e approved_by (obrigatórios) e mode=apply; o próprio workflow faz preflight somente leitura, aplica, grava a versão em supabase_migrations.schema_migrations, faz post-check e abre a PR de recibo em supabase/MIGRATIONS_SYNC_LOG.md (job '4. Recibo', l.332-416). O cabeçalho do workflow (l.8-12) registra que o gate de environment foi removido em 14/11 por decisão do dono; por isso a aprovação desta etapa é a da PR da migration e vai escrita no input approved_by.
- **Escopo — fazer:**
  1. Reconfirmar que a versão ainda não está no ledger de produção.
  2. Registrar o estado anterior (tabela inexistente).
  3. Disparar db-apply-migration.yml com version=<timestamp da E136>, approved_by=<quem aprovou a PR> e mode=apply.
  4. Conferir por SQL somente leitura: versão no ledger, RLS ligada, policy presente, tabela vazia, anon sem privilégio.
  5. Conferir que a PR de recibo em MIGRATIONS_SYNC_LOG.md entrou.
- **Escopo — NÃO fazer:** Não aplicar por MCP, painel ou CLI. Não usar mode=repair-only. Não inserir linha na tabela. Não disparar com outro run de DDL em andamento (o grupo db-ddl-serial já serializa; não cancelar run alheio).
- **Arquivos/objetos esperados:** `.github/workflows/db-apply-migration.yml`; `supabase/MIGRATIONS_SYNC_LOG.md`; banco: public.webhook_allowed_hosts, supabase_migrations.schema_migrations (linha da versão)
- **Checklist de conclusão:**
  - [ ] Reconfirmar: select count(*) from supabase_migrations.schema_migrations where version = '<timestamp>' → 0 (se 1, fechar como já aplicada, citando o recibo)
  - [ ] Aprovação humana registrada (quem/quando) — o mesmo nome vai no input approved_by
  - [ ] Estado anterior registrado: select to_regclass('public.webhook_allowed_hosts') → NULL antes do run
  - [ ] Run de db-apply-migration.yml (version=<timestamp>, mode=apply) = success em todos os jobs (id registrado)
  - [ ] select count(*) from supabase_migrations.schema_migrations where version = '<timestamp>' → 1
  - [ ] select relrowsecurity from pg_class where oid = 'public.webhook_allowed_hosts'::regclass → true; select count(*) from pg_policies where schemaname='public' and tablename='webhook_allowed_hosts' → 1 ou mais
  - [ ] select has_table_privilege('anon','public.webhook_allowed_hosts','select') → false; select count(*) from public.webhook_allowed_hosts → 0
  - [ ] PR de recibo em supabase/MIGRATIONS_SYNC_LOG.md mergeada (nº registrado)
  - [ ] Resultado registrado no plano: tabela em produção, vazia → seguir para E138
  - [ ] Inventário atualizado: EDG-011, B-EDG-02 → parcial (E137); o fechamento depende de E138, E139
- **Evidência a anexar:** Id do run de db-apply-migration.yml, nº da PR de recibo e saída das quatro consultas.
- **Rollback:** Aplicar supabase/rollbacks/<timestamp>_rollback.sql pelo caminho de rollback previsto em docs/db/POLITICA_DDL.md, com aprovação do dono (⚠ confirmar na execução qual é o caminho); a tabela está vazia, não há dado a perder.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E138 — webhook-dispatcher aceita destino liberado pelo admin na tabela e mantém o bloqueio de endereço interno

- **Rastreio:** EDG-011, B-EDG-02; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 6 · depois de: E014, E137 · paralelizável com: E125 a E135, E140 a E143, E145 a E147
- **Objetivo de negócio:** O envio de aviso para sistemas de fora passa a obedecer à lista que o admin controla, em vez de uma lista fixa no código que só serve para imagens de fornecedor.
- **Tipo:** codigo-edge · **Risco:** R2 · **Esforço:** M · **Aprovação humana:** sim
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Fonte pública: docs/pendencias/_p1-revalidado-2026-12-02.md:1556-1563 (correção proposta: função em supabase/functions/_shared/ que una a tabela às regras de IP privado de url-allowlist.ts e substitua validateExternalUrl nos dois pontos de uso do dispatcher; teste com host fora da lista como evidência). O catálogo (edge-functions.md l.28) pede também 'deploy com recibo via workflow oficial'. No HEAD: webhook-dispatcher/index.ts:24 (import), :174 (modo teste) e :350 (envio real); _shared/url-allowlist.ts exporta ALLOWED_HOSTS (:26), ALLOWED_HOST_SUFFIXES (:45) e validateExternalUrl (:91), mas as duas funções de IP privado (:54 e :71) não são exportadas; só 1 index.ts de edge importa url-allowlist.ts diretamente (o próprio dispatcher). Testes existentes: tests/p0/webhook-dispatcher-allowlist.test.ts e tests/p0/webhook-dispatcher-timeout.test.ts. Em 25/12 nenhuma das 97 PRs abertas toca esses arquivos. A rotina 635 (webhook-outbox-processor, a cada 2 min) chama esta função por net.http_post, então erro de publicação aparece em public.webhook_outbox.error_message. **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5607 (muda a concorrência de deploy-edge-functions.yml; se entrar antes, conferir o comportamento do dispatch).
- **Escopo — fazer:**
  1. Reconfirmar os três usos de validateExternalUrl no dispatcher.
  2. Criar em supabase/functions/_shared/ uma função de validação de destino de webhook (nome a definir na PR) que: exige https, aplica as mesmas regras de IP privado/reservado de url-allowlist.ts a todo destino, e aceita o host se ele estiver em public.webhook_allowed_hosts (comparação exata, minúsculas) ou se já era aceito hoje.
  3. Ler a tabela com o cliente de serviço que a função já usa, com cache curto em memória (até 60 s); se a leitura falhar, recusar o destino.
  4. Trocar as duas chamadas (:174 e :350) pela função nova, mantendo o registro 'allowlist_blocked' em webhook_deliveries e o log atual.
  5. Estender tests/p0/webhook-dispatcher-allowlist.test.ts com: host fora da lista recusado, host da tabela aceito, IP privado recusado mesmo se listado, falha de leitura da tabela recusa.
  6. Se for preciso exportar algo de url-allowlist.ts, listar as edges que importam o arquivo e publicá-las no mesmo dispatch, para não criar divergência no drift-check.
  7. Publicar pelo workflow deploy-edge-functions.yml, com aprovação, e conferir o recibo.
- **Escopo — NÃO fazer:** Não afrouxar nenhuma regra de IP privado/reservado. Não aceitar curinga nem sufixo vindo da tabela. Não inserir host na tabela por SQL. Não reativar o endpoint de webhook que está desativado de propósito. Não publicar por MCP, CLI ou painel. Não decidir aqui se os CDNs de catálogo saem da lista de destino (registrar em 'Próximos passos').
- **Arquivos/objetos esperados:** `supabase/functions/webhook-dispatcher/index.ts`; `supabase/functions/_shared/url-allowlist.ts`; `supabase/functions/_shared/<validação de destino de webhook>.ts` ⚠ confirmar; `tests/p0/webhook-dispatcher-allowlist.test.ts`; `.github/workflows/deploy-edge-functions.yml`; banco: public.webhook_allowed_hosts (leitura), public.webhook_deliveries (escrita já existente: allowlist_blocked), public.webhook_outbox (só conferência), cron.job 635 webhook-outbox-processor (só conferência)
- **Checklist de conclusão:**
  - [ ] Reconfirmar: rg -n 'validateExternalUrl' supabase/functions/webhook-dispatcher/index.ts → 3 linhas (:24, :174, :350); se o dispatcher já ler a tabela, fechar como 'resolvido por terceiros' com o commit
  - [ ] rg -n 'webhook_allowed_hosts' supabase/functions/_shared supabase/functions/webhook-dispatcher → 1 ocorrência ou mais; rg -n 'validateExternalUrl\(' supabase/functions/webhook-dispatcher/index.ts → 0 ocorrências
  - [ ] npx vitest run tests/p0/webhook-dispatcher-allowlist.test.ts tests/p0/webhook-dispatcher-timeout.test.ts → 0 falhas, com os 4 casos novos listados como passed
  - [ ] Run de deploy-gates.yml da PR = success
  - [ ] PR mergeada na main
  - [ ] Deploy de produção confirmado (id/URL registrado) do commit do merge
  - [ ] Aprovação humana registrada (quem/quando) no environment production do run de deploy da edge
  - [ ] Run de deploy-edge-functions.yml = success (id registrado) e PR de recibo (E66) com a linha de webhook-dispatcher
  - [ ] Run seguinte de edge-functions-drift-check.yml sem divergência para webhook-dispatcher (id registrado)
  - [ ] Comportamento em produção: select status, count(*) from cron.job_run_details where jobid = 635 and start_time > '<hora do deploy>' group by 1 → só 'succeeded' nas 3 primeiras execuções; select count(*) from public.webhook_outbox where error_message is not null and updated_at > '<hora do deploy>' → 0; select count(*) from public.webhook_allowed_hosts → 0 (nenhum destino novo liberado por esta etapa)
  - [ ] Resultado registrado no plano: função publicada lendo a tabela → seguir para E139
  - [ ] Inventário atualizado: EDG-011, B-EDG-02 → parcial (E138); o fechamento depende de E139
- **Evidência a anexar:** Link da PR, saída do vitest, id do run de deploy, nº da PR de recibo e quem aprovou.
- **Rollback:** git revert do squash e republicar webhook-dispatcher pelo mesmo workflow (com aprovação). A tabela pode ficar: sem a função lendo, ela não tem efeito.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E139 — Tela /admin/conexoes: admin libera e remove host de destino de webhook

- **Rastreio:** EDG-011, B-EDG-02; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 6 · depois de: E138 · paralelizável com: E125 a E135, E140 a E147
- **Objetivo de negócio:** O admin libera sozinho o endereço do n8n, do Bitrix ou do cliente, e quando o 'teste de conexão' é recusado a tela diz o motivo e onde liberar — hoje ele vê uma falha sem explicação.
- **Tipo:** codigo-front · **Risco:** R1 · **Esforço:** M · **Aprovação humana:** não
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Fonte pública: docs/pendencias/_p1-revalidado-2026-12-02.md:1556-1563 ('uma tela/seção em /admin/conexoes para o admin liberar host'; risco descrito: 'o teste de conexão falha e ele não sabe por quê'). No HEAD: a aba de webhooks é src/components/admin/connections/WebhooksTab.tsx (436 linhas; lê public.outbound_webhooks em :63 e grava em :85), hospedada por src/pages/admin/AdminConexoesPage.tsx (407 linhas). Não há nenhuma ocorrência de 'webhook_allowed_hosts' em src/. Os tipos do banco ficam em src/integrations/supabase/types.ts. As PRs abertas #5787 e #5764 tocam AdminConexoesPage.tsx. **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5787 (toca src/pages/admin/AdminConexoesPage.tsx, que hospeda a aba); #5764 (toca src/pages/admin/AdminConexoesPage.tsx, que hospeda a aba).
- **Escopo — fazer:**
  1. Reconfirmar que a tela ainda não tem a seção.
  2. Em WebhooksTab.tsx, criar a seção 'Destinos liberados': lista de public.webhook_allowed_hosts com host, motivo, quem liberou e quando; formulário para liberar (host + motivo obrigatório) e botão para remover, com confirmação.
  3. Validar o host na tela com a mesma regra da tabela (só nome de domínio) e mostrar o erro do banco em português quando a gravação for recusada.
  4. Quando o teste de conexão ou a entrega voltar 'allowlist_blocked', mostrar 'Destino não liberado' com atalho para a seção.
  5. Atualizar os tipos em src/integrations/supabase/types.ts pelo caminho usado no repositório (⚠ confirmar na execução se é gerado ou editado à mão).
  6. Teste de componente cobrindo listar, liberar, remover e a mensagem de bloqueio.
- **Escopo — NÃO fazer:** Não liberar nenhum host por padrão. Não mostrar a seção para quem não é admin. Não mudar o cadastro de webhook existente nem o desenho geral da página. Não chamar produção nos testes.
- **Arquivos/objetos esperados:** `src/components/admin/connections/WebhooksTab.tsx`; `src/pages/admin/AdminConexoesPage.tsx`; `src/integrations/supabase/types.ts`; `src/components/admin/connections/__tests__/<teste da seção>.test.tsx` ⚠ confirmar; banco: public.webhook_allowed_hosts (leitura e escrita pelo admin, via RLS), public.webhook_deliveries (leitura para a prova)
- **Checklist de conclusão:**
  - [ ] Reconfirmar: rg -n 'webhook_allowed_hosts' src → 0 ocorrências (se a seção já existir, fechar como 'resolvido por terceiros' com o commit)
  - [ ] rg -n 'webhook_allowed_hosts' src/components/admin/connections → 1 ocorrência ou mais
  - [ ] npx vitest run <arquivo de teste da seção> → 0 falhas (4 casos: listar, liberar, remover, mensagem de bloqueio)
  - [ ] npm run lint e npm run qa:typecheck sem erro novo nos arquivos tocados
  - [ ] PR mergeada na main
  - [ ] Deploy de produção confirmado (id/URL registrado) do commit do merge
  - [ ] Comportamento em produção, feito pelo dono ou por usuário admin de teste em https://www.promogifts.com.br/admin/conexoes: com um destino de teste indicado pelo dono, o teste de conexão antes de liberar mostra 'Destino não liberado' e, depois de liberar, entrega com sucesso
  - [ ] Prova por SQL somente leitura: select success, status_code, error_message from public.webhook_deliveries order by created_at desc limit 2 → 1 linha com success=true e 1 linha com error_message contendo 'allowlist_blocked' (ids e horários registrados)
  - [ ] Inventário atualizado: EDG-011, B-EDG-02 → resolvido (E139)
- **Evidência a anexar:** Link da PR, id do deploy, captura da seção e as duas linhas de webhook_deliveries.
- **Rollback:** git revert do squash (a tela some; a tabela e a função continuam valendo, e os hosts já liberados seguem liberados até serem removidos).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E140 — Verificar se o armazenamento atual de mockups, orçamentos e Magic Up já entrega o que as 3 pastas privadas do plano prometiam

- **Rastreio:** BD-029, BD-059; origem 11/10: A05:MK-092
- **Onda / ordem:** Onda 6 · depois de: E002 · paralelizável com: E125 a E139, E141 a E147
- **Objetivo de negócio:** O dono decide com fato se ainda vale construir as 3 pastas privadas por vendedor ou se o que existe já protege os arquivos.
- **Tipo:** verificacao · **Risco:** R0 · **Esforço:** P · **Aprovação humana:** não
- **Decisão pendente:** D22
- **Contexto mínimo:** Anexo A l.109 e l.130 (BD-029, BD-059): evidência omitida (segurança); CSV de 14/12 marca 'VERIFICAR'. O plano (docs/PLANO_MOCKUP_50_ETAPAS_ADENDO_CODEX.md:110-124) previa 3 buckets privados novos e um helper de coordenador. Em 25/12 (storage.md do retrato): 11 buckets, todos privados; nenhum dos 3 novos existe; o helper is_coord_or_above existe (functions.md). Esta etapa só mede; construir ou declarar superado é a decisão D22, e a comparação com o que o anexo privado descreve fica para quem tiver o anexo. **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5751 (arte de personalização legível só pelo dono (20261221140000) — mesmo terreno de storage); #5747 (mesma migration da #5751, com edge function).
- **Escopo — fazer:**
  1. Listar os buckets, se são públicos e as policies de storage.objects de cada um.
  2. Para cada tipo de arquivo do plano (mockup gerado, PDF/arte de orçamento, imagem do Magic Up), registrar onde ele é gravado hoje (bucket e caminho, ou coluna de tabela) lendo o código que grava.
  3. Para cada tipo, responder sim/não: outro vendedor consegue ler? o coordenador consegue? (pelas policies, sem testar com dado real).
  4. Entregar a tabela ao dono como insumo de D22.
- **Escopo — NÃO fazer:** Não criar bucket nem policy; não mover arquivo; não registrar no repositório público caminho ou policy que exponha falha — só o resumo sim/não.
- **Arquivos/objetos esperados:** `docs/PLANO_MOCKUP_50_ETAPAS_ADENDO_CODEX.md`; banco: storage.buckets, storage.objects (policies), função is_coord_or_above
- **Checklist de conclusão:**
  - [ ] Reconfirmar a evidência: `select id, public from storage.buckets order by id` → lista registrada (retrato de 25/12: 11 buckets, 0 públicos, nenhum dos 3 do plano)
  - [ ] `select policyname, cmd, roles from pg_policies where schemaname='storage' and tablename='objects'` → saída registrada
  - [ ] Tabela com 3 linhas (mockup, orçamento, Magic Up) × onde é gravado × lê outro vendedor (sim/não) × lê coordenador (sim/não) → 0 células vazias
  - [ ] Resultado registrado no plano + decisão de fluxo (levar a D22: declarar superado → fechar BD-029 e BD-059 com PR de documentação / construir → etapas novas fora desta cota)
  - [ ] Inventário atualizado: BD-029, BD-059 → parcial (E140); fecha com o resultado registrado nesta etapa
- **Evidência a anexar:** Saída das queries e tabela de 3 linhas no plano.
- **Rollback:** Não se aplica (somente leitura).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E141 — Deixar o teto de 50% de acréscimo em um único lugar do código

- **Rastreio:** ORC-033; origem 11/10: A09:PC-040
- **Onda / ordem:** Onda 6 · depois de: E133 · paralelizável com: E125 a E132, E134 a E140, E142 a E147
- **Objetivo de negócio:** Se um dia o teto de acréscimo mudar, muda em um lugar só — hoje são três no front e um no banco, com risco de ficarem diferentes.
- **Tipo:** codigo-front · **Risco:** R1 · **Esforço:** P · **Aprovação humana:** não
- **Decisão pendente:** D38
- **Contexto mínimo:** ORC-033 (anexo A: parcial/decisao). Confirmado em 25/12: o 50 está repetido em src/hooks/quotes/quoteMarkup.ts:20, src/hooks/quotes/quoteHelpers.ts:15 (MARKUP_MAX_PERCENT = 50) e src/components/quotes/NegotiationMarkupCard.tsx:42 (MAX_MARKUP = 50); no banco, LEAST(50, …) em fn_quotes_recalc_subtotal_from_items (retrato). Esta etapa executa o caminho seguro da decisão D38 (opção A: um só lugar, valor mantido) e por isso não fica bloqueada; se o dono escolher teto configurável (B), abre-se etapa nova de banco.
- **Escopo — fazer:**
  1. Manter MARKUP_MAX_PERCENT exportado de quoteHelpers.ts como a única definição e importá-lo em quoteMarkup.ts e NegotiationMarkupCard.tsx, apagando os outros dois literais.
  2. Comentário de 1 linha na constante apontando que o banco espelha o mesmo teto em fn_quotes_recalc_subtotal_from_items.
  3. Teste: a constante vale 50 e o cartão de negociação limita 60 a 50.
- **Escopo — NÃO fazer:** Não mudar o valor; não tocar a função do banco; não criar configuração nova.
- **Arquivos/objetos esperados:** `src/hooks/quotes/quoteHelpers.ts`; `src/hooks/quotes/quoteMarkup.ts`; `src/components/quotes/NegotiationMarkupCard.tsx`; banco: função public.fn_quotes_recalc_subtotal_from_items (só referência; não muda)
- **Checklist de conclusão:**
  - [ ] `rg -n "MAX_MARKUP = 50" src/components/quotes/NegotiationMarkupCard.tsx` → 0 ocorrências
  - [ ] `rg -n "MARKUP_MAX_PERCENT" src/hooks/quotes src/components/quotes` → 1 definição (em quoteHelpers.ts) e 2 ou mais importações
  - [ ] Teste novo aprovado (`npx vitest run <arquivo do teste>`)
  - [ ] CI da PR verde (id do run registrado)
  - [ ] PR mergeada na main
  - [ ] Deploy de produção confirmado (id/URL registrado)
  - [ ] Em produção, no cartão de negociação de 1 orçamento em rascunho, digitar 60 no acréscimo mostra o limite de 50 (captura; sem salvar)
  - [ ] Inventário atualizado: ORC-033 → resolvido (E141) na opção A; mantido aberto se a decisão for B
- **Evidência a anexar:** Link da PR, id do deploy, saídas do rg, captura.
- **Rollback:** Reverter a PR.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E142 — Escrever o pós-mortem das quedas da loja de 17, 22 e 24–25/12 com a causa confirmada

- **Rastreio:** INF-011, INF-002; origem 11/10: A11:AQ-009, A11:AQ-008
- **Onda / ordem:** Onda 6 · depois de: E043 · paralelizável com: E125 a E141, E143 a E147
- **Objetivo de negócio:** Fica registrado por que a loja caiu três vezes em dezembro e o que foi feito para não repetir; o alerta de queda deixa de ser ignorado.
- **Tipo:** docs · **Risco:** R0 · **Esforço:** P · **Aprovação humana:** não
- **Decisão pendente:** D17
- **Contexto mínimo:** Anexo A l.258: monitor ativo, sem pós-mortem. A issue #1862 foi fechada em 07/12 com um comentário de encerramento; depois vieram #5562, #5563, #5566 (17/12), #5653 (22/12) e #5778 (24–25/12), todas fechadas sozinhas pelo monitor. docs/postmortems tem só os de 02/12 e 11/12. A causa das três janelas depende do que o dono vir no painel da Vercel (D17); sem isso o documento sai com 'causa não confirmada'.
- **Escopo — fazer:**
  1. Usar as tabelas de E043 (janelas, probes, deploys BLOCKED).
  2. Escrever docs/postmortems/POSTMORTEM_2026-12-25_SITE_503_VERCEL.md a partir de docs/postmortems/_TEMPLATE.md: linha do tempo em UTC, impacto (horas fora do ar), causa confirmada pelo dono, o que falhou no aviso, ações com dono e prazo.
  3. Referenciar as cinco issues e fechar a pendência de causa-raiz de INF-011.
- **Escopo — NÃO fazer:** Não afirmar causa que o painel não confirmou. Não colar token, id de conta de cobrança nem dado de cliente (repositório público). Não reabrir issues.
- **Arquivos/objetos esperados:** `docs/postmortems/_TEMPLATE.md`; `docs/postmortems/POSTMORTEM_2026-12-25_SITE_503_VERCEL.md` ⚠ confirmar
- **Checklist de conclusão:**
  - [ ] Arquivo docs/postmortems/POSTMORTEM_2026-12-25_SITE_503_VERCEL.md existe com as seções do _TEMPLATE.md preenchidas
  - [ ] As três janelas aparecem com início e fim em UTC e com os ids de run do uptime-monitor.yml
  - [ ] A seção de causa cita a resposta do dono a D17 (data e resumo) ou traz 'causa não confirmada' de forma explícita
  - [ ] grep -c '#5562\|#5563\|#5566\|#5653\|#5778' no arquivo ≥ 5
  - [ ] PR mergeada na main
  - [ ] Inventário atualizado: INF-011 → resolvido (E142)
- **Evidência a anexar:** Link da PR e caminho do arquivo.
- **Rollback:** git revert do squash (só documentação).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E143 — Remedir o teste de tela do estoque depois de corrigida a credencial de administrador e consertar o que sobrar

- **Rastreio:** B-TST-06, B-TST-08, CI-016; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 6 · depois de: E022 · paralelizável com: E125 a E142, E144 a E147
- **Objetivo de negócio:** O painel de estoque e o horizonte de ruptura voltam a ter um teste diário que significa alguma coisa.
- **Tipo:** codigo-front · **Risco:** R1 · **Esforço:** M · **Aprovação humana:** não
- **Decisão pendente:** D40
- **Contexto mínimo:** Anexo B l.271-284: e2e-stock.yml religado em 29/11 e vermelho todo dia. Run 51724873113 (25/12): rupture-horizon = success; filter e dashboard = failure; future-stock = cancelled. Causas lidas no log: (1) `loginAs(page, 'admin')` (e2e/routes/app/stock-filter-switching.spec.ts:15) → `POST auth/v1/token -> 400` e timeout em e2e/helpers/auth.ts:155; (2) 'Sincronizando estoque' visível por mais de 60 s; (3) no dashboard, 'apenas 2 frames durante o scroll … possível jank' em 6 viewports. A causa (1) é credencial (ação do dono); a (2) pode ser o estado real da sincronização de estoque — ⚠ confirmar na execução. **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5636 (altera e2e/helpers/auth.ts (retry de login)); #5741 (altera e2e/helpers/auth.ts).
- **Escopo — fazer:**
  1. Com a credencial de administrador corrigida, ler o run agendado seguinte e refazer a lista de falhas.
  2. Para 'Sincronizando estoque': medir na produção quanto tempo a tela /estoque leva para sair do estado; se passar de 60 s de forma estável, registrar o defeito para o grupo de estoque em vez de aumentar a espera.
  3. Para o teste de frames: decidir com medição se é limite irreal para runner compartilhado ou travamento real da tela; ajustar só com o número registrado.
  4. Corrigir as specs e mergear com um dispatch verde do workflow.
- **Escopo — NÃO fazer:** Não mudar o agendamento do workflow. Não trocar falha por skip. Não usar outra conta no lugar da de administrador.
- **Arquivos/objetos esperados:** `.github/workflows/e2e-stock.yml`; `e2e/routes/app/stock-filter-switching.spec.ts`; `e2e/helpers/auth.ts`
- **Checklist de conclusão:**
  - [ ] Reconfirmar: `gh api 'repos/adm01-debug/Promo_Gifts_V4/actions/workflows/e2e-stock.yml/runs?event=schedule&per_page=1' --jq '.workflow_runs[0].conclusion'` → se `success`, fechar como 'resolvido por terceiros'.
  - [ ] No log do run agendado usado como base: `grep -c 'auth/v1/token -> 400'` → 0 (credencial corrigida).
  - [ ] Medição de /estoque registrada (segundos até sair de 'Sincronizando estoque') e destino do achado decidido.
  - [ ] Run por dispatch do 'E2E Stock — Matrix (E80)' na branch: os 4 jobs = success (id registrado).
  - [ ] PR mergeada na main.
  - [ ] Deploy de produção confirmado (id/URL registrado).
  - [ ] 3 runs agendados seguidos do e2e-stock com `conclusion: success` (ids registrados).
  - [ ] Inventário atualizado: B-TST-06 → resolvido (E143)
  - [ ] Inventário atualizado: B-TST-08 → resolvido (E143)
  - [ ] Inventário atualizado: CI-016 → resolvido (E143)
- **Evidência a anexar:** Link da PR, ids dos runs e a medição.
- **Rollback:** Reverter o commit das specs.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E144 — Ligar a cotação real de frete por CEP depois da escolha do provedor

- **Rastreio:** EST-007; origem 11/10: A01:RP-013, A03:KM2-138, A04:KMX-044, A04:KMM-067, A04:KMC-085
- **Onda / ordem:** Onda 6 · depois de: E014 · paralelizável com: E125 a E137, E139 a E143, E145 a E147
- **Objetivo de negócio:** O vendedor passa a ver o preço do frete até o CEP do cliente no simulador, em vez de digitar à mão.
- **Tipo:** infra · **Risco:** R2 · **Esforço:** P · **Aprovação humana:** sim
- **Decisão pendente:** D29
- **Contexto mínimo:** Anexo A l.249 (decisão do provedor) e anexo C l.650-673: lado Loggi escrito em 13/12 — confirmado em 25/12 que existem supabase/functions/freight-quote/index.ts, src/services/freightQuoteService.ts, src/hooks/freight/useFreightQuote.ts e FreightQuotePanel.tsx; segredos documentados em docs/ci/SEGREDOS.md:195-196. O handler nunca rodou com a transportadora real e não dá para ver daqui se a edge está publicada. A etapa executa a opção A (Loggi); com outra opção ela é substituída. Itens vizinhos, de outras etapas: edge-functions linha 6 e o botão 'cotar frete' do orçamento. **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5708 (altera FreightQuotePanel.tsx (1 linha de lint)); #5734 (altera FreightQuotePanel.tsx (dependências de desenvolvimento)).
- **Escopo — fazer:**
  1. Depois de o dono cadastrar LOGGI_FREIGHT_QUOTE_URL e LOGGI_SERVICE_KEY no cofre de segredos das edges: disparar deploy-edge-functions.yml para freight-quote
  2. Conferir a resposta da função com token válido e sem token
  3. Conferir no simulador de frete a tabela de cotações
- **Escopo — NÃO fazer:** Não gravar segredo em arquivo; não publicar por MCP; não alterar FreightQuotePanel.tsx (PRs #5708 e #5734 abertas no arquivo); não ligar o botão do orçamento (outra etapa).
- **Arquivos/objetos esperados:** `supabase/functions/freight-quote/index.ts`; `.github/workflows/deploy-edge-functions.yml`; `docs/ci/SEGREDOS.md`
- **Checklist de conclusão:**
  - [ ] Reconfirmação: POST em /functions/v1/freight-quote sem token → 401 (edge publicada) ou 404 (não publicada); resultado registrado
  - [ ] Decisão do dono registrada e os dois segredos cadastrados por ele (nomes conferidos, sem valor)
  - [ ] Aprovação humana registrada (quem/quando) no ambiente de deploy
  - [ ] Sem PR nesta etapa: nenhum arquivo do repositório muda (publicação por workflow; git status limpo registrado)
  - [ ] Deploy de produção confirmado (id/URL registrado): run do deploy-edge-functions.yml com sucesso e versão publicada da função
  - [ ] Produção: POST autenticado com CEPs válidos → 200 com 1 opção de frete ou mais (corpo registrado sem dados pessoais)
  - [ ] Produção: /simulador-frete (sessão do usuário E2E) mostra a tabela de cotações
  - [ ] Inventário atualizado: EST-007 → resolvido (E144)
- **Evidência a anexar:** Id da run de deploy, respostas HTTP e trecho do DOM do simulador.
- **Rollback:** Remover os dois segredos (a função volta a responder 502 'carrier_error' e a tela volta a pedir frete manual) ou republicar a versão anterior pelo mesmo workflow.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E145 — Aplicar a correção de desempenho das 16 regras de acesso já escrita e medir o que sobra

- **Rastreio:** B-BD-08; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 6 · depois de: E003, E016, E085 · paralelizável com: E125 a E130, E132 a E136, E138 a E144, E146
- **Objetivo de negócio:** Listas grandes deixam de recalcular a identidade do usuário a cada linha.
- **Tipo:** banco-aplicacao · **Risco:** R3 · **Esforço:** P · **Aprovação humana:** sim
- **Decisão pendente:** D08
- **Contexto mínimo:** Anexo B, 'Regressão de performance RLS: novas policies do delta com auth.uid() sem wrapper' (P3; evidência omitida). Contagem agregada do retrato de 25/12: 83 policies com auth.uid()/auth.role() sem o SELECT em volta, 28 delas em tabelas _bkp_. A correção para 16 policies já está escrita em duas PRs abertas: #5801 (20261227151000_perf_rls_auth_uid_16_policies_vivas) e #5761 (20270102090000, mesmo nome). A migration antiga 20261022100010_perf_rls_auth_uid_wrapper tem veredito 'não aplicar' e não é o caminho. O workflow sempre faz checkout da main (db-apply-migration.yml:81) e exige o campo approved_by (:105-114): a PR da migration precisa estar mergeada antes do disparo. **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5801 (contém a migration (20261227151000)); #5761 (contém a mesma migration com versão 20270102090000); #5802 (edita a 20261022100010, que não deve ser aplicada).
- **Escopo — fazer:**
  1. Conferir, com o anexo privado, que as 16 policies da migration cobrem as descritas no anexo B.
  2. Na PR escolhida pelo dono, conferir que a migration só troca a forma de chamar a função de identidade, sem mudar a regra (comparar o predicado antes/depois, policy a policy).
  3. Com a aprovação, mergear e aplicar pela esteira, respeitando a ordem de versão das demais migrations da mesma PR.
  4. Recontar as policies sem o wrapper e registrar o resíduo (as de tabelas _bkp_ saem com a correção da E089).
- **Escopo — NÃO fazer:** Não escrever migration nova para as mesmas 16 policies; não aplicar a 20261022100010; não alterar predicado de policy além do wrapper.
- **Arquivos/objetos esperados:** `qa/migrations-draft/_archived/superadas/20261227151000_perf_rls_auth_uid_16_policies_vivas.sql (PR #5801)` ⚠ confirmar; `.github/workflows/db-apply-migration.yml`; `supabase/MIGRATIONS_SYNC_LOG.md`; `supabase/migrations/20261022100010_perf_rls_auth_uid_wrapper.sql` ⚠ confirmar; banco: pg_policies (16 policies da migration), supabase_migrations.schema_migrations
- **Checklist de conclusão:**
  - [ ] Reconfirmar a evidência: contagem de policies de public cujo qual/with_check chama auth.uid() ou auth.role() fora de subselect → valor registrado (retrato de 25/12: 83)
  - [ ] Tabela 'policy → predicado antes → predicado depois' com 16 linhas → 0 linhas com mudança além do wrapper
  - [ ] Estado anterior/backup registrado: `select schemaname, tablename, policyname, qual, with_check from pg_policies` das 16 policies salvo antes
  - [ ] Aprovação humana registrada (quem/quando)
  - [ ] PR mergeada na main
  - [ ] Deploy de produção confirmado (id/URL registrado): run do db-apply-migration.yml com conclusion success
  - [ ] Versão no ledger (query → 1) e recibo em MIGRATIONS_SYNC_LOG.md
  - [ ] Comportamento observado em produção: contagem do item 1 repetida → no máximo 67; resíduo registrado no plano com decisão (nova etapa / aceitar)
  - [ ] Inventário atualizado: B-BD-08 → resolvido (E145)
- **Evidência a anexar:** Id da run, recibo, contagem antes/depois, tabela das 16 policies.
- **Rollback:** Arquivo de rollback da migration (existe na PR), como migration compensatória pela mesma esteira.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E146 — Escrever a migration de dados com a alçada de desconto decidida pelo dono e alinhar o manual

- **Rastreio:** AX-10, B-X-13, ORC-036; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 6 · depois de: E063 · paralelizável com: E125 a E145
- **Objetivo de negócio:** A regra de aprovação por valor de desconto passa a ter número — hoje está em branco para todos os vendedores e por isso nunca dispara.
- **Tipo:** banco-migration · **Risco:** R3 · **Esforço:** P · **Aprovação humana:** sim
- **Decisão pendente:** D12
- **Contexto mínimo:** AX-10 (anexo A l.469): a regra por valor está no servidor (gatilho trg_quotes_validate_discount_amount lendo seller_discount_limits.approval_required_above_amount — coluna confirmada no retrato), mas em 13/12 os 86 vendedores estavam com o valor NULL, e com NULL a regra libera tudo; o retrato de 25/12 não traz valores (não remedido). B-X-13 e ORC-036: o manual (docs/contexto/regras/manual/regras.md:103-106) promete 15/30/70 e o banco aplica teto e limiar por vendedor. A tela /admin/limites-desconto existe (src/pages/admin/SellerDiscountLimitsAdminPage.tsx). Bloqueada até a resposta de D12.
- **Escopo — fazer:**
  1. Remedir: `select count(*) filter (where approval_required_above_amount is null) as sem_valor, count(*) as total from public.seller_discount_limits;`.
  2. Com a decisão registrada, escrever migration de dados (UPDATE idempotente) com o valor em reais decidido — e, se a opção for B, os percentuais — sem tocar nas linhas que o dono mandar preservar.
  3. Guardar o estado anterior para rollback dentro da própria migration (VALUES com os valores de antes) e escrever o arquivo de rollback.
  4. Na mesma PR, o §5 de regras.md passa a descrever a regra decidida, no lugar da marca 'não decidida' deixada por E063.
  5. Rodar a suíte SQL de alçada por valor já existente (tests/sql/quote_discount_amount_threshold_test.sql) e anexar a saída.
- **Escopo — NÃO fazer:** Não escolher valores; não alterar gatilhos nem funções; não mudar a tela; não aplicar.
- **Arquivos/objetos esperados:** `src/pages/admin/SellerDiscountLimitsAdminPage.tsx`; `docs/contexto/regras/manual/regras.md`; `tests/sql/quote_discount_amount_threshold_test.sql` ⚠ confirmar; `supabase/migrations/<timestamp>_alcada_desconto_valores.sql` ⚠ confirmar; banco: public.seller_discount_limits (approval_required_above_amount, approval_required_above), trigger trg_quotes_validate_discount_amount (public.quotes), função public.quote_discount_approval_threshold
- **Checklist de conclusão:**
  - [ ] Evidência reconfirmada: resultado da query de NULLs registrado; se sem_valor = 0 e o manual já estiver alinhado, fechar como 'resolvido por terceiros' com a prova
  - [ ] Decisão D12 registrada no plano (opção, valores, quem/quando)
  - [ ] `rg -n "UPDATE public.seller_discount_limits" <migration>` → 1 ou mais, e o estado anterior está no arquivo de rollback
  - [ ] `rg -n "não decidida" docs/contexto/regras/manual/regras.md` → 0 ocorrências
  - [ ] Suíte SQL de alçada por valor verde (saída anexada)
  - [ ] Portões de migration da PR verdes (id do run registrado)
  - [ ] Aprovação humana registrada (quem/quando) na PR
  - [ ] PR mergeada na main
  - [ ] Decisão de fluxo registrada: seguir para E147 (aplicação)
  - [ ] Inventário atualizado: AX-10, B-X-13, ORC-036 → parcial (E146); o fechamento depende de E147
- **Evidência a anexar:** Link da PR; resultado da query; saída da suíte; id do run dos portões.
- **Rollback:** Antes de aplicada: reverter a PR. Depois: ver E147.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E147 — Aplicar em produção os valores de alçada de desconto e conferir

- **Rastreio:** AX-10, B-X-13, ORC-036, B-X-18; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 6 · depois de: E016, E146 · paralelizável com: E125 a E130, E132 a E136, E138 a E144
- **Objetivo de negócio:** A alçada decidida pelo dono passa a valer em produção, com recibo.
- **Tipo:** banco-aplicacao · **Risco:** R3 · **Esforço:** P · **Aprovação humana:** sim
- **Decisão pendente:** D12
- **Contexto mínimo:** Aplicação da migration de dados de E146. Produção só pelo workflow db-apply-migration.yml, com recibo em supabase/MIGRATIONS_SYNC_LOG.md. A partir da aplicação, orçamento com desconto em reais acima do limite passa a exigir aprovação — é mudança de comportamento para os vendedores; combinar a data com o dono.
- **Escopo — fazer:**
  1. Registrar o estado anterior: exportar as linhas de public.seller_discount_limits (guardar fora do repositório) e a contagem de NULLs.
  2. Com a aprovação do dono, disparar db-apply-migration.yml e guardar o id do run e o recibo.
  3. Conferir o ledger e a contagem nova.
  4. Conferir em /admin/limites-desconto que o valor aparece para 1 vendedor.
- **Escopo — NÃO fazer:** Não aplicar fora do workflow; não criar orçamento de teste em produção para forçar a regra.
- **Arquivos/objetos esperados:** `supabase/MIGRATIONS_SYNC_LOG.md`; `src/pages/admin/SellerDiscountLimitsAdminPage.tsx`; banco: public.seller_discount_limits, supabase_migrations.schema_migrations
- **Checklist de conclusão:**
  - [ ] Aprovação humana registrada (quem/quando)
  - [ ] Estado anterior/backup registrado (exportação das linhas e contagem de NULLs antes)
  - [ ] Run de db-apply-migration.yml concluído com sucesso (id do run registrado)
  - [ ] Recibo da versão presente em supabase/MIGRATIONS_SYNC_LOG.md
  - [ ] SQL: `select count(*) from supabase_migrations.schema_migrations where version = '<versão>'` → 1
  - [ ] SQL: `select count(*) filter (where approval_required_above_amount is null) from public.seller_discount_limits` → valor previsto na decisão (0 se o valor for único para todos)
  - [ ] PR mergeada na main
  - [ ] Deploy de produção confirmado (id/URL registrado)
  - [ ] Em produção, /admin/limites-desconto mostra o valor novo para 1 vendedor (captura sem nome)
  - [ ] Inventário atualizado: AX-10, B-X-13, ORC-036 e B-X-18 → resolvido (E147)
- **Evidência a anexar:** Id do run, linha do recibo, resultados das queries, captura.
- **Rollback:** Nova migration com o conteúdo do rollback de E146 (restaura os valores anteriores), aplicada pelo mesmo workflow com aprovação e recibo.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E148 — Verificação da onda 6: completar o que está pela metade

- **Rastreio:** 29 IDs — AUT-058, AUT-063, AX-10, B-BD-08, B-EDG-02, B-TST-06, B-TST-08, B-X-11, B-X-13, B-X-18, BD-029, BD-059, CAT-011, CI-016, EDG-010, EDG-011, EST-007, INF-002, INF-011, KIT-014, KIT-045, KIT-048, KIT-056, ORC-032, ORC-033, ORC-036, ORC-058, ORC-060, TST-014
- **Onda / ordem:** Onda 6 · depois de: E125 a E147 (concluídas ou marcadas ⛔) · paralelizável com: nenhuma
- **Objetivo de negócio:** O dono sabe o que a onda 6 entregou de verdade, com prova, e o que ficou parado e por quê.
- **Tipo:** verificacao · **Risco:** R0 · **Esforço:** P · **Aprovação humana:** não
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Fecha a onda 6 (E125 a E147). Etapa bloqueada por decisão, por anexo privado ou por PR de terceiro não segura a onda: ela entra no relatório como ⛔, com o motivo, e a onda seguinte começa.
- **Escopo — fazer:**
  1. Para cada etapa concluída de E125 a E147, repetir o último item de comportamento do checklist dela.
  2. Conferir se a linha da etapa no CSV e os IDs na matriz estão com o mesmo estado.
  3. Escrever o resumo da onda em até 10 linhas, em linguagem de negócio.
- **Escopo — NÃO fazer:** Não corrigir falha encontrada: reabrir a etapa como ↩ ou registrar em "Achados fora de escopo".
- **Arquivos/objetos esperados:** `docs/plano-execucao-2026-12-25/PLANO_200_ETAPAS.md`; `docs/plano-execucao-2026-12-25/plano_200_etapas.csv`
- **Checklist de conclusão:**
  - [ ] Tabela E125 a E147 × estado × prova sem célula vazia
  - [ ] `awk -F, 'NR>1' docs/plano-execucao-2026-12-25/plano_200_etapas.csv` das etapas da onda → 0 com status "pendente" ou "em andamento"
  - [ ] Loja em produção responde: `curl -s -o /dev/null -w "%{http_code}" https://www.promogifts.com.br` → 200 (data e hora registradas)
  - [ ] Falhas encontradas: 0, ou cada uma ligada à etapa reaberta
  - [ ] Resultado registrado no plano + decisão de fluxo (seguir para a onda seguinte / reabrir etapa)
  - [ ] Inventário atualizado: cada ID da linha de rastreio com o estado final da onda
- **Evidência a anexar:** Tabela da onda e resumo de até 10 linhas.
- **Rollback:** Não se aplica (somente leitura).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### Onda 7 — Começar o que nunca começou

_Entregar os itens planejados e aprovados que ainda não têm código._

### E149 — Levantar o contrato da coleta fiscal e de disponibilidade real da XBZ

- **Rastreio:** EST-003; origem 11/10: A07:IN-023
- **Onda / ordem:** Onda 7 · depois de: E002 · paralelizável com: E150, E153 a E170
- **Objetivo de negócio:** Preparar a entrada de ICMS-ST, CEST e disponibilidade real da XBZ, hoje vazios em todas as variantes.
- **Tipo:** verificacao · **Risco:** R0 · **Esforço:** P · **Aprovação humana:** não
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Anexo A l.246: nenhuma das cerca de 14.200 variantes XBZ tem cest, icms_rate ou supplier_availability_status. Em 25/12, no retrato: as 3 colunas existem em variant_supplier_sources; nenhuma função do schema public cita cest nem supplier_availability_status e nenhuma chama a API da XBZ — a chamada diária vem de fora do banco (⚠ provavelmente n8n, EST-004). docs/suppliers/xbz-fontes-de-dados.md:77-109 descreve a Fonte 2 (consultaEstoque e getSt) e a Fonte 3 (Multiplos, Disponivel, IpiTaxa) como 'não integradas'. O que entrou desde 16/12 (caixa master, próximas chegadas, IPI por variação) não cobre esses campos.
- **Escopo — fazer:**
  1. SQL: select count(*) as total, count(cest) as cest, count(icms_rate) as icms, count(supplier_availability_status) as disp, count(supplier_ipi_rate) as ipi from public.variant_supplier_sources where supplier_id = 'd6718a29-e954-4c1b-bd84-03ea24884900'
  2. Identificar quem grava hoje o Bronze da XBZ (public.ingestion_run_log e origem das linhas recentes de supplier_products_raw)
  3. Consultar em modo leitura 3 SKUs nos dois endpoints da Fonte 2 (conector de leitura da XBZ, se liberado no E002) e anotar os campos devolvidos
  4. Conferir só o nome do segredo da XBZ no cofre (sem ler o valor)
  5. Registrar o contrato: campo de origem → coluna de destino, frequência e limite; decidir se o coletor nasce no banco (padrão da coleta SPOT) ou depende do n8n
- **Escopo — NÃO fazer:** Não gravar em produção; não ler nem copiar credencial; não conceder permissão.
- **Arquivos/objetos esperados:** `docs/suppliers/xbz-fontes-de-dados.md`; banco: public.variant_supplier_sources (cest, icms_rate, supplier_availability_status, supplier_ipi_rate), public.supplier_products_raw, public.ingestion_run_log, public.supplier_field_mappings
- **Checklist de conclusão:**
  - [ ] SQL registrada (esperado cest = 0, icms = 0, disp = 0; se algum > 0, registrar e reavaliar o escopo)
  - [ ] Origem atual da chamada XBZ identificada e nomeada
  - [ ] 3 SKUs consultados nos 2 endpoints com a lista de campos devolvidos
  - [ ] Nome do segredo da XBZ confirmado no cofre (sim/não)
  - [ ] Resultado registrado no plano + decisão de fluxo: coletor no banco → seguir para E151; só pelo n8n → bloquear em D30
  - [ ] Inventário atualizado: EST-003 → parcial (E149); o fechamento depende de E151, E152
- **Evidência a anexar:** Saída da SQL, campos dos endpoints e o contrato escrito no registro da etapa.
- **Rollback:** Não se aplica (somente leitura).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E150 — Revalidar o plano das áreas de gravação no pipeline de importação contra o banco de hoje

- **Rastreio:** CAT-007; origem 11/10: A02:FD-164
- **Onda / ordem:** Onda 7 · depois de: E002 · paralelizável com: E149, E152, E155 a E170
- **Objetivo de negócio:** Evitar construir sobre um plano de junho que cita tabelas que já não existem, num ponto que mexe em preço de gravação.
- **Tipo:** verificacao · **Risco:** R0 · **Esforço:** M · **Aprovação humana:** não
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Anexo A l.167: criar tabela e funções Silver de áreas de gravação com teste de paridade de preço. Plano de origem: docs/arquitetura/fase8-completude-normalizacao.md, 'Item 5' (5 passos, risco alto: alimenta fn_simular_combo_gravacao e tabela_preco_gravacao_oficial, ou seja, cotação). Em 25/12, no retrato: não existem produtos_padronizacao_print_areas, fn_standardize_print_areas nem fn_promote_print_areas_of_parent; as referências de paridade do plano (silver_print_areas, supplier_technique_mappings) também não existem mais como tabela; fn_apply_print_profiles roda no cron 216; print_area_techniques tem cerca de 30 mil linhas. Mudanças recentes na mesma área: #5625 (inferência de local só aprende de configuração manual ou modelo aprovado), fotos de área da SPOT (#5522, #5529, #5624, #5631) e a PR aberta #5806. **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5806 (foto da área de gravação (front); mesma área funcional). Estado conferido em 25/12: #5631 mergeada.
- **Escopo — fazer:**
  1. Medir a cobertura atual: produtos ativos por fornecedor com e sem linha em print_area_techniques
  2. Listar o que grava em print_area_techniques hoje: select proname from pg_proc where prosrc ilike '%print_area_techniques%' and prosrc ilike '%insert%'
  3. Levantar, por fornecedor, quais campos de gravação existem no Bronze (amostra de raw_data, só nomes de chave)
  4. Definir a referência do teste de paridade sem o legado: amostra de produtos com área hoje e o preço de gravação devolvido pela função de simulação em uso, salvo como linha de base
  5. Registrar o contrato (colunas da tabela Silver, de-para de técnica, critério de aceite: zero mudança de preço na amostra) e decidir seguir ou devolver o item como superado
- **Escopo — NÃO fazer:** Não criar objeto no banco; não alterar o documento de arquitetura nesta etapa.
- **Arquivos/objetos esperados:** `docs/arquitetura/fase8-completude-normalizacao.md`; banco: public.print_area_techniques, função fn_apply_print_profiles, função fn_promote_supplier, funções fn_simular_combo_gravacao*, public.tabela_preco_gravacao_oficial, public.supplier_products_raw (somente leitura)
- **Checklist de conclusão:**
  - [ ] Reconfirmação: select to_regclass('public.produtos_padronizacao_print_areas') → NULL
  - [ ] Cobertura por fornecedor medida e registrada
  - [ ] Lista de funções que gravam em print_area_techniques registrada
  - [ ] Amostra de paridade definida (ids) e linha de base de preço salva
  - [ ] Resultado registrado no plano + decisão de fluxo: seguir para E153 com o contrato / fechar item como superado, com a prova de cobertura
  - [ ] Inventário atualizado: CAT-007 → parcial (E150); o fechamento depende de E153, E154
- **Evidência a anexar:** Saídas das consultas, amostra e contrato no registro da etapa.
- **Rollback:** Não se aplica (somente leitura).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E151 — Escrever a coleta de ICMS-ST, CEST e disponibilidade real da XBZ

- **Rastreio:** EST-003; origem 11/10: A07:IN-023
- **Onda / ordem:** Onda 7 · depois de: E149 · paralelizável com: E153 a E168, E170
- **Objetivo de negócio:** Variante da XBZ passa a ter dado fiscal e disponibilidade vindos do fornecedor, não vazio.
- **Tipo:** banco-migration · **Risco:** R3 · **Esforço:** M · **Aprovação humana:** sim
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Segue o contrato registrado na E149. Padrão de referência no repositório: coleta direta da SPOT (dispatch + harvest com fn_cron_safe_run, credencial no cofre). Segundo docs/suppliers/xbz-fontes-de-dados.md, as regras de de-para para Multiplos, Disponivel e IpiTaxa já existem em supplier_field_mappings ⚠ confirmar na execução. **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5753 (GRANT de tabela inteira em estoque/fornecedores — não seguir esse caminho); #5738 (idem (mesma migration renumerada)).
- **Escopo — fazer:**
  1. Migration + rollback: funções de disparo e coleta das duas fontes, lendo a credencial do cofre, gravando no Bronze e deixando a esteira Prata → Ouro levar a cest, icms_rate e supplier_availability_status
  2. Agendamento por fn_cron_safe_run, com falha visível quando o fornecedor recusar (não repetir o defeito do B-EST-01)
  3. Backup _backup_<tabela>_<data> na própria migration se houver UPDATE em massa (gate de migration destrutiva)
  4. Teste SQL com resposta gravada em tests/sql
  5. PR aberta para o dono
- **Escopo — NÃO fazer:** Nenhum GRANT a authenticated ou anon (dado de fornecedor é restrito — AGENTS.md); nenhuma credencial em arquivo; não alterar a rotina de estoque XBZ (20261225150000) nem preço.
- **Arquivos/objetos esperados:** `supabase/migrations/<versão>_xbz_fiscal_e_disponibilidade.sql` ⚠ confirmar; `supabase/rollbacks/<versão>_rollback.sql` ⚠ confirmar; `docs/suppliers/xbz-fontes-de-dados.md`; banco: public.variant_supplier_sources, public.supplier_products_raw, public.supplier_field_mappings, funções novas de coleta XBZ, cron novo (via fn_cron_safe_run)
- **Checklist de conclusão:**
  - [ ] Reconfirmação: resultado da E149 anexado (campos ainda vazios e contrato definido)
  - [ ] Gate 1.3 (preflight de migration) verde na PR
  - [ ] Arquivo de rollback com a mesma versão presente
  - [ ] Teste SQL novo verde (saída anexada)
  - [ ] rg -n 'GRANT' no arquivo da migration → 0 ocorrências para authenticated ou anon
  - [ ] Aprovação humana registrada (quem/quando)
  - [ ] PR mergeada na main
  - [ ] Inventário atualizado: EST-003 → em aplicação (E152)
- **Evidência a anexar:** Link da PR, run do Gate Final e saída do teste SQL.
- **Rollback:** Fechar a PR; nada aplicado em produção nesta etapa.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E152 — Aplicar a coleta fiscal da XBZ e conferir os campos preenchidos em produção

- **Rastreio:** EST-003; origem 11/10: A07:IN-023
- **Onda / ordem:** Onda 7 · depois de: E016, E151 · paralelizável com: E150, E153, E155 a E160, E162, E163, E165 a E169
- **Objetivo de negócio:** Orçamento e nota de item XBZ passam a ter CEST, ICMS-ST e disponibilidade reais.
- **Tipo:** banco-aplicacao · **Risco:** R3 · **Esforço:** P · **Aprovação humana:** sim
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Aplicação da migration da E151 pelo workflow oficial e conferência do primeiro ciclo do job.
- **Escopo — fazer:**
  1. Registrar as contagens da SQL da E149 antes de aplicar
  2. Disparar db-apply-migration.yml, aguardar aprovação e post-check; registrar o recibo
  3. Depois do primeiro ciclo do job, repetir a SQL da E149
- **Escopo — NÃO fazer:** Não executar a coleta manualmente fora do job; não aplicar por MCP.
- **Arquivos/objetos esperados:** `.github/workflows/db-apply-migration.yml`; `supabase/MIGRATIONS_SYNC_LOG.md`; banco: supabase_migrations.schema_migrations, public.variant_supplier_sources, cron.job_run_details
- **Checklist de conclusão:**
  - [ ] Aprovação humana registrada (quem/quando)
  - [ ] Estado anterior/backup registrado (contagens antes e tabela de backup criada pela migration)
  - [ ] Deploy de produção confirmado (id/URL registrado): run do db-apply-migration.yml com sucesso e versão no ledger
  - [ ] PR mergeada na main (recibo em supabase/MIGRATIONS_SYNC_LOG.md)
  - [ ] Produção: SQL da E149 → cest > 0, icms > 0 e disp > 0 para a XBZ
  - [ ] Produção: 3 últimas execuções do job novo em cron.job_run_details → 'succeeded'
  - [ ] Inventário atualizado: EST-003 → resolvido (E152)
- **Evidência a anexar:** Id da run, recibo, contagens antes/depois.
- **Rollback:** Aplicar o rollback pelo workflow (desagenda o job e restaura as colunas a partir do backup).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E153 — Escrever a camada Silver das áreas de gravação com teste de paridade de preço

- **Rastreio:** CAT-007; origem 11/10: A02:FD-164
- **Onda / ordem:** Onda 7 · depois de: E150 · paralelizável com: E149, E151, E152, E155 a E170
- **Objetivo de negócio:** Área de gravação vinda do fornecedor passa a ter caminho automático até o catálogo, sem mudar nenhum preço de gravação já praticado.
- **Tipo:** banco-migration · **Risco:** R3 · **Esforço:** G · **Aprovação humana:** sim
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Implementa o contrato fechado na E150 (passos 1 a 4 do plano de origem). A ativação no pipeline fica em arquivo separado, aplicado só na E154 depois da paridade em produção. **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5806 (mesma área funcional (front); sem arquivo em comum esperado).
- **Escopo — fazer:**
  1. Migration A + rollback: tabela produtos_padronizacao_print_areas (RLS ligada, sem acesso para anon/authenticated), fn_standardize_print_areas e fn_promote_print_areas_of_parent idempotente, que nunca sobrescreve configuração manual; função de paridade somente leitura para a amostra
  2. Migration B + rollback (separada): encadear a promoção em fn_promote_supplier
  3. Teste SQL em tests/sql cobrindo padronização, promoção idempotente e paridade
  4. Ensaio em transação com ROLLBACK contra produção e registro do resultado da paridade
  5. PR aberta para o dono
- **Escopo — NÃO fazer:** Não aplicar; não alterar as funções de simulação de preço nem tabela_preco_gravacao_oficial; não aposentar fn_apply_print_profiles; nenhum GRANT a authenticated/anon; não tocar os arquivos da PR #5806.
- **Arquivos/objetos esperados:** `supabase/migrations/<versão A>_silver_print_areas.sql` ⚠ confirmar; `supabase/migrations/<versão B>_silver_print_areas_ativacao.sql` ⚠ confirmar; `supabase/rollbacks/<versões>_rollback.sql` ⚠ confirmar; banco: public.produtos_padronizacao_print_areas (nova), função fn_standardize_print_areas (nova), função fn_promote_print_areas_of_parent (nova), função fn_promote_supplier, public.print_area_techniques
- **Checklist de conclusão:**
  - [ ] Reconfirmação: select to_regclass('public.produtos_padronizacao_print_areas') → NULL (se existir, parar e reavaliar)
  - [ ] Gate 1.3 verde para as duas versões; rollbacks presentes
  - [ ] Teste SQL novo verde (saída anexada)
  - [ ] Ensaio com ROLLBACK em produção: função de paridade devolve 0 linhas com preço de gravação diferente na amostra da E150
  - [ ] rg -n 'GRANT' nas duas migrations → 0 ocorrências para authenticated ou anon
  - [ ] Aprovação humana registrada (quem/quando)
  - [ ] PR mergeada na main
  - [ ] Inventário atualizado: CAT-007 → em aplicação (E154)
- **Evidência a anexar:** Link da PR, saída do teste e do ensaio de paridade.
- **Rollback:** Fechar a PR; nada aplicado em produção nesta etapa.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E154 — Aplicar a camada Silver das áreas de gravação e ativá-la com a paridade de preço zerada

- **Rastreio:** CAT-007; origem 11/10: A02:FD-164
- **Onda / ordem:** Onda 7 · depois de: E016, E153 · paralelizável com: E149, E151, E155 a E160, E162, E163, E165 a E169
- **Objetivo de negócio:** Produtos novos do fornecedor passam a poder ser cotados com gravação sem cadastro manual de área.
- **Tipo:** banco-aplicacao · **Risco:** R3 · **Esforço:** M · **Aprovação humana:** sim
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Passo 5 do plano de origem (cutover), em duas aplicações: objetos (A) e ativação (B). A ativação só acontece se a paridade em produção der zero.
- **Escopo — fazer:**
  1. Registrar estado anterior: contagem de print_area_techniques, produtos ativos com área por fornecedor e md5 de fn_promote_supplier
  2. Aplicar a versão A pelo workflow; rodar a função de paridade em produção
  3. Com paridade zero, aplicar a versão B; registrar os dois recibos
  4. Conferir 24 h depois
- **Escopo — NÃO fazer:** Não aplicar a versão B com paridade diferente de zero; não rodar promoção manual em massa.
- **Arquivos/objetos esperados:** `.github/workflows/db-apply-migration.yml`; `supabase/MIGRATIONS_SYNC_LOG.md`; banco: supabase_migrations.schema_migrations, public.produtos_padronizacao_print_areas, public.print_area_techniques, função fn_promote_supplier
- **Checklist de conclusão:**
  - [ ] Aprovação humana registrada (quem/quando)
  - [ ] Estado anterior/backup registrado (contagens e md5)
  - [ ] Run da versão A com sucesso (id) e versão no ledger
  - [ ] Produção: função de paridade → 0 linhas com preço diferente
  - [ ] Deploy de produção confirmado (id/URL registrado): run da versão B com sucesso e versão no ledger
  - [ ] PR mergeada na main (recibos das duas versões em supabase/MIGRATIONS_SYNC_LOG.md)
  - [ ] Produção, 24 h depois: produtos ativos com área de gravação >= valor anterior e paridade ainda em 0
  - [ ] Inventário atualizado: CAT-007 → resolvido (E154)
- **Evidência a anexar:** Ids das runs, recibos, contagens antes/depois e saída da paridade.
- **Rollback:** Rollback da versão B (desencadeia a promoção) e depois da A pelo workflow; as linhas promovidas ficam identificadas pelo campo de origem definido no contrato.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E155 — Cotação de frete por CEP no resumo do kit, reaproveitando a cotação do simulador de frete

- **Rastreio:** KIT-036; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 7 · depois de: E014 · paralelizável com: E149 a E154, E156 a E170
- **Objetivo de negócio:** O vendedor informa o CEP e já vê uma estimativa de frete do kit, sem sair para cotar à parte.
- **Tipo:** codigo-front · **Risco:** R2 · **Esforço:** M · **Aprovação humana:** sim
- **Decisão pendente:** D34
- **Contexto mínimo:** A auditoria dizia não existir integração de frete; desde 13/12 (commit 6b380916) existem a edge `supabase/functions/freight-quote` e o painel `src/components/freight-plan/FreightQuotePanel.tsx`, usado em `src/pages/freight/FreightSimulatorPage.tsx`. O resumo do kit (`src/components/kit-builder/KitSummary.tsx:299`, `FreightPlanPanel`) mostra só o plano de volumes; `KitPricingCard.tsx:164` avisa que frete e tributos não estão no total. `freight-quote` não está no lote manual de edges de 13/12 nem na lista de divergentes da issue #4622: publicação não verificada. A edge e o contrato com a transportadora são do etapa de frete; cada consulta pode ter custo, por isso o aval do dono.
- **Escopo — fazer:**
  1. Confirmar com o etapa de frete que `freight-quote` está publicada e qual o custo por consulta.
  2. No resumo do kit: campo de CEP + cotação usando o plano de volumes já calculado, rotulada 'estimativa, válida até <data>', sem somar ao total do orçamento.
  3. Tratar indisponibilidade com a mensagem atual (frete cotado à parte).
  4. Testes de componente com a edge simulada.
- **Escopo — NÃO fazer:** Não criar segunda integração de frete; não somar frete ao total sem decisão; não consultar a transportadora a cada tecla (só no envio do CEP); não expor credencial.
- **Arquivos/objetos esperados:** `src/components/kit-builder/KitSummary.tsx`; `src/components/freight-plan/FreightQuotePanel.tsx`; `supabase/functions/freight-quote/index.ts`; `src/pages/freight/FreightSimulatorPage.tsx`; `src/components/kit-builder/kit-summary/KitPricingCard.tsx`
- **Checklist de conclusão:**
  - [ ] Reconfirmar no HEAD: `grep -rlE 'freight-quote|FreightQuotePanel' src/components/kit-builder src/pages/kit-builder | wc -l` → 0 (se > 0, conferir e fechar como 'resolvido por terceiros' com o sha).
  - [ ] Aprovação humana registrada (quem/quando) — resposta de D34 com o custo por consulta aceito.
  - [ ] list_edge_functions (MCP `SUPABASE - GESTÃO DE PRODUTOS`, leitura) → `freight-quote` com status ACTIVE (versão registrada).
  - [ ] `npx vitest run src/components/kit-builder` → 0 falhas, com o caso novo de cotação por CEP.
  - [ ] `npm run typecheck` → exit 0.
  - [ ] PR mergeada na main.
  - [ ] Deploy de produção confirmado (id/URL registrado).
  - [ ] Em produção, no resumo de /montar-kit: CEP de teste devolve ao menos 1 opção de frete com prazo e a etiqueta de estimativa; a requisição a `freight-quote` responde HTTP 200 (trace registrado).
  - [ ] Inventário atualizado: KIT-036 → resolvido (E155).
- **Evidência a anexar:** PR mergeada, id do deploy e trace da cotação.
- **Rollback:** Reverter a PR (o resumo volta a mostrar só o plano de volumes).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E156 — Escrever os testes de acesso aos arquivos (storage) com dois usuários

- **Rastreio:** TST-015; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 7 · depois de: E022, E106 · paralelizável com: E149 a E155, E157 a E170
- **Objetivo de negócio:** Se uma regra de acesso afrouxar, o teste acusa que a arte de um cliente ou um recibo de entrega ficou visível para outro.
- **Tipo:** codigo-front · **Risco:** R2 · **Esforço:** M · **Aprovação humana:** não
- **Decisão pendente:** D01
- **Contexto mínimo:** Anexo A l.424 (TST-015; evidência omitida no anexo — o catálogo testes-qa-e2e.md:36 e _p1-revalidado-2026-12-02.md:1232-1239 são públicos e propõem tests/rls/storage-buckets-rls.test.ts no padrão de tests/rls/owner-only-tables-rls.test.ts, com dois usuários). No HEAD tests/rls não tem teste de storage. O teste precisa subir e apagar objetos com duas contas: sem staging isso grava em bucket de produção, por isso depende de D01. Os testes de tests/rls hoje só eram chamados por ci.yml (desligado) — sem um robô que os execute, o teste novo nasceria órfão. **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5747 (muda a regra de leitura de arte por dono e acrescenta teste de upload); #5751 (mesmo assunto da #5747).
- **Escopo — fazer:**
  1. Escrever o teste com dois usuários cobrindo os buckets que a proposta pública lista (ler, subir e apagar objeto do outro = negado), limpando o que criar.
  2. Garantir que ele roda em robô ativo: incluí-lo no job noturno de E106 (já roda a suíte inteira) com os segredos de teste documentados.
  3. Conferir a mudança de regra das PRs de arte por dono antes de fixar a expectativa.
- **Escopo — NÃO fazer:** Não rodar contra a produção sem a decisão. Não mudar policy de storage (se o teste acusar falha, vira etapa de banco com o grupo dono). Não deixar objeto de teste no bucket.
- **Arquivos/objetos esperados:** `tests/rls/owner-only-tables-rls.test.ts`; `tests/rls/README.md`; `tests/rls/storage-buckets-rls.test.ts` ⚠ confirmar; banco: storage.objects (policies, leitura/escrita de objetos de teste), storage.buckets
- **Checklist de conclusão:**
  - [ ] Reconfirmar no HEAD: `ls tests/rls | grep -ci storage` → se ≥ 1, fechar como 'resolvido por terceiros'.
  - [ ] `ls tests/rls/storage-buckets-rls.test.ts` → existe.
  - [ ] Run do teste no ambiente decidido: 0 failed, com ≥ 1 caso 'usuário B não lê objeto de A' por bucket coberto (contagem registrada).
  - [ ] `select count(*) from storage.objects where name like '<prefixo de teste>%'` depois do run → 0.
  - [ ] PR mergeada na main.
  - [ ] Deploy de produção confirmado ou registrado como ignorado pelo porteiro (id do deployment).
  - [ ] Primeiro noturno depois do merge: o arquivo aparece executado no log do job da suíte completa (id registrado).
  - [ ] Inventário atualizado: TST-015 → resolvido (E156)
- **Evidência a anexar:** Link da PR, saída do teste e id do run noturno.
- **Rollback:** Reverter o commit de teste; apagar objetos com o prefixo de teste se sobrar algum.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E157 — Registrar o estado do backup/PITR do Supabase e o tempo medido de restauração

- **Rastreio:** INF-001, BD-010; origem 11/10: A06:DB-001, A06:DB-073, A07:IN-069, A07:IN-070, A09:PC-012, A09:PCB-015, A09:PCB-060, A09:PCB-079
- **Onda / ordem:** Onda 7 · depois de: E080 · paralelizável com: E149 a E156, E158 a E166, E168 a E170
- **Objetivo de negócio:** O dono passa a ter por escrito se o backup existe, quanto se perde no pior caso e em quanto tempo a loja volta.
- **Tipo:** docs · **Risco:** R0 · **Esforço:** P · **Aprovação humana:** não
- **Decisão pendente:** D18
- **Contexto mínimo:** Anexo A l.254 (P0, dono; evidência omitida): nunca confirmado nem testado. docs/db/BACKUP_STATUS.md:12-15 e :79 têm os campos vazios. A conferência é do dono no painel (Database → Backups); o agente registra o recibo. O drill de 07/12 (#2584) restaurou só o schema; a restauração de dados cronometrada vem do run de E080.
- **Escopo — fazer:**
  1. Receber do dono os 4 dados (PITR ligado?, retenção, último backup, RPO) e a data da conferência.
  2. Preencher docs/db/BACKUP_STATUS.md §1 e o checklist final, sem colar credencial nem tela.
  3. Registrar no mesmo arquivo o tempo de restauração lógica medido em E080 (id do run) e, se o dono autorizar o ensaio de PITR, o resultado dele.
- **Escopo — NÃO fazer:** Não tentar ler PITR por API com token de agente, não alterar plano ou add-on, não iniciar restauração em produção.
- **Arquivos/objetos esperados:** `docs/db/BACKUP_STATUS.md`; `docs/DISASTER_RECOVERY.md`
- **Checklist de conclusão:**
  - [ ] Decisão D18 respondida pelo dono (data e os 4 dados)
  - [ ] grep -c '^- \[ \]' docs/db/BACKUP_STATUS.md → 0
  - [ ] docs/db/BACKUP_STATUS.md cita o id do run de db-data-backup.yml usado como ensaio de restauração e o tempo em minutos
  - [ ] PR mergeada na main
  - [ ] docs/DISASTER_RECOVERY.md cita a retenção informada e a data da conferência
  - [ ] Inventário atualizado: INF-001 e BD-010 → resolvido (E157)
- **Evidência a anexar:** Link da PR e as linhas preenchidas de docs/db/BACKUP_STATUS.md.
- **Rollback:** git revert do squash (só documentação).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E158 — Erro das edge functions passa a chegar ao GlitchTip/Sentry por um ponto único em _shared

- **Rastreio:** INF-010; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 7 · depois de: E014, E074 · paralelizável com: E149 a E157, E159 a E170
- **Objetivo de negócio:** Erro em orçamento, kit, frete ou CRM do lado do servidor deixa de ficar só no log do Supabase, que ninguém lê; passa a aparecer no mesmo painel de erros que o site já usa.
- **Tipo:** codigo-edge · **Risco:** R2 · **Esforço:** M · **Aprovação humana:** sim
- **Decisão pendente:** D32
- **Contexto mínimo:** Anexo A l.257 (texto público): em 13/12 nenhuma edge chamava captureException/reportEdgeError; implementar exige o DSN do dono; o restante é 'captura no catch central do createEdge + log.error do logger estruturado'. No HEAD cdadf5b6a: rg -l 'captureException|reportEdgeError|SENTRY_DSN|GLITCHTIP' em supabase/functions só acha crm-callback-alerts/index.ts (sendSentry em :53, lê SENTRY_DSN_SERVER em :203, e serve para métricas de CRM); _shared/createEdge.ts:134 só faz console.error e nenhuma edge usa createEdge; 38 edges importam _shared/structured-logger.ts (createStructuredLogger :132, .error :154) e 16 importam _shared/error-response.ts (safeErrorResponse :31). O vault do retrato (21 nomes) não tem DSN de erro. Mudança em _shared republica a frota inteira, por isso depende do deploy funcionando e da frota em dia. O código pode ser entregue antes do DSN (sem segredo, não faz nada); o item só fecha com o DSN cadastrado. **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5607 (muda a concorrência de deploy-edge-functions.yml; a republicação da frota usa esse workflow).
- **Escopo — fazer:**
  1. Reconfirmar o grep e os números (38 e 16).
  2. Criar supabase/functions/_shared/error-reporter.ts com reportEdgeError(erro, contexto): lê o DSN de Deno.env (nome do segredo combinado com o dono), monta o evento no formato que crm-callback-alerts já usa, envia com tempo-limite curto e nunca lança exceção; sem DSN, retorna sem fazer nada.
  3. Chamar o helper em três pontos: .error do structured-logger, safeErrorResponse e o catch do createEdge. Enviar só nome da função, mensagem, pilha e id da requisição.
  4. Teste unitário: sem DSN → nenhuma chamada de rede; com DSN falso → 1 chamada no formato esperado; rede falhando → a função segue respondendo.
  5. Publicar a frota pelo workflow, em lotes, como em E074, com aprovação.
  6. Depois que o dono cadastrar o DSN como segredo de edge function, registrar o primeiro evento recebido.
- **Escopo — NÃO fazer:** Não escrever DSN no repositório, em log ou em PR. Não enviar corpo de requisição, cabeçalho de autorização, token nem dado pessoal. Não mudar o tratamento de erro nem a resposta das funções (só acrescentar o envio). Não publicar por MCP, CLI ou painel. Não provocar erro em função de orçamento, pedido ou pagamento para gerar a prova.
- **Arquivos/objetos esperados:** `supabase/functions/_shared/error-reporter.ts` ⚠ confirmar; `supabase/functions/_shared/structured-logger.ts`; `supabase/functions/_shared/error-response.ts`; `supabase/functions/_shared/createEdge.ts`; `supabase/functions/crm-callback-alerts/index.ts`; `tests/edge-functions/error-reporter.test.ts` ⚠ confirmar
- **Checklist de conclusão:**
  - [ ] Reconfirmar: rg -l 'captureException|reportEdgeError|SENTRY_DSN|GLITCHTIP' supabase/functions --glob '!**/*.test.ts' → só supabase/functions/crm-callback-alerts/index.ts (se já existir helper compartilhado, reduzir a etapa ao que faltar)
  - [ ] rg -c 'reportEdgeError' supabase/functions/_shared/structured-logger.ts supabase/functions/_shared/error-response.ts supabase/functions/_shared/createEdge.ts → 1 ou mais em cada um dos 3 arquivos
  - [ ] rg -n 'https://[A-Za-z0-9]+@' supabase/functions/_shared → 0 ocorrências (nenhum DSN no código)
  - [ ] npx vitest run tests/edge-functions/error-reporter.test.ts → 0 falhas, com os 3 casos (sem DSN, com DSN, rede falhando) como passed
  - [ ] PR mergeada na main
  - [ ] Deploy de produção confirmado (id/URL registrado) do commit do merge
  - [ ] Aprovação humana registrada (quem/quando) no environment production de cada run de deploy
  - [ ] Runs de deploy-edge-functions.yml = success (ids registrados) e run seguinte de edge-functions-drift-check.yml = success
  - [ ] Primeiro run de uptime-monitor.yml depois de cada lote = success
  - [ ] Dono cadastrou o DSN como segredo de edge function (nome do segredo e data registrados; valor nunca)
  - [ ] Evento de erro de uma edge function visível no GlitchTip/Sentry (id do evento, nome da função e horário registrados)
  - [ ] Inventário atualizado: INF-010 → resolvido (E158)
- **Evidência a anexar:** Link da PR, ids dos runs de deploy, id do primeiro evento recebido e quem aprovou.
- **Rollback:** Mais rápido: o dono apaga o segredo do DSN (o helper volta a não fazer nada). Completo: git revert do squash e republicar a frota pelo mesmo workflow.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E159 — Conferir o acabamento das 14 embalagens depois do preenchimento pelo dono

- **Rastreio:** CAT-002, EST-002; origem 11/10: A04:KMX-011, A04:KMM-009, A04:KMC-024
- **Onda / ordem:** Onda 7 · depois de: E002 · paralelizável com: E149 a E158, E160 a E162, E166 a E170
- **Objetivo de negócio:** Orçamento e PDF do kit passam a sair com o acabamento da caixa, e a caixa sem medida deixa de gerar plano de volume errado.
- **Tipo:** verificacao · **Risco:** R0 · **Esforço:** P · **Aprovação humana:** não
- **Decisão pendente:** D02
- **Contexto mínimo:** Anexo A l.161 e l.245: 0 de 14 embalagens ativas com acabamento e 1 sem medida interna; a tela já grava. Confirmado em 25/12 só o lado do código: ProductPackagingSection.tsx:190-195 tem o campo e useKitBuilderTransformers.ts:104 consome product.packaging_finish. O dado é de produção e depende do dono (recomendação: preencher pela tela).
- **Escopo — fazer:**
  1. Depois do aviso do dono: select count(*) as ativas, count(*) filter (where coalesce(packaging_finish, '') <> '') as com_acabamento from public.products where product_type = 'packaging' and is_active
  2. select count(*) from public.packagings where coalesce(active, true) and internal_width_cm is null and internal_diameter_cm is null
  3. Registrar o resultado
- **Escopo — NÃO fazer:** Não preencher valor por conta própria; não aplicar UPDATE por MCP.
- **Arquivos/objetos esperados:** `src/components/admin/products/sections/ProductPackagingSection.tsx`; `src/hooks/kit-builder/useKitBuilderTransformers.ts`; banco: public.products (product_type, packaging_finish, is_active), public.packagings (internal_width_cm, internal_diameter_cm, active)
- **Checklist de conclusão:**
  - [ ] Reconfirmação antes do dono agir: a primeira consulta registra o estado atual (esperado com_acabamento = 0)
  - [ ] Depois do preenchimento: com_acabamento = ativas
  - [ ] Segunda consulta → 0 embalagens ativas sem medida interna
  - [ ] Resultado registrado no plano + decisão de fluxo: tudo preenchido → Inventário atualizado: CAT-002 e EST-002 → resolvido (E159); faltando → lista das embalagens pendentes devolvida ao dono
- **Evidência a anexar:** Saída das duas consultas antes e depois.
- **Rollback:** Não se aplica (somente leitura).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E160 — Preparar a mudança no banco que permite registrar a retirada de um consentimento

- **Rastreio:** AUT-043; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 7 · depois de: E004 · paralelizável com: E149 a E159, E163 a E170
- **Objetivo de negócio:** O histórico de consentimentos passa a guardar também quando a pessoa voltou atrás.
- **Tipo:** banco-migration · **Risco:** R3 · **Esforço:** P · **Aprovação humana:** sim
- **Decisão pendente:** D06
- **Contexto mínimo:** A tabela foi desenhada para 'revogação é linha nova' (comentário da coluna granted), mas a 20261223160000 criou um índice único por usuário, tipo e versão (consent_logs_user_kind_version_uidx, retrato de 25/12): quem já aceitou uma versão não consegue gravar a retirada da mesma versão. É a lacuna de banco que falta em AUT-043.
- **Escopo — fazer:**
  1. Escrever a migration que troca o índice único por um que valha só para o aceite repetido (ou que inclua o campo granted e a data), com rollback.
  2. Conferir que o segundo aceite da mesma versão continua sem duplicar, como o front espera (src/lib/legal/consent.ts trata o erro 23505).
  3. Ensaiar: aceitar, retirar, aceitar de novo.
- **Escopo — NÃO fazer:** Não mudar o gatilho que proíbe alterar linha; não mexer nas regras de leitura sobrepostas (achado fora de escopo); não apagar linha.
- **Arquivos/objetos esperados:** `supabase/migrations/20261223160000_consent_logs_lgpd.sql`; `src/lib/legal/consent.ts`; `supabase/rollbacks/`; banco: public.consent_logs, índice consent_logs_user_kind_version_uidx, função public.record_consent
- **Checklist de conclusão:**
  - [ ] Reconfirmar: `select indexdef from pg_indexes where indexname='consent_logs_user_kind_version_uidx'` → índice único em (user_id, kind, version)
  - [ ] Ensaio em Postgres descartável: aceite → retirada → novo aceite = 3 linhas; aceite repetido sem retirada = 0 linha nova
  - [ ] Rollback devolve o índice original no ensaio (com aviso se já houver retirada gravada)
  - [ ] `npx vitest run tests/contracts/consent-logs-migration.test.ts` → 0 falhas
  - [ ] PR aberta para o dono; link registrado para E161
  - [ ] Aprovação humana registrada (quem/quando) antes de qualquer merge ou aplicação; sem ela, a PR fica aberta
  - [ ] Inventário atualizado: AUT-043 → parcial (E160); o fechamento depende de E161, E162
- **Evidência a anexar:** Link da PR e saída do ensaio.
- **Rollback:** Fechar a PR; nada foi aplicado.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E161 — Aplicar a mudança que permite registrar a retirada de consentimento

- **Rastreio:** AUT-043; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 7 · depois de: E016, E160 · paralelizável com: E149 a E151, E153, E155 a E159, E163, E165 a E169
- **Objetivo de negócio:** O banco passa a aceitar a retirada, pronto para a tela.
- **Tipo:** banco-aplicacao · **Risco:** R3 · **Esforço:** P · **Aprovação humana:** sim
- **Decisão pendente:** D06
- **Contexto mínimo:** Aplica a migration de E160. A tabela tinha 3 linhas no retrato de 25/12, então a troca do índice é imediata.
- **Escopo — fazer:**
  1. Registrar contagem de linhas e a definição do índice atual.
  2. Aprovação do dono, merge e aplicação pelo workflow.
  3. Conferir o índice novo e o aceite no login.
- **Escopo — NÃO fazer:** Não gravar retirada em nome de usuário real para testar.
- **Arquivos/objetos esperados:** `.github/workflows/db-apply-migration.yml`; `supabase/MIGRATIONS_SYNC_LOG.md`; banco: public.consent_logs
- **Checklist de conclusão:**
  - [ ] Estado anterior registrado (contagem e definição do índice)
  - [ ] Aprovação humana registrada (quem/quando)
  - [ ] PR de E160 mergeada na main
  - [ ] Run do db-apply-migration.yml = success (id registrado) e versão no ledger
  - [ ] Definição do índice em pg_indexes igual à da migration
  - [ ] Produção: um login normal depois da aplicação não mostra erro e não duplica aceite da mesma versão
  - [ ] Inventário atualizado: AUT-043 → parcial, falta a tela (E162)
- **Evidência a anexar:** Id do run, índice antes/depois.
- **Rollback:** Rollback da versão pelo mesmo workflow.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E162 — Dar ao usuário a tela para ver e retirar os consentimentos que deu

- **Rastreio:** AUT-043; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 7 · depois de: E161 · paralelizável com: E149 a E159, E163 a E170
- **Objetivo de negócio:** O usuário exerce um direito que o documento de LGPD já promete.
- **Tipo:** codigo-front · **Risco:** R1 · **Esforço:** M · **Aprovação humana:** não
- **Decisão pendente:** D06
- **Contexto mínimo:** record_consent já recebe a retirada (granted = false) e o banco a aceita depois de E161. src/services/consentService.ts tem listMyConsents (:73) sem nenhuma tela. docs/LGPD.md:19 já anuncia a revogação. O bloqueio por falta de aceite (ConsentGate) existe e consulta src/lib/legal/consent.ts.
- **Escopo — fazer:**
  1. Acrescentar ao menu do usuário, ao lado de "anonimizar conta", a tela "Meus consentimentos" com histórico por tipo, versão e data.
  2. Botão "Retirar", com aviso do efeito decidido em D06, gravando pela função existente.
  3. Fazer o ConsentGate considerar a linha mais recente, de modo que a retirada volte a pedir o aceite.
  4. Testes: listar, retirar, voltar a aceitar.
- **Escopo — NÃO fazer:** Não criar tabela, coluna ou regra de acesso; não coletar tipo novo de consentimento; não ligar a retirada à anonimização.
- **Arquivos/objetos esperados:** `src/services/consentService.ts`; `src/lib/legal/consent.ts`; `src/hooks/legal/useConsentGate.ts`; `src/components/legal/ConsentGate.tsx`; `src/components/layout/Header.tsx`; banco: public.consent_logs, função public.record_consent
- **Checklist de conclusão:**
  - [ ] `npx vitest run src/services/__tests__/consentService.test.ts` e os testes novos da tela → 0 falhas
  - [ ] PR mergeada na main
  - [ ] Deploy de produção confirmado (id/URL registrado)
  - [ ] Produção, com conta de teste: retirar o consentimento cria 1 linha com granted = false em consent_logs
  - [ ] Produção: no acesso seguinte da mesma conta, o aceite é pedido de novo
  - [ ] Inventário atualizado: AUT-043 → resolvido (E162)
- **Evidência a anexar:** Link da PR, id do deploy, contagem em consent_logs.
- **Rollback:** Reverter a PR; as linhas gravadas permanecem.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E163 — Embalagem do kit — preparar a migration do contrato de embalagem (carga máxima, fechamento, tampa/berço, mínimo)

- **Rastreio:** KIT-013, KIT-058, KIT-008, KIT-040; origem 11/10: A03:KM2-035
- **Onda / ordem:** Onda 7 · depois de: E012, E095 · paralelizável com: E149 a E158, E160 a E162, E166 a E170
- **Objetivo de negócio:** A caixa do kit passa a ter dados que dá para confiar: quanto peso aguenta, como fecha e a partir de quantas unidades pode ser vendida.
- **Tipo:** banco-migration · **Risco:** R3 · **Esforço:** M · **Aprovação humana:** sim
- **Decisão pendente:** D02
- **Contexto mínimo:** `packagings` (~10 linhas) não tem coluna de carga, fechamento, tampa/berço nem mínimo. O kit lê as caixas de produtos pela view pública (`KIT_PACKAGING_SELECT`, que inclui `box_weight_kg`) e deriva `maxWeight` desse campo (`src/hooks/kit-builder/useKitBuilderTransformers.ts:107-114`); o servidor usa o mesmo `box_weight_kg` em `create_kit_quote_transactional`. A auditoria registra valores impossíveis nesse campo (15 kg numa caixa de 37 g). D1 (21/11) fixou `box_weight_kg` como fonte da carga (`src/lib/kit-builder/types.ts:419`); faltam o dado confiável (D2) e o contrato de fechamento. KIT-040 tem evidência omitida: pelo título público resta só o dado de carga; a confirmação vem da E012. **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5528 (Suítes SQL no gate.).
- **Escopo — fazer:**
  1. Com a resposta de D02: decidir onde moram os campos (em `products`, onde o kit e o servidor já leem, ou em `packagings` com vínculo) ⚠ confirmar na execução.
  2. Migration com os campos novos (nulo = não informado), CHECK de faixa plausível para a carga e exposição só do necessário na view pública.
  3. Bloco de rollback, casos novos em `tests/sql/kit-quote` e PR aberta para o dono.
- **Escopo — NÃO fazer:** Não corrigir valor de carga por heurística; não deduzir fechamento pelo nome da caixa; não aplicar; não apagar `box_weight_kg`.
- **Arquivos/objetos esperados:** `supabase/migrations/<nova>_kit_contrato_embalagem.sql` ⚠ confirmar; `src/hooks/kit-builder/useKitBuilderQueries.ts`; `src/hooks/kit-builder/useKitBuilderTransformers.ts`; `src/lib/kit-builder/types.ts`; `docs/decisoes/KIT_MAKER_D1_D8.md` ⚠ confirmar; banco: public.packagings, public.products (box_weight_kg), public.v_products_public, public.create_kit_quote_transactional
- **Checklist de conclusão:**
  - [ ] Reconfirmar: `SELECT count(*) FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'packagings' AND column_name ~* 'clos|fech|tamp|lid|max_load|carga';` → 0 (se > 0, ajustar o escopo com a prova).
  - [ ] `SELECT count(*) AS com_carga, max(box_weight_kg) AS maior FROM public.products WHERE box_weight_kg IS NOT NULL;` → valores registrados (base para o CHECK).
  - [ ] Resposta do dono registrada: linhas D1 e D2 de `docs/decisoes/KIT_MAKER_D1_D8.md` com estado 'decidida'.
  - [ ] `ls supabase/migrations | grep -c kit_contrato_embalagem` → 1 e `grep -c -i rollback supabase/migrations/*kit_contrato_embalagem*.sql` → ≥ 1.
  - [ ] `npm run test:kit-quote:postgres` → todos os casos PASS.
  - [ ] `gh pr checks <PR>` → 'Gate Final - Deploy Ready' = pass.
  - [ ] PR aberta para o dono (número registrado); nada aplicado.
  - [ ] Aprovação humana registrada (quem/quando) antes de qualquer merge ou aplicação; sem ela, a PR fica aberta
  - [ ] Inventário atualizado: KIT-013, KIT-058, KIT-008, KIT-040 → parcial (E163); o fechamento depende de E164, E165
- **Evidência a anexar:** Número da PR verde com migration e rollback.
- **Rollback:** Fechar a PR sem merge.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E164 — Embalagem do kit — aplicar a migration e carregar os dados das caixas entregues pelo dono

- **Rastreio:** KIT-058, KIT-008, KIT-040, KIT-013; origem 11/10: A03:KM2-035
- **Onda / ordem:** Onda 7 · depois de: E016, E163 · paralelizável com: E149 a E151, E153, E155 a E158, E160, E162, E166 a E169
- **Objetivo de negócio:** O aviso de sobrepeso do kit passa a usar a carga real de cada caixa, e não um número que ninguém conferiu.
- **Tipo:** banco-aplicacao · **Risco:** R3 · **Esforço:** M · **Aprovação humana:** sim
- **Decisão pendente:** D02
- **Contexto mínimo:** Aplicação da PR da E163 e carga da planilha do dono (cerca de 10 caixas). A carga entra por migration de dados na mesma esteira, com recibo e com o estado anterior guardado.
- **Escopo — fazer:**
  1. Registrar a aprovação do dono e fazer o merge da PR da E163.
  2. Exportar o estado atual das caixas (id, sku, `box_weight_kg`) para fora do repositório.
  3. Aplicar a migration de estrutura e depois a de dados pelo `db-apply-migration.yml`.
  4. Conferir contagens e o aviso de sobrepeso em produção.
- **Escopo — NÃO fazer:** Não carregar valor que o dono não entregou; não editar linha pelo painel; não usar repair-only.
- **Arquivos/objetos esperados:** `supabase/migrations/<nova>_kit_contrato_embalagem.sql` ⚠ confirmar; `supabase/MIGRATIONS_SYNC_LOG.md`; `.github/workflows/db-apply-migration.yml`; banco: public.packagings, public.products (box_weight_kg), supabase_migrations.schema_migrations
- **Checklist de conclusão:**
  - [ ] Aprovação humana registrada (quem/quando).
  - [ ] Estado anterior/backup registrado: `SELECT id, sku, box_weight_kg FROM public.products WHERE box_weight_kg IS NOT NULL;` exportado fora do repositório (nº de linhas anotado).
  - [ ] PR mergeada na main (sha registrado).
  - [ ] Runs de `db-apply-migration.yml` (estrutura e dados) com conclusion=success (ids registrados).
  - [ ] `SELECT count(*) FROM supabase_migrations.schema_migrations WHERE version IN ('<estrutura>','<dados>');` → 2 e recibos no `supabase/MIGRATIONS_SYNC_LOG.md`.
  - [ ] `SELECT count(*) FROM <tabela dos campos novos> WHERE <coluna de carga> IS NOT NULL;` → igual ao número de caixas da planilha do dono.
  - [ ] Deploy de produção confirmado (id/URL registrado).
  - [ ] Em produção, em /montar-kit: kit mais pesado que a carga da caixa de teste mostra o erro de sobrepeso e kit dentro da carga não mostra (trace registrado).
  - [ ] Inventário atualizado: KIT-058 → resolvido (E164); KIT-008 → resolvido (E164); KIT-040 → resolvido (E164); KIT-013 segue aberto até a E165.
- **Evidência a anexar:** Ids dos runs, linhas do ledger, recibos, contagem carregada e trace do aviso de sobrepeso.
- **Rollback:** Aplicar o bloco de rollback pelo mesmo workflow e restaurar os valores a partir da exportação guardada.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E165 — Embalagem do kit — usar fechamento, tampa/berço e mínimo da embalagem na escolha da caixa

- **Rastreio:** KIT-013; origem 11/10: A03:KM2-035
- **Onda / ordem:** Onda 7 · depois de: E164 · paralelizável com: E149 a E158, E160 a E162, E166 a E170
- **Objetivo de negócio:** O vendedor filtra e escolhe a caixa pelo tipo de fechamento e já vê o mínimo da embalagem, em vez de descobrir depois com o comercial.
- **Tipo:** codigo-front · **Risco:** R1 · **Esforço:** M · **Aprovação humana:** não
- **Decisão pendente:** D02
- **Contexto mínimo:** Só roda se a decisão incluir fechamento, tampa e mínimo (opção A). Depois da E164 os campos existem no banco; o select das caixas (`KIT_PACKAGING_SELECT`), o transformer e o seletor (`BoxSelector.tsx`) ainda não os leem. O plano original cita `closure` em `BoxFilters` (`src/lib/kit-builder/types.ts`) sem consumidor ⚠ confirmar na execução. **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5590 (Mexe no kit-builder; arquivos diferentes.).
- **Escopo — fazer:**
  1. Incluir os campos novos no select liberado e no transformer.
  2. Filtro e selo de fechamento no seletor de caixas, ocultos enquanto todos os valores forem nulos.
  3. Aviso de mínimo da embalagem quando a quantidade do kit for menor.
  4. Testes de componente e de transformer.
- **Escopo — NÃO fazer:** Não deduzir fechamento pelo nome; não mostrar selo sem dado; não pedir coluna restrita.
- **Arquivos/objetos esperados:** `src/hooks/kit-builder/useKitBuilderQueries.ts`; `src/hooks/kit-builder/useKitBuilderTransformers.ts`; `src/lib/kit-builder/types.ts`; `src/components/kit-builder/BoxSelector.tsx`; banco: public.v_products_public
- **Checklist de conclusão:**
  - [ ] Reconfirmar no HEAD: `grep -c -i -E 'closure|fechamento' src/hooks/kit-builder/useKitBuilderQueries.ts` → 0 (se > 0, conferir e fechar como 'resolvido por terceiros' com o sha).
  - [ ] Depois da mudança: o mesmo grep → ≥ 1.
  - [ ] `npx vitest run src/components/kit-builder src/lib/kit-builder` → 0 falhas, com os casos novos de filtro e de mínimo.
  - [ ] `npm run check:select-columns` → exit 0.
  - [ ] `npm run typecheck` → exit 0.
  - [ ] PR mergeada na main.
  - [ ] Deploy de produção confirmado (id/URL registrado).
  - [ ] Em produção, em /montar-kit: o filtro de fechamento aparece e reduz a lista de caixas; kit abaixo do mínimo da embalagem mostra o aviso (trace registrado).
  - [ ] Inventário atualizado: KIT-013 → resolvido (E165).
- **Evidência a anexar:** PR mergeada, id do deploy e trace do filtro.
- **Rollback:** Reverter a PR (os campos ficam no banco, sem uso).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E166 — Ampliar o noturno para a bateria de testes de tela e ajustar o limite de tempo

- **Rastreio:** CI-011, TST-022; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 7 · depois de: E097, E106 · paralelizável com: E149 a E165, E167 a E170
- **Objetivo de negócio:** Regressão de tela fora dos 7 arquivos de hoje (orçamento, estoque, revista) passa a ser vista na manhã seguinte.
- **Tipo:** ci-workflow · **Risco:** R3 · **Esforço:** M · **Aprovação humana:** sim
- **Decisão pendente:** D39
- **Contexto mínimo:** Anexo A l.178 (CI-011): o noturno cobre poucos specs com limite de 20 min e a bateria completa (e2e.yml) está desligada. No HEAD: lista em nightly-full.yml:145-152 (e2e/flows/p0 + 7 specs de 581), `timeout-minutes: 20` em :104, 2 shards. Só faz sentido depois do noturno verde (E097) e com a opção (A) da decisão; a opção (B) troca esta etapa por religar o e2e.yml em agendamento.
- **Escopo — fazer:**
  1. Com 3 noites verdes, acrescentar à lista um grupo de specs por vez (começando pelos fluxos de orçamento somente leitura), medindo duração e falhas por dispatch.
  2. Subir `timeout-minutes` do job de E2E para a classe de noturno (≤ 60) e ajustar o número de shards à duração medida.
  3. Registrar em docs/agentes/ci-gates.md o que o noturno cobre e que PR só tem smoke + fluxos críticos.
  4. PR fica aberta para o dono.
- **Escopo — NÃO fazer:** Não incluir spec que grava em produção (depende de D01). Não religar e2e.yml nesta etapa. Não usar `continue-on-error`. Não subir `test-results/` com trace.
- **Arquivos/objetos esperados:** `.github/workflows/nightly-full.yml`; `docs/agentes/ci-gates.md`; `.github/workflows/e2e.yml`
- **Checklist de conclusão:**
  - [ ] Reconfirmar no HEAD: `sed -n '142,156p' .github/workflows/nightly-full.yml` → lista atual registrada; se já cobrir as suítes planejadas, fechar como 'resolvido por terceiros'.
  - [ ] `npx --yes actionlint .github/workflows/nightly-full.yml` → exit 0 e `node scripts/check-workflow-contracts.mjs --gate` → exit 0.
  - [ ] Run por dispatch na branch: todos os shards = success, duração de cada um registrada (< limite configurado).
  - [ ] Aprovação humana registrada (quem/quando).
  - [ ] PR mergeada na main.
  - [ ] Deploy de produção confirmado ou registrado como ignorado pelo porteiro (id do deployment).
  - [ ] 3 runs agendados seguidos do nightly-full com `conclusion: success` depois do merge (ids e nº de testes executados registrados).
  - [ ] Inventário atualizado: CI-011 → resolvido (E166)
  - [ ] Inventário atualizado: TST-022 → resolvido (E166)
- **Evidência a anexar:** Link da PR e ids dos runs com contagem de testes.
- **Rollback:** Reverter o commit: o noturno volta à lista de hoje.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E167 — Enviar o backup semanal para o destino privado escolhido pelo dono

- **Rastreio:** INF-003; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 7 · depois de: E080 · paralelizável com: E149 a E156, E158 a E166, E169, E170
- **Objetivo de negócio:** Passa a existir uma cópia dos dados fora do Supabase e fora do GitHub, de onde dá para restaurar a loja.
- **Tipo:** ci-workflow · **Risco:** R3 · **Esforço:** P · **Aprovação humana:** sim
- **Decisão pendente:** D16
- **Contexto mínimo:** Depois de E080 o workflow gera e valida o dump, mas não guarda. O item pede cópia fora do Supabase (catálogo INF-003: 'pg_dump para R2/S3'). O destino e a credencial são do dono. Segredo novo em workflow exige linha em docs/ci/SEGREDOS.md (Gate 1.14).
- **Escopo — fazer:**
  1. Com a resposta do dono: acrescentar o passo de envio para o bucket privado (ou a criptografia com a chave pública do dono, se for essa a opção).
  2. Documentar o segredo novo em docs/ci/SEGREDOS.md e o procedimento de restauração em docs/db/BACKUP_STATUS.md.
  3. Abrir PR e deixá-la para o dono; depois do merge, disparar um run e conferir o objeto no destino.
- **Escopo — NÃO fazer:** Não usar artifact do Actions nem commit para guardar dump. Não criar o bucket nem a credencial (é do dono). Não imprimir a credencial.
- **Arquivos/objetos esperados:** `.github/workflows/db-data-backup.yml`; `docs/ci/SEGREDOS.md`; `docs/db/BACKUP_STATUS.md`
- **Checklist de conclusão:**
  - [ ] Decisão D16 registrada (opção, data, quem)
  - [ ] node scripts/check-secrets-inventory.mjs --gate → exit 0
  - [ ] grep -n 'upload-artifact' .github/workflows/db-data-backup.yml → 0 ocorrências de envio do dump em claro
  - [ ] Aprovação humana registrada (quem/quando) na PR
  - [ ] PR mergeada na main
  - [ ] Deploy de produção confirmado (id/URL registrado) do commit do merge
  - [ ] Run de db-data-backup.yml = success e listagem do destino mostrando o arquivo do dia com o mesmo SHA-256 do resumo do run
  - [ ] Inventário atualizado: INF-003 → resolvido (E167)
- **Evidência a anexar:** Link da PR, id do run e a listagem do destino (nome, tamanho, SHA-256).
- **Rollback:** git revert do squash; o workflow volta a só validar a restauração. O objeto já enviado é apagado pelo dono no destino.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E168 — Ligar o aviso de queda, deploy com erro, rotina falhando e backup falhando no canal escolhido pelo dono

- **Rastreio:** INF-009, NOT-001, NOT-002; origem 11/10: A08:CI-043, A09:PC-020
- **Onda / ordem:** Onda 7 · depois de: E079, E080 · paralelizável com: E149 a E166, E169, E170
- **Objetivo de negócio:** Quando a loja cai ou uma rotina para, alguém fica sabendo na hora. Nas quedas de 17, 22 e 24–25/12 o único registro foi uma issue no GitHub que abriu e fechou sozinha.
- **Tipo:** ci-workflow · **Risco:** R3 · **Esforço:** M · **Aprovação humana:** sim
- **Decisão pendente:** D31
- **Contexto mínimo:** Anexo A l.269 tem a evidência omitida, mas o mesmo item está descrito em documento público do repositório, docs/pendencias/_p1-revalidado-2026-12-02.md:2163-2170, e é só dele (e da medição de hoje) que esta etapa parte — por isso não fica bloqueada pelo anexo privado. O documento diz: nenhum dos 25 segredos do repositório é de aviso; o passo de aviso já existe e não faz nada sem o segredo (prod-health.yml:161 e branch-protection-sentinel.yml:230-245, com SENTINEL_SLACK_WEBHOOK); quatro workflows estavam desligados à mão; alternativa sem Slack é e-mail com o RESEND_API_KEY que consta na lista de segredos. Medição de 25/12 (gh api actions/workflows): deployment-failure-alert.yml, prod-health.yml, branch-protection-sentinel.yml e sentinel-self-test.yml seguem 'disabled_manually'; ativos e relevantes: uptime-monitor.yml (abre e fecha issue pela action local .github/actions/ci-issue, l.72-95), cron-failure-report.yml e db-data-backup.yml. A lista de segredos não é legível desta sessão (proxy 403). Religar workflow desligado e cadastrar segredo são ações do dono no painel.
- **Escopo — fazer:**
  1. Reconfirmar o estado dos workflows e a decisão do dono (canal e nome do segredo).
  2. Criar uma action local de aviso (ex.: .github/actions/notify) que envia a mensagem pelo canal escolhido e não faz nada, sem falhar o job, quando o segredo não existe.
  3. Chamar a action no caminho de falha de uptime-monitor.yml (quando algum probe falha), cron-failure-report.yml (quando há rotina falhando) e db-data-backup.yml (quando o backup falha); texto curto com o que caiu, desde quando e o link do run.
  4. Enviar também o aviso de recuperação no uptime-monitor.yml.
  5. db-apply-migration.yml (citado na correção pública) fica para 'Próximos passos' se houver PR aberta tocando o arquivo.
  6. Depois que o dono religar deployment-failure-alert.yml no painel, conferir o estado pela API.
- **Escopo — NÃO fazer:** Não escrever segredo, URL de webhook nem e-mail pessoal no repositório. Não religar workflow pela API ou CLI (é ação do dono). Não remover o aviso por issue que já existe. Não avisar em PR de fork nem em run de teste. Não criar canal que o dono não escolheu.
- **Arquivos/objetos esperados:** `.github/actions/notify/action.yml` ⚠ confirmar; `.github/workflows/uptime-monitor.yml`; `.github/workflows/cron-failure-report.yml`; `.github/workflows/db-data-backup.yml`; `.github/workflows/deployment-failure-alert.yml`; `docs/ci/SEGREDOS.md`
- **Checklist de conclusão:**
  - [ ] Reconfirmar: gh api repos/adm01-debug/Promo_Gifts_V4/actions/workflows --paginate --jq '.workflows[]|select(.path|test("deployment-failure-alert|prod-health"))|.path+" "+.state' → em 25/12 os dois saem 'disabled_manually'; e decisão D31 respondida (canal e nome do segredo registrados)
  - [ ] rg -l 'uses: ./.github/actions/notify' .github/workflows → uptime-monitor.yml, cron-failure-report.yml e db-data-backup.yml
  - [ ] npx --yes actionlint .github/workflows/uptime-monitor.yml .github/workflows/cron-failure-report.yml .github/workflows/db-data-backup.yml → 0 erros
  - [ ] node scripts/check-workflow-contracts.mjs → exit 0; node scripts/check-secrets-inventory.mjs --gate → exit 0 (segredo novo listado em docs/ci/SEGREDOS.md, só o nome)
  - [ ] Aprovação humana registrada (quem/quando) na PR
  - [ ] PR mergeada na main
  - [ ] Deploy de produção confirmado (id/URL registrado) — a mudança é só de CI: registrar o primeiro run agendado de uptime-monitor.yml depois do merge
  - [ ] Dono cadastrou o segredo do canal (nome e data registrados; valor nunca) e religou deployment-failure-alert.yml: a mesma consulta do 1º item devolve 'active' para ele
  - [ ] Aviso de teste recebido pelo dono no canal escolhido, disparado por workflow_dispatch de uptime-monitor.yml (id do run e horário do recebimento registrados)
  - [ ] Inventário atualizado: INF-009, NOT-001 e NOT-002 → resolvido (E168)
- **Evidência a anexar:** Link da PR, id do run de teste, confirmação do dono de que o aviso chegou e estado 'active' do workflow religado.
- **Rollback:** git revert do squash; ou, sem PR, o dono apaga o segredo do canal (a action volta a não fazer nada).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E169 — Preparar a carga das alíquotas de IPI confirmadas pelo contador

- **Rastreio:** CAT-008; origem 11/10: A07:IN-040
- **Onda / ordem:** Onda 7 · depois de: E054 · paralelizável com: E149, E150, E152 a E168
- **Objetivo de negócio:** Imposto do orçamento e da venda passa a sair da tabela oficial conferida pelo contador.
- **Tipo:** banco-migration · **Risco:** R3 · **Esforço:** P · **Aprovação humana:** sim
- **Decisão pendente:** D13
- **Contexto mínimo:** Anexo A l.168: depois de o contador confirmar, aplicar por migration. Entrada: lista da SQL B da E054 devolvida com as alíquotas e a versão da TIPI.
- **Escopo — fazer:**
  1. Receber a planilha do contador (NCM, alíquota, versão da TIPI) e conferir que cobre todos os NCM da lista da E054
  2. Migration de dados + rollback: UPDATE em public.ncm_codes (ipi_rate e source = 'tipi_<ano>') só onde ipi_rate é nulo, com tabela _backup_ncm_codes_<data> na própria migration
  3. PR aberta para o dono
- **Escopo — NÃO fazer:** Não inferir alíquota; não alterar NCM que já tem valor; não mexer no IPI por variação (20261225200000).
- **Arquivos/objetos esperados:** `supabase/migrations/<versão>_ncm_ipi_tipi.sql` ⚠ confirmar; `supabase/rollbacks/<versão>_rollback.sql` ⚠ confirmar; banco: public.ncm_codes (ipi_rate, source)
- **Checklist de conclusão:**
  - [ ] Reconfirmação: SQL A da E054 refeita; se sem_ipi = 0, a etapa fecha como 'resolvido por terceiros'
  - [ ] Planilha do contador anexada, com versão da TIPI e data
  - [ ] Todo NCM da migration existe na planilha (conferência automática registrada)
  - [ ] Gate 1.3 verde; rollback e backup presentes
  - [ ] Aprovação humana registrada (quem/quando)
  - [ ] PR mergeada na main
  - [ ] Inventário atualizado: CAT-008 → em aplicação (E170)
- **Evidência a anexar:** Link da PR, planilha e saída da conferência.
- **Rollback:** Fechar a PR; nada aplicado nesta etapa.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E170 — Aplicar a carga de IPI e conferir a tabela de NCM em produção

- **Rastreio:** CAT-008; origem 11/10: A07:IN-040
- **Onda / ordem:** Onda 7 · depois de: E016, E169 · paralelizável com: E149 a E151, E153, E155 a E160, E162, E163, E165 a E168
- **Objetivo de negócio:** Some o risco de imposto errado nos produtos ligados aos NCM sem alíquota.
- **Tipo:** banco-aplicacao · **Risco:** R3 · **Esforço:** P · **Aprovação humana:** sim
- **Decisão pendente:** D13
- **Contexto mínimo:** Aplicação da migration da E169 pelo workflow oficial.
- **Escopo — fazer:**
  1. Disparar db-apply-migration.yml com a versão; aguardar aprovação e post-check
  2. Registrar o recibo e repetir as SQL A e B da E054
- **Escopo — NÃO fazer:** Não aplicar por MCP; não corrigir valor à mão depois da carga.
- **Arquivos/objetos esperados:** `.github/workflows/db-apply-migration.yml`; `supabase/MIGRATIONS_SYNC_LOG.md`; banco: public.ncm_codes, supabase_migrations.schema_migrations
- **Checklist de conclusão:**
  - [ ] Aprovação humana registrada (quem/quando)
  - [ ] Estado anterior/backup registrado (tabela _backup_ncm_codes_<data> criada)
  - [ ] Deploy de produção confirmado (id/URL registrado): run do db-apply-migration.yml com sucesso e versão no ledger
  - [ ] PR mergeada na main (recibo em supabase/MIGRATIONS_SYNC_LOG.md)
  - [ ] Produção: SQL B da E054 → 0 linhas (nenhum NCM sem IPI com produto ativo)
  - [ ] Inventário atualizado: CAT-008 → resolvido (E170)
- **Evidência a anexar:** Id da run, recibo e saída das consultas.
- **Rollback:** Aplicar o rollback pelo workflow (restaura ipi_rate e source a partir do backup).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E171 — Verificação da onda 7: começar o que nunca começou

- **Rastreio:** 21 IDs — AUT-043, BD-010, CAT-002, CAT-007, CAT-008, CI-011, EST-002, EST-003, INF-001, INF-003, INF-009, INF-010, KIT-008, KIT-013, KIT-036, KIT-040, KIT-058, NOT-001, NOT-002, TST-015, TST-022
- **Onda / ordem:** Onda 7 · depois de: E149 a E170 (concluídas ou marcadas ⛔) · paralelizável com: nenhuma
- **Objetivo de negócio:** O dono sabe o que a onda 7 entregou de verdade, com prova, e o que ficou parado e por quê.
- **Tipo:** verificacao · **Risco:** R0 · **Esforço:** P · **Aprovação humana:** não
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Fecha a onda 7 (E149 a E170). Etapa bloqueada por decisão, por anexo privado ou por PR de terceiro não segura a onda: ela entra no relatório como ⛔, com o motivo, e a onda seguinte começa.
- **Escopo — fazer:**
  1. Para cada etapa concluída de E149 a E170, repetir o último item de comportamento do checklist dela.
  2. Conferir se a linha da etapa no CSV e os IDs na matriz estão com o mesmo estado.
  3. Escrever o resumo da onda em até 10 linhas, em linguagem de negócio.
- **Escopo — NÃO fazer:** Não corrigir falha encontrada: reabrir a etapa como ↩ ou registrar em "Achados fora de escopo".
- **Arquivos/objetos esperados:** `docs/plano-execucao-2026-12-25/PLANO_200_ETAPAS.md`; `docs/plano-execucao-2026-12-25/plano_200_etapas.csv`
- **Checklist de conclusão:**
  - [ ] Tabela E149 a E170 × estado × prova sem célula vazia
  - [ ] `awk -F, 'NR>1' docs/plano-execucao-2026-12-25/plano_200_etapas.csv` das etapas da onda → 0 com status "pendente" ou "em andamento"
  - [ ] Loja em produção responde: `curl -s -o /dev/null -w "%{http_code}" https://www.promogifts.com.br` → 200 (data e hora registradas)
  - [ ] Falhas encontradas: 0, ou cada uma ligada à etapa reaberta
  - [ ] Resultado registrado no plano + decisão de fluxo (seguir para a onda seguinte / reabrir etapa)
  - [ ] Inventário atualizado: cada ID da linha de rastreio com o estado final da onda
- **Evidência a anexar:** Tabela da onda e resumo de até 10 linhas.
- **Rollback:** Não se aplica (somente leitura).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### Onda 8 — Órfãos, resíduos e limpeza

_Ligar ou remover o que ficou solto e limpar o que sobrou._

### E172 — Corrigir recibos, pacotes de aprovação e linhas da auditoria que dizem o contrário do estado real

- **Rastreio:** BD-022, BD-055, B-BD-04, B-X-25, B-X-26, AUT-035, C14-23; origem 11/10: A08:CI-067
- **Onda / ordem:** Onda 8 · depois de: E084 · paralelizável com: E173 a E179, E181 a E189
- **Objetivo de negócio:** Quem lê os pacotes de aprovação, o README da auditoria e o livro de recibos passa a ver o estado real, não o de setembro.
- **Tipo:** docs · **Risco:** R0 · **Esforço:** M · **Aprovação humana:** não
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** docs/arquivo/2026-09/PACOTE_APROVACAO_1_2026-09-16.md:3 e PACOTE_APROVACAO_2_2026-09-17.md:3 ainda dizem 'Nenhuma ação abaixo foi executada', mas as migrations dos dois pacotes estão no ledger (BD-022, BD-055). O README da auditoria (l.136-144) diz que 20260916201000 e 20261013180500 foram 'aplicadas via Management API em 2026-12-04'; o recibo real é da esteira, run 47513809384, em 2026-12-05 11:20 UTC (MIGRATIONS_SYNC_LOG.md:1511), e a l.145 ainda trata a 20261130011644 como não aplicável, embora esteja no ledger (B-BD-04, B-X-25). No livro de recibos, 184 versões já registradas no ledger seguem com 'pendente' (ex.: 20261227130000) e 4 recibos não têm arquivo. Também no anexo A: as linhas AUT-033 e AUT-035 receberam texto de itens do Kit Maker, e a linha P0 da chave de serviço cita issues já fechadas sem recibo. **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5789 (mexe nas mesmas linhas de recibo (13 linhas recuperadas)); #5786 (recibo da 20261223110000); #5662 (recibo da 20261227130000); #5801 (acrescenta linhas no fim do livro de recibos — conflito certo se as duas ficarem abertas); #5781 (rascunho do portão de recibos).
- **Escopo — fazer:**
  1. Acrescentar nos dois pacotes de aprovação uma nota datada com o que foi aplicado, quando e por qual caminho (citando o recibo), sem reescrever o texto histórico.
  2. Corrigir o trecho do README da auditoria (método e data das duas migrations; estado da 20261130011644).
  3. Atualizar os recibos 'pendente' das versões que já estão no ledger, usando a classificação de E084 (aplicada com efeito / registrada sem efeito conferido) e sem inventar executor ou horário.
  4. Registrar a decisão do Bloco 0 como tomada pela autorização de 12/12 citada no livro de recibos; se o dono não reconhecer essa autorização, parar e levar a D11.
  5. Rodar os portões de recibo antes de abrir a PR.
  6. No anexo A, devolver às linhas AUT-033 e AUT-035 o texto do item certo: AUT-033 resolvido (anexo C l.325) e AUT-035 não verificável, ação do dono.
  7. Conferir se o texto trocado já está na linha certa do kit-maker; se faltar, levar para lá.
  8. Trocar a referência das issues fechadas pela decisão D05 e pela etapa E023.
- **Escopo — NÃO fazer:** Não apagar linhas históricas do livro de recibos; não marcar como 'aplicada pela esteira' o que entrou no lote; não tocar em migrations.
- **Arquivos/objetos esperados:** `docs/arquivo/2026-09/PACOTE_APROVACAO_1_2026-09-16.md`; `docs/arquivo/2026-09/PACOTE_APROVACAO_2_2026-09-17.md`; `docs/auditoria-planejado-nao-implementado-2026-11-28/README.md`; `supabase/MIGRATIONS_SYNC_LOG.md`; `scripts/check-migrations-sync-log-gate.mjs`; `scripts/check-migration-receipts.mjs`; `docs/auditoria-planejado-nao-implementado-2026-11-28/revalidacao-2026-12-05/anexo-a-pendentes-p0-p1.md`; `docs/auditoria-planejado-nao-implementado-2026-11-28/revalidacao-2026-12-05/anexo-b-implementado-errado.md`; `docs/auditoria-planejado-nao-implementado-2026-11-28/dominios/auth-rbac-seguranca.md`
- **Checklist de conclusão:**
  - [ ] Reconfirmar a evidência: `rg -n 'Nenhuma ação abaixo foi executada' docs/arquivo/2026-09/PACOTE_APROVACAO_*.md` → 2 ocorrências sem nota de atualização (se já houver nota: fechar a parte como 'resolvido por terceiros')
  - [ ] `rg -n 'Atualização 2026-' docs/arquivo/2026-09/PACOTE_APROVACAO_1_2026-09-16.md docs/arquivo/2026-09/PACOTE_APROVACAO_2_2026-09-17.md` → ≥ 1 ocorrência em cada arquivo
  - [ ] `rg -n 'via Management API em 2026-12-04' docs/auditoria-planejado-nao-implementado-2026-11-28/README.md` → 0 ocorrências
  - [ ] Recibos 'pendente' cuja versão está no ledger (lista de E084) → 0 restantes
  - [ ] `node scripts/check-migrations-sync-log-gate.mjs` → exit 0
  - [ ] Na seção auth-rbac-seguranca do anexo A: `sed -n "6,84p" <anexo-a> | grep -c "print_area_techniques\|useKitBuilderQuote"` → 0
  - [ ] A linha AUT-035 do anexo A cita auto-aprovação de deploy e status nao_verificavel
  - [ ] `rg -n "#2261" docs/auditoria-planejado-nao-implementado-2026-11-28/dominios/auth-rbac-seguranca.md` → a linha diz "fechada sem recibo de rotação"
  - [ ] PR mergeada na main
  - [ ] Inventário atualizado: BD-022, BD-055, B-BD-04, B-X-25 e B-X-26 → resolvido (E172); C14-23 → excluído (é o KIT-033); AUT-035 → segue em D41
- **Evidência a anexar:** Link da PR e saída dos comandos.
- **Rollback:** Reverter a PR de documentação.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E173 — Tirar do Magic Up o import pelo barrel do gerador de mockup (defeito F-18)

- **Rastreio:** MOC-012; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 8 · depois de: E004 · paralelizável com: E172, E174 a E189
- **Objetivo de negócio:** O Magic Up deixa de carregar o gerador de mockup inteiro só para usar um auxiliar; fecha o último defeito técnico listado no item.
- **Tipo:** codigo-front · **Risco:** R1 · **Esforço:** P · **Aprovação humana:** não
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Definição pública do defeito: `docs/MAGIC_UP_AUDITORIA_2026-10-08.md:64` (B F-18). No HEAD, `src/hooks/intelligence/useMagicUpState.ts:13` importa `useProductCustomizationOptionsForMockup` de `@/hooks/mockup` (barrel `src/hooks/mockup/index.ts`, que reexporta 3 módulos); a função mora em `src/hooks/mockup/useMockupTechniques.ts`. E-4 e E-8 do mesmo item já estão corrigidos (PR #4825 e MOC-004). As 6 decisões de negócio seguem em D71. A evidência da auditoria para MOC-012 é omitida; bloqueada_por_anexo_privado=false porque o defeito está descrito em documento público do próprio repositório — a parte omitida é conferida na E012. **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5705 (Rascunho que toca `useMagicUpState.ts` e `MockupConfigPanel.tsx`; risco de conflito no mesmo arquivo.). Estado conferido em 25/12: #4825 mergeada.
- **Escopo — fazer:**
  1. Trocar o import para o módulo direto (`@/hooks/mockup/useMockupTechniques`).
  2. Conferir que não sobra import do barrel nas pastas do Magic Up.
- **Escopo — NÃO fazer:** Não mexer no barrel (outros módulos usam); não alterar o comportamento do Magic Up; não tocar nas decisões 3.1 a 3.6.
- **Arquivos/objetos esperados:** `src/hooks/intelligence/useMagicUpState.ts`; `src/hooks/mockup/useMockupTechniques.ts`; `src/hooks/mockup/index.ts`; `docs/MAGIC_UP_AUDITORIA_2026-10-08.md`
- **Checklist de conclusão:**
  - [ ] Reconfirmar no HEAD: `grep -c "from '@/hooks/mockup'" src/hooks/intelligence/useMagicUpState.ts` → 1 (se 0, fechar como 'resolvido por terceiros' com o sha).
  - [ ] Depois da mudança: `grep -rl "from '@/hooks/mockup'" src/hooks/intelligence src/pages/magic-up src/components/magic-up | wc -l` → 0.
  - [ ] `npx vitest run src/hooks/intelligence` → 0 falhas.
  - [ ] `npm run typecheck` → exit 0.
  - [ ] `npm run check:chunk-cycles` → exit 0.
  - [ ] PR mergeada na main.
  - [ ] Deploy de produção confirmado (id/URL registrado).
  - [ ] Em produção, /magic-up abre e lista as técnicas do produto escolhido, sem erro no console (trace registrado).
  - [ ] Inventário atualizado: MOC-012 → parcial (E-4, E-8 e F-18 fechados; restam as 6 decisões em D71).
- **Evidência a anexar:** PR mergeada, id do deploy e trace de /magic-up.
- **Rollback:** Reverter a PR.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E174 — Tirar da documentação a integração Bitrix e a aprovação por link, que não existem mais

- **Rastreio:** CRM-016, CRM-017, CRM-003, CRM-004, ORC-008; origem 11/10: A01:RP-016, A02:FD-018, A06:DB-041, A07:IN-042, A09:PCB-029, A01:RP-001
- **Onda / ordem:** Onda 8 · depois de: E004 · paralelizável com: E172, E173, E175, E177 a E183, E185 a E189
- **Objetivo de negócio:** README e documentos de funcionalidades deixam de prometer sincronização com Bitrix e aprovação do cliente por link, desligadas por decisão do dono.
- **Tipo:** docs · **Risco:** R0 · **Esforço:** P · **Aprovação humana:** não
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Decisões já registradas: o Bitrix24 sai (docs/integracoes/BITRIX24-SUBSTITUICAO.md:3-6) e aprovação, recusa e pedido ficam no Promo Champions (src/lib/quotes/champions-ownership.ts:1-13, 13/12). Confirmado em 25/12 que ainda anunciam o contrário: README.md:58, :74, :113, :448 e :463 (Bitrix) e :39 e :368 ('aprovação do cliente', 'via link público com token único'); docs/API.md:36-52, :98 e :104 (endpoint bitrix-sync); docs/FUNCIONALIDADES_E_FERRAMENTAS.md:433-437, :461-468 (página, hooks e tabelas de sincronização que nunca existiram — CRM-017), :825-828, :1108, :1133, :1206 e :1274; recovery/agent-db/DECISIONS.md:475-478 (Decision 012, 'PLANEJADA' — origem de CRM-003 e CRM-004). Nenhuma PR aberta toca README.md nem docs/API.md. **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5787 (remove a aba, os segredos e a CSP do Bitrix (E3/E4); mesma limpeza, do lado do código); #5767 (acrescenta o documento do plano E1–E8; evitar editar os mesmos arquivos de docs).
- **Escopo — fazer:**
  1. README.md: reescrever as 5 menções a Bitrix para 'CRM Promo interno + Promo Champions'; nas l.39 e 368, trocar a promessa de aprovação por link por 'a aprovação do cliente acontece no Promo Champions'.
  2. docs/API.md: remover a seção bitrix-sync (l.36-52) e as linhas 98 e 104; atualizar o índice se houver.
  3. docs/FUNCIONALIDADES_E_FERRAMENTAS.md: nas faixas citadas, apagar as linhas de tela, hooks e tabelas Bitrix e deixar 1 linha 'removido — ver docs/integracoes/BITRIX24-SUBSTITUICAO.md'.
  4. recovery/agent-db/DECISIONS.md: acrescentar à Decision 012 uma nota datada 'Fases C.2 e C.3 canceladas — o Bitrix sai', com o link; não reescrever o histórico.
  5. Releitura final: `rg -n -i "bitrix" README.md docs/API.md docs/FUNCIONALIDADES_E_FERRAMENTAS.md` e conferir cada sobra.
- **Escopo — NÃO fazer:** Não tocar código, segredos, CSP nem a aba Bitrix (é a PR #5787); não apagar BITRIX24-SUBSTITUICAO.md nem documentos de arquivo/histórico.
- **Arquivos/objetos esperados:** `README.md`; `docs/API.md`; `docs/FUNCIONALIDADES_E_FERRAMENTAS.md`; `recovery/agent-db/DECISIONS.md`; `docs/integracoes/BITRIX24-SUBSTITUICAO.md`
- **Checklist de conclusão:**
  - [ ] `rg -n -i "bitrix" README.md` → 0 ocorrências
  - [ ] `rg -n -i "bitrix" docs/API.md` → 0 ocorrências
  - [ ] `rg -n "link público com token" README.md` → 0 ocorrências
  - [ ] `rg -n "BitrixSyncPageV2|useBitrixSync" docs/FUNCIONALIDADES_E_FERRAMENTAS.md` → 0 ocorrências
  - [ ] `rg -n "BITRIX24-SUBSTITUICAO" docs/FUNCIONALIDADES_E_FERRAMENTAS.md recovery/agent-db/DECISIONS.md` → 1 ou mais em cada arquivo
  - [ ] CI da PR verde (id do run registrado)
  - [ ] PR mergeada na main
  - [ ] Inventário atualizado: CRM-017, CRM-003 e CRM-004 → resolvido (E174); CRM-016 → parte de documentação feita (fecha em E176); ORC-008 → parte de documentação feita (resto em E184)
- **Evidência a anexar:** Link da PR; saída dos comandos rg.
- **Rollback:** Reverter a PR (só documentos).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E175 — Atualizar o guia dos testes P0: a ponte do CRM existe, e o mapa de testes está incompleto

- **Rastreio:** B-CRM-03, DOC-363; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 8 · depois de: E004 · paralelizável com: E172 a E174, E176 a E189
- **Objetivo de negócio:** Quem lê o guia dos testes críticos deixa de concluir que a ponte do CRM não existe e que não precisa ser testada.
- **Tipo:** docs · **Risco:** R0 · **Esforço:** P · **Aprovação humana:** não
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** B-CRM-03 (anexo B). Os testes já foram corrigidos: tests/p0/edge-functions-failing.test.ts:232-238 viraram it.todo com o motivo verdadeiro. O guia ficou para trás — confirmado em 25/12: tests/p0/README.md:9 traz o estado de 2026-12-04; a l.16 dá 21 casos + 2 it.todo para webhooks-resilience.test.ts, que hoje tem 5 casos e nenhum todo (as funções Bitrix saíram em #5657); as l.17 e 21 dizem que a ponte crm-db-bridge foi 'descomissionada' e as l.41-43 que foi 'removida do sistema', mas a função existe em supabase/functions/crm-db-bridge. **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5807 (acrescenta a suíte da fila de reenvio; se entrar antes, citar no guia); #5560 (mesmos arquivos da #5807).
- **Escopo — fazer:**
  1. Rodar `npx vitest run tests/p0` e copiar para a tabela os números reais por arquivo (aprovados, skip, todo).
  2. Trocar a data do estado e reescrever as linhas que dizem que crm-db-bridge foi removida: a ponte existe; os testes pendentes estão como it.todo com o motivo.
  3. Na linha de webhooks-resilience, registrar que os casos das funções Bitrix saíram com #5657 e que a prova da fila de reenvio está em PR aberta (D15).
  4. Completar a tabela de mapeamento: uma linha por arquivo de tests/p0/*.test.* e por spec de e2e/flows/p0/*.spec.ts, com traço onde não houver par.
- **Escopo — NÃO fazer:** Não alterar testes; não reativar it.todo; não mexer em workflows.
- **Arquivos/objetos esperados:** `tests/p0/README.md`; `tests/p0/edge-functions-failing.test.ts`; `tests/p0/webhooks-resilience.test.ts`
- **Checklist de conclusão:**
  - [ ] `rg -n "removidas do sistema|descomissionada" tests/p0/README.md` → 0 ocorrências
  - [ ] `rg -n "2026-12-04" tests/p0/README.md` → 0 ocorrências
  - [ ] A linha de resumo do guia traz os mesmos totais da saída de `npx vitest run tests/p0` anexada à PR
  - [ ] CI da PR verde (id do run registrado)
  - [ ] PR mergeada na main
  - [ ] `rg -c '0[6-9]-|critical-audit' tests/p0/README.md` → 5 ou mais
  - [ ] `for f in tests/p0/*.test.*; do rg -qF $(basename $f) tests/p0/README.md || echo FALTA $f; done` → nenhuma linha FALTA
  - [ ] Inventário atualizado: B-CRM-03 e DOC-363 → resolvido (E175)
- **Evidência a anexar:** Link da PR; saída do vitest usada na tabela.
- **Rollback:** Reverter a PR (só documento).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E176 — Conferir o que do Bitrix ainda está publicado em produção depois da decisão de saída

- **Rastreio:** CRM-016, B-X-20; origem 11/10: A01:RP-016, A02:FD-018, A06:DB-041, A07:IN-042, A09:PCB-029
- **Onda / ordem:** Onda 8 · depois de: E002 · paralelizável com: E172, E173, E175, E177 a E180, E182 a E189
- **Objetivo de negócio:** O dono recebe a lista do que do Bitrix ainda está no ar (funções, tabelas, referências) para autorizar a retirada final.
- **Tipo:** verificacao · **Risco:** R0 · **Esforço:** P · **Aprovação humana:** não
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** CRM-016 (anexo A: abandonado/decisao; evidência omitida) — a decisão foi tomada: o Bitrix sai (docs/integracoes/BITRIX24-SUBSTITUICAO.md:3-6). Etapa E5 feita: bitrix-sync, sync-quote-bitrix e quote-sync saíram do repositório em b5d92bbb (#5657) — `ls supabase/functions` em 25/12 não as lista. Em 21/12 as três ainda estavam publicadas e ativas em produção (inventario/estado/banco.json: v286, v299 e v287); o retrato de 25/12 não traz edge functions. B-X-20 (P3, anexo B l.376-381) trata de uma ação da bitrix-sync e some junto com a função. O restante está em PR aberta: #5787 (aba, segredos e CSP), #5801 (E6: tabelas congeladas) e #5799 (E8). **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5787 (E3/E4: remove a aba, os segredos e a CSP do Bitrix); #5801 (E6: congela as tabelas Bitrix (9 migrations)); #5799 (E8 do plano de saída); #5606 (portão de edge functions órfãs; pode acusar as publicadas sem código).
- **Escopo — fazer:**
  1. Listar as edge functions publicadas (conector de leitura) e registrar se bitrix-sync, sync-quote-bitrix e quote-sync ainda aparecem, e em que versão.
  2. SQL só leitura: tabelas public.bitrix_% existentes e nº de linhas de cada uma.
  3. No HEAD: `rg -n -i "bitrix" src supabase/functions vercel.json | wc -l` e registrar o que sobra (esperado: só o que a #5787 remove).
  4. Para cada função ainda publicada: nº de chamadas nos últimos 7 dias pelos logs (esperado 0).
  5. Decidir: publicada com 0 chamadas → pedir ao dono (D50) a despublicação pelo fluxo de deploy de edge (E014); não publicadas e PRs mergeadas → fechar CRM-016 e B-X-20.
- **Escopo — NÃO fazer:** Não despublicar função; não apagar tabela nem segredo; não mergear PR.
- **Arquivos/objetos esperados:** `docs/integracoes/BITRIX24-SUBSTITUICAO.md`; `inventario/estado/banco.json`; banco: tabelas public.bitrix_* (⚠ confirmar nomes na execução)
- **Checklist de conclusão:**
  - [ ] Lista de edge functions publicadas registrada, com presença/ausência e versão das 3 funções Bitrix
  - [ ] Resultado da query de tabelas public.bitrix_% registrado (nomes e nº de linhas)
  - [ ] Saída de `rg -n -i "bitrix" src supabase/functions vercel.json | wc -l` registrada
  - [ ] Nº de chamadas em 7 dias de cada função ainda publicada registrado
  - [ ] Resultado registrado no plano + decisão de fluxo (seguir para D50 + E014 / fechar item)
  - [ ] Inventário atualizado: CRM-016 e B-X-20 → resolvido (E176), só se as 3 funções não estiverem publicadas e #5787, #5801 e #5799 estiverem mergeadas; senão, mantidos com a lista do que falta
- **Evidência a anexar:** Lista, contagens e resultado das queries no registro da etapa.
- **Rollback:** Nada a desfazer (somente leitura).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E177 — Consertar os testes de tela do carrinho que falham desde que o workflow foi religado e obter um run verde

- **Rastreio:** B-TST-06, B-TST-07, TST-255; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 8 · depois de: E004 · paralelizável com: E172 a E176, E178 a E188
- **Objetivo de negócio:** O carrinho — passagem do carrinho para o orçamento — volta a ter um teste automático que protege a venda, em vez de um alarme que só toca falso.
- **Tipo:** codigo-front · **Risco:** R1 · **Esforço:** M · **Aprovação humana:** não
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Anexo B l.271-280 e anexo C l.271 (linha 255: `abandonado → implementado_errado`): e2e-cart.yml foi religado em 29/11 sem corrigir as specs; runs 47424945008, 47218735345 e 47103312153 falharam no job cart-handoff (passo 'Run E2E Cart · cart-handoff'). Em 25/12: gatilho só em push na main com paths de carrinho (e2e-cart.yml:10-16) + dispatch; último run 12/12 = cancelled; nenhum success em push desde o religamento. As suítes estão em :57-75 (cart-delete-popover, carts-undo-rpc, cart-handoff).
- **Escopo — fazer:**
  1. Ler o log do último run com falha do job cart-handoff e reproduzir a causa por suíte (seletor, espera, dado ou regressão real do carrinho).
  2. Se for regressão real do carrinho, registrar o defeito para o grupo de orçamentos/carrinho e corrigir só o que for de teste.
  3. Corrigir as specs e validar por `workflow_dispatch` do e2e-cart na branch.
  4. Mergear com CI verde e conferir o run de push seguinte.
- **Escopo — NÃO fazer:** Não trocar falha por skip. Não mudar os gatilhos do workflow (seria R3 e é assunto de D39). Não tocar e2e-stock nesta etapa.
- **Arquivos/objetos esperados:** `.github/workflows/e2e-cart.yml`; `e2e/carrinhos/cart-to-quote-handoff.spec.ts`; `e2e/ui/cart-delete-header-popover.spec.ts`; `e2e/carrinhos/cart-to-quote-handoff-persistence.spec.ts`; `e2e/carrinhos/quote-handoff-url-params.spec.ts`; `e2e/flows/13b-carts-undo-rpc-atomic.spec.ts`
- **Checklist de conclusão:**
  - [ ] Reconfirmar: `gh api 'repos/adm01-debug/Promo_Gifts_V4/actions/workflows/e2e-cart.yml/runs?branch=main&per_page=3'` → se o mais recente for `success`, fechar como 'resolvido por terceiros'.
  - [ ] Causa de cada suíte vermelha registrada com o id do job e a linha do log.
  - [ ] Run por dispatch do 'E2E Cart — Matrix (E79)' na branch: as 3 suítes = success (id registrado).
  - [ ] `grep -rE 'test\.skip\(' e2e/carrinhos e2e/ui/cart-delete-header-popover*.spec.ts | wc -l` no head da PR ≤ o mesmo comando em origin/main (os dois números registrados).
  - [ ] PR mergeada na main.
  - [ ] Deploy de produção confirmado (id/URL registrado).
  - [ ] Run do e2e-cart na main depois do merge (push ou dispatch): `conclusion: success` (id registrado).
  - [ ] Resultado anotado: B-TST-06 fecha a parte do carrinho; a parte do estoque segue em E143.
  - [ ] Inventário atualizado: B-TST-07 → resolvido (E177)
  - [ ] Inventário atualizado: TST-255 → resolvido (E177)
- **Evidência a anexar:** Link da PR e ids dos runs (dispatch e main).
- **Rollback:** Reverter o commit das specs.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E178 — Corrigir dois guias que mandam o agente para o caminho errado: rollback de edge function e nome dos jobs da CI

- **Rastreio:** EDG-008, CI-009; origem 11/10: A08:CI-047, A09:PC-019
- **Onda / ordem:** Onda 8 · depois de: E004 · paralelizável com: E172 a E177, E179 a E186, E188
- **Objetivo de negócio:** Quem seguir os guias deixa de criar divergência em produção e de perder uma rodada procurando job que não existe.
- **Tipo:** docs · **Risco:** R0 · **Esforço:** P · **Aprovação humana:** não
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Catálogo EDG-008: 'corrigir o DEPLOYMENT.md que ainda recomenda caminho não-oficial (MCP deploy_edge_function)'. No HEAD, docs/DEPLOYMENT.md:136 diz 'redeploy do commit anterior via MCP deploy_edge_function (preferido)'. AGENTS.md e docs/agentes/banco-migrations.md dizem que o único caminho é deploy-edge-functions.yml. É PR só de .md (docs-only). Anexo A l.187 (CI-009) e _p1-revalidado l.1994-2001 ('opção mínima e de maior retorno: corrigir docs/agentes/ci-gates.md:19 e :27 para lint-typecheck'). Confirmado no HEAD: :19 fala em agregadores `static-gates`, `drift-gates`, `security-gates` e :27 diz 'job `static-gates`'; no workflow o job real é `lint-typecheck` (deploy-gates.yml:197-198). O próprio arquivo manda corrigi-lo quando divergir. A quebra do job em 3–4 jobs é a outra metade do item e está em D54.
- **Escopo — fazer:**
  1. Reconfirmar a linha no HEAD.
  2. Trocar a instrução de rollback de edge em docs/DEPLOYMENT.md pelo caminho oficial (workflow_dispatch de deploy-edge-functions.yml) e apontar para docs/agentes/banco-migrations.md.
  3. Mergear (docs-only, escopo comum).
  4. Trocar em docs/agentes/ci-gates.md as menções a jobs inexistentes pelo nome real do job e do check ('Gate 1 - Lint + TypeScript').
  5. Conferir se a frase 'strict=true' (:14) ainda vale contra o resultado de E098 e, se não valer, corrigir na mesma PR de documentação.
  6. Rodar o gate que cruza a tabela com o workflow.
- **Escopo — NÃO fazer:** Não reescrever o restante do guia. As linhas 23 e 31 (migration por MCP) contradizem a regra do repositório, mas são assunto de banco: só anotar em 'Próximos passos' da PR. Não alterar deploy-gates.yml. Não reescrever a tabela de gates. Não quebrar o job (decisão pendente).
- **Arquivos/objetos esperados:** `docs/DEPLOYMENT.md`; `docs/agentes/ci-gates.md`; `.github/workflows/deploy-gates.yml`; `scripts/check-gates-table.mjs`
- **Checklist de conclusão:**
  - [ ] Reconfirmar: grep -n 'deploy_edge_function' docs/DEPLOYMENT.md → 1 ocorrência na l.136 (se 0, fechar como 'resolvido por terceiros')
  - [ ] grep -n 'deploy_edge_function' docs/DEPLOYMENT.md → 0 ocorrências como caminho recomendado
  - [ ] grep -n 'deploy-edge-functions.yml' docs/DEPLOYMENT.md → ≥ 1 ocorrência na seção de rollback
  - [ ] Reconfirmar no HEAD: `grep -c 'static-gates' docs/agentes/ci-gates.md` → se 0, fechar como 'resolvido por terceiros'.
  - [ ] `grep -cE 'static-gates|drift-gates|security-gates' docs/agentes/ci-gates.md` → 0.
  - [ ] `grep -c 'lint-typecheck' docs/agentes/ci-gates.md` → ≥ 1.
  - [ ] `node scripts/check-gates-table.mjs` → exit 0.
  - [ ] PR mergeada na main
  - [ ] Inventário atualizado: EDG-008 → parcial (resta E109); CI-009 → documentação resolvida (E178), divisão do job segue em D54
- **Evidência a anexar:** Link da PR e saída dos dois grep.
- **Rollback:** git revert do squash (só documentação).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E179 — Escrever a migration que junta as duas regras de leitura sobrepostas do histórico de preços

- **Rastreio:** B-BD-09; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 8 · depois de: E003 · paralelizável com: E172 a E178, E181 a E189
- **Objetivo de negócio:** A consulta ao histórico de preços deixa de avaliar duas regras a cada linha.
- **Tipo:** banco-migration · **Risco:** R3 · **Esforço:** P · **Aprovação humana:** sim
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Anexo B, 'Regressão multiple_permissive_policies em price_history' (P3; evidência omitida). Em 25/12 o retrato (policies.md) mantém 2 policies permissivas de SELECT para o papel logado nessa tabela. A forma exata de juntar (quem lê o quê) vem do anexo privado.
- **Escopo — fazer:**
  1. Receber o anexo privado e confirmar quais são as duas policies e o resultado esperado.
  2. Escrever migration que substitui as duas por uma, com o OU dos predicados, sem ampliar nem reduzir quem lê; rollback recria as duas originais.
  3. Provar a equivalência: contagem de linhas visíveis por papel antes e depois, em transação com ROLLBACK.
  4. Abrir a PR para o dono.
- **Escopo — NÃO fazer:** Não mudar quem pode ler; não mexer nas policies de escrita; não conceder SELECT de tabela inteira; não aplicar.
- **Arquivos/objetos esperados:** `supabase/migrations/<nova>_price_history_uma_regra_de_leitura.sql` ⚠ confirmar; `supabase/rollbacks/<nova>_rollback.sql` ⚠ confirmar; banco: public.price_history (policies de SELECT)
- **Checklist de conclusão:**
  - [ ] Reconfirmar a evidência: `select count(*) from pg_policies where schemaname='public' and tablename='price_history' and cmd='SELECT' and permissive='PERMISSIVE'` → 2 (se 1: fechar como 'resolvido por terceiros')
  - [ ] Tabela 'papel → linhas visíveis antes → linhas visíveis depois' (transação com ROLLBACK) → 0 diferenças
  - [ ] Cabeçalho `-- Rollback:` e arquivo de rollback que recria as duas policies originais; CI da PR verde (Gate 1.3)
  - [ ] PR aberta (número registrado), sem merge, aguardando aprovação do dono
  - [ ] Aprovação humana registrada (quem/quando) antes de qualquer merge ou aplicação; sem ela, a PR fica aberta
  - [ ] Inventário atualizado: B-BD-09 → parcial (E179); o fechamento depende de E180
- **Evidência a anexar:** Link da PR e tabela de equivalência.
- **Rollback:** Fechar a PR; nada foi aplicado.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E180 — Aplicar a regra única de leitura do histórico de preços e conferir que ninguém perdeu nem ganhou acesso

- **Rastreio:** B-BD-09; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 8 · depois de: E003, E016, E179 · paralelizável com: E173 a E178, E181 a E188
- **Objetivo de negócio:** O aviso de regras sobrepostas some sem mudar o que cada pessoa enxerga.
- **Tipo:** banco-aplicacao · **Risco:** R3 · **Esforço:** P · **Aprovação humana:** sim
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Aplica a migration da E179. O workflow sempre faz checkout da main (db-apply-migration.yml:81) e exige o campo approved_by (:105-114): a PR da migration precisa estar mergeada antes do disparo.
- **Escopo — fazer:**
  1. Com a aprovação do dono, mergear a PR da E179 e disparar db-apply-migration.yml com a versão e approved_by.
  2. Repetir a tabela de linhas visíveis por papel.
- **Escopo — NÃO fazer:** Não aplicar por MCP/painel.
- **Arquivos/objetos esperados:** `.github/workflows/db-apply-migration.yml`; `supabase/MIGRATIONS_SYNC_LOG.md`; banco: public.price_history (policies de SELECT), supabase_migrations.schema_migrations
- **Checklist de conclusão:**
  - [ ] Estado anterior/backup registrado: definição das duas policies (`select policyname, roles, qual from pg_policies ...`) salva antes
  - [ ] Aprovação humana registrada (quem/quando)
  - [ ] PR mergeada na main
  - [ ] Deploy de produção confirmado (id/URL registrado): run do db-apply-migration.yml com conclusion success
  - [ ] `select count(*) from pg_policies where schemaname='public' and tablename='price_history' and cmd='SELECT' and permissive='PERMISSIVE'` → 1; versão no ledger (query → 1); recibo em MIGRATIONS_SYNC_LOG.md
  - [ ] Comportamento observado em produção: tabela 'papel → linhas visíveis' igual à de antes → 0 diferenças
  - [ ] Inventário atualizado: B-BD-09 → resolvido (E180)
- **Evidência a anexar:** Id da run, recibo, tabela antes/depois.
- **Rollback:** Arquivo de rollback da E179 como migration compensatória pela mesma esteira.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E181 — Retirar de produção as edge functions de diagnóstico com o nome antigo (test-*)

- **Rastreio:** EDG-004; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 8 · depois de: E013, E014 · paralelizável com: E172 a E175, E177 a E180, E182 a E188
- **Objetivo de negócio:** Somem de produção funções de teste que o repositório já não tem, e o inventário de publicadas volta a bater com o código.
- **Tipo:** infra · **Risco:** R3 · **Esforço:** P · **Aprovação humana:** sim
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Anexo A l.229 dá EDG-004 como resolvido em 13/12 pela PR #5260 e deixa 'a limpeza opcional das edges antigas em produção'. Em 25/12 a renomeação só existe no repositório: test-cart-concurrency, test-cart-limit, test-cart-rls e test-contract-orchestrator seguem publicadas (inventario/estado/banco.json, 21/12), cart-* sobem em E014 e contract-check não existe no HEAD (PRs #5588 e #5791 concorrentes). O caminho de remoção é .github/workflows/delete-orphan-edges.yml (workflow_dispatch, dryRun por padrão, campo confirm=DELETE, environment production; recusa slug que ainda tem index.ts no repo, l.73-109). O workflow nunca rodou (0 runs). **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5588 (recria contract-check; decide o destino de test-contract-orchestrator); #5791 (recria contract-check; concorre com a #5588); #5606 (inventário de órfãs entre repo e produção: mesmo assunto). Estado conferido em 25/12: #5260 mergeada.
- **Escopo — fazer:**
  1. Reconfirmar com a tabela de E013 que as 4 seguem publicadas e que cart-* já estão no ar (E014).
  2. Disparar delete-orphan-edges.yml com dryRun=true e extraEdges=test-cart-concurrency,test-cart-limit,test-cart-rls; registrar a lista que ele mostra.
  3. Com a aprovação do dono: repetir com dryRun=false e confirm=DELETE.
  4. test-contract-orchestrator só entra depois que uma das PRs (#5588 ou #5791) for mergeada e contract-check estiver publicada; senão fica registrada como pendente.
  5. Conferir a lista de publicadas depois da remoção.
- **Escopo — NÃO fazer:** Não apagar bitrix-sync, quote-sync, sync-quote-bitrix (dependem de D50) nem xbz-image-uploader (item de outra etapa). Não apagar por painel, CLI local ou MCP. Não mexer nas PRs #5588/#5791.
- **Arquivos/objetos esperados:** `.github/workflows/delete-orphan-edges.yml`; `supabase/functions/cart-concurrency/index.ts`; `inventario/estado/banco.json`
- **Checklist de conclusão:**
  - [ ] Reconfirmar: MCP list_edge_functions ainda lista test-cart-concurrency, test-cart-limit e test-cart-rls, e já lista cart-concurrency, cart-limit e cart-rls (se as test-* já saíram por terceiros, fechar com a prova)
  - [ ] Estado anterior/backup registrado: slug, versão e updated_at das funções a remover (o código antigo está no histórico do git, commit anterior a 7411f742f4)
  - [ ] Run de delete-orphan-edges.yml com dryRun=true = success e lista registrada
  - [ ] Aprovação humana registrada (quem/quando) no environment production
  - [ ] Run de delete-orphan-edges.yml com dryRun=false = success (id registrado)
  - [ ] MCP list_edge_functions não lista mais os 3 slugs test-cart-*
  - [ ] Situação de test-contract-orchestrator registrada (removida, ou pendente das PRs #5588/#5791)
  - [ ] Inventário atualizado: EDG-004 → resolvido (E181), ou parcial se test-contract-orchestrator ficar pendente
- **Evidência a anexar:** Ids dos dois runs, quem aprovou e a lista de publicadas depois da remoção.
- **Rollback:** Republicar a função a partir do commit anterior a 7411f742f4 pelo deploy-edge-functions.yml (precisa da pasta no ref usado; com aprovação do dono).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E182 — Registrar que "coordenação ou acima" hoje significa supervisor ou acima

- **Rastreio:** AUT-037, AUT-038, B-AUT-08; origem 11/10: A05:MK-085, A11:AQ-021
- **Onda / ordem:** Onda 8 · depois de: E004 · paralelizável com: E172 a E181, E183 a E189
- **Objetivo de negócio:** Ninguém promove alguém a coordenador achando que ele ganhou poderes que não existem.
- **Tipo:** docs · **Risco:** R0 · **Esforço:** P · **Aprovação humana:** não
- **Decisão pendente:** D20
- **Contexto mínimo:** is_coord_or_above só repassa para is_supervisor_or_above (retrato de 25/12) e é usada em cerca de 37 regras de acesso. O anexo C (13/12) mediu 0 contas coordenador e 0 gerente. O papel aparece em src/lib/roles.ts:60 e na tela de migração de papéis. O helper is_coordinator_or_above, pedido em AUT-037, não é necessário com esta decisão.
- **Escopo — fazer:**
  1. Escrever em docs/contexto/regras/manual/regras.md a tabela papel × o que pode, como o banco aplica hoje.
  2. Marcar a hierarquia coordenador < supervisor < admin < dev como "não implementada por decisão", com data e autor da decisão.
  3. Acrescentar o aviso no comentário de src/lib/roles.ts, sem mudar valor.
- **Escopo — NÃO fazer:** Não criar função nem regra de acesso; não remover o papel do enum; não mudar tela.
- **Arquivos/objetos esperados:** `docs/contexto/regras/manual/regras.md`; `src/lib/roles.ts`; banco: função public.is_coord_or_above
- **Checklist de conclusão:**
  - [ ] Decisão D20 registrada com data
  - [ ] `select role, count(*) from public.user_roles group by role` → contagem registrada (coordenador = 0; se maior que 0, parar e devolver ao dono)
  - [ ] `rg -n "coordenador" docs/contexto/regras/manual/regras.md` → ao menos 1 linha com "equivale a"
  - [ ] PR mergeada na main
  - [ ] Inventário atualizado: AUT-037, AUT-038, B-AUT-08 → resolvido (E182)
- **Evidência a anexar:** Link da PR e contagem de papéis.
- **Rollback:** Reverter a PR.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E183 — Conferir a vitrine e a aba 'Sugeridos' do Kit Maker depois do cadastro dos kits curados

- **Rastreio:** KIT-057; origem 11/10: A04:KMX-013, A04:KMM-012, A04:KMC-035, A09:PC-117
- **Onda / ordem:** Onda 8 · depois de: E002 · paralelizável com: E172 a E182, E184 a E189
- **Objetivo de negócio:** A vitrine de 'kits em destaque' deixa de depender de uma tabela vazia.
- **Tipo:** verificacao · **Risco:** R0 · **Esforço:** P · **Aprovação humana:** não
- **Decisão pendente:** D35
- **Contexto mínimo:** `kit_templates` = 0 linhas no retrato de 25/12. A tela /admin/kit-templates e a de métricas existem e estão no menu do supervisor (`src/components/layout/sidebar/adminGroup.ts:177,184`; KIT-060 resolvido). A landing (`src/components/kit-builder/KitMakerLanding.tsx:423-473`) tem ramo para lista de destaques vazia ⚠ confirmar na execução o que o vendedor vê hoje. O cadastro é ação do dono (D3 → D35): quais kits e quais imagens autorizadas.
- **Escopo — fazer:**
  1. Depois do aviso de cadastro: contar os templates ativos e abrir a landing e a aba 'Sugeridos' com a conta de teste.
  2. Se a resposta for não cadastrar agora (opção C): registrar o que a landing mostra com a tabela vazia e, se mostrar seção vazia, abrir etapa de tela.
- **Escopo — NÃO fazer:** Não inserir template por SQL; não usar imagem sem autorização do dono; não inventar composição de kit.
- **Arquivos/objetos esperados:** `src/components/layout/sidebar/adminGroup.ts`; `src/components/kit-builder/KitMakerLanding.tsx`; `src/hooks/kit-builder/useKitTemplates.ts`; banco: public.kit_templates
- **Checklist de conclusão:**
  - [ ] `SELECT count(*) FROM public.kit_templates WHERE is_active;` → ≥ 1 (25/12: 0 linhas na tabela).
  - [ ] Em produção, a landing do Kit Maker mostra ao menos 1 cartão vindo de `kit_templates` e a aba 'Sugeridos' lista ao menos 1 kit (trace registrado).
  - [ ] Resultado registrado no plano + decisão de fluxo (fechar item / abrir etapa de tela).
  - [ ] Inventário atualizado: KIT-057 → resolvido (E183).
- **Evidência a anexar:** Contagem de templates ativos e trace da landing.
- **Rollback:** Não se aplica (somente leitura).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E184 — Tirar da tela o que sobrou do link de aprovação do cliente (selo 'Visualizado', etapa do funil, rotas e diálogo)

- **Rastreio:** ORC-050, B-ORC-04, ORC-008; origem 11/10: A01:RP-004, A07:IN-019, A01:RP-001
- **Onda / ordem:** Onda 8 · depois de: E174 · paralelizável com: E172, E173, E175 a E183, E185, E187 a E189
- **Objetivo de negócio:** O vendedor deixa de ver um selo e uma etapa 'Visualizado' que nunca mais serão preenchidos, e links antigos de aprovação passam a explicar onde a aprovação acontece.
- **Tipo:** codigo-front · **Risco:** R1 · **Esforço:** M · **Aprovação humana:** não
- **Decisão pendente:** D37
- **Contexto mínimo:** Decisão de 13/12: aprovação, recusa e pedido só no Promo Champions (src/lib/quotes/champions-ownership.ts:1-13; migration 20261224190000 no ledger). Sobras confirmadas em 25/12: src/hooks/quotes/useQuoteViewedMap.ts:36 lê quote_approval_tokens.viewed_at e src/hooks/quotes/useQuoteFunnel.ts:41-47 monta a etapa 'Visualizado' — a tabela tem 0 linhas (stats.md:439) e não recebe mais nada, porque a emissão do link foi desligada (src/components/quotes/QuoteApprovalLinkButton.tsx:50); as rotas /aprovar/:token e /aprovacao/:token seguem montadas (src/routes/public-routes.tsx:64 e 68); src/pages/quotes/QuoteViewPage.tsx:441 ainda monta QuoteApprovalLinkDialog; os hooks públicos usePublicQuoteApproval.ts e useQuotePublicPortal.ts chamam funções que hoje não respondem sem login. Esta etapa executa a opção B da decisão (remover). Se o dono escolher A (portal só de leitura), ela é trocada pela conferência das PRs #5761/#5801. Bloqueada até a resposta. **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5761 (devolve acesso sem login às funções públicas do orçamento — caminho oposto (opção A); conferir antes); #5801 (mesma correção da #5761, com outros timestamps de migration); #5599 (toca src/routes/public-routes.tsx); #5815 (toca src/routes/public-routes.tsx); #5813 (toca src/routes/public-routes.tsx (link público de kit)). A #5813 substituiu a #5670 em 25/12; A #5815 substituiu a #5592 em 25/12.
- **Escopo — fazer:**
  1. Reconfirmar o estado (as PRs #5761/#5801 podem ter religado a leitura pública).
  2. Remover o selo 'Visualizado' e a etapa 'Visualizado' do funil (useQuoteViewedMap, useQuoteFunnel e quem os consome).
  3. Em public-routes.tsx, apontar /aprovar/:token e /aprovacao/:token para uma página estática com a mensagem de champions-ownership.ts ('a aprovação acontece no Promo Champions'), para links antigos.
  4. Tirar QuoteApprovalLinkDialog e QuoteApprovalLinkButton da tela do orçamento e apagar os hooks públicos que ficarem sem uso; ajustar os testes correspondentes.
- **Escopo — NÃO fazer:** Não devolver nem revogar permissão no banco; não apagar a tabela quote_approval_tokens nem funções (é D75); não mexer no envio ao Promo Champions.
- **Arquivos/objetos esperados:** `src/hooks/quotes/useQuoteViewedMap.ts`; `src/hooks/quotes/useQuoteFunnel.ts`; `src/routes/public-routes.tsx`; `src/components/quotes/QuoteApprovalLinkButton.tsx`; `src/components/quotes/QuoteApprovalLinkDialog.tsx` ⚠ confirmar; `src/pages/quotes/QuoteViewPage.tsx`; `src/hooks/quotes/usePublicQuoteApproval.ts`; `src/hooks/quotes/useQuotePublicPortal.ts`; `src/lib/quotes/champions-ownership.ts`; banco: public.quote_approval_tokens (0 linhas; só deixa de ser lida)
- **Checklist de conclusão:**
  - [ ] Evidência reconfirmada: `rg -n "quote_approval_tokens" src/hooks/quotes/useQuoteViewedMap.ts` → 1 ou mais e `select count(*) from public.quote_approval_tokens` → 0; se houver linhas novas, parar e devolver ao dono (a opção A pode ter entrado por outra PR)
  - [ ] Decisão D37 registrada (opção B, quem/quando)
  - [ ] `rg -n "useQuoteViewedMap|QuoteApprovalLinkDialog" src --glob '!**/__tests__/**'` → 0 ocorrências
  - [ ] `rg -n "Visualizado" src/hooks/quotes/useQuoteFunnel.ts` → 0 ocorrências
  - [ ] `npx vitest run src/hooks/quotes src/components/quotes` verde
  - [ ] CI da PR verde (id do run registrado)
  - [ ] PR mergeada na main
  - [ ] Deploy de produção confirmado (id/URL registrado)
  - [ ] Em produção, abrir /aprovar/<token qualquer> mostra a mensagem 'a aprovação acontece no Promo Champions' e a lista de orçamentos não exibe o selo 'Visualizado' (capturas)
  - [ ] Inventário atualizado: ORC-050 e B-ORC-04 → resolvido (E184); ORC-008 → resolvido (E174 + E184)
- **Evidência a anexar:** Link da PR, id do deploy, saídas do rg, capturas.
- **Rollback:** Reverter a PR.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E185 — Executar a decisão sobre o cadastro de gravação por peça (componente, local e técnica)

- **Rastreio:** CAT-016, CAT-017, CAT-018; origem 11/10: sem correspondência
- **Onda / ordem:** Onda 8 · depois de: E004 · paralelizável com: E172 a E184, E187 a E189
- **Objetivo de negócio:** Acaba a dúvida sobre de onde vem a regra de gravação por peça: ou o cadastro é preenchido, ou o sistema assume a regra por grupo e limpa o que não é usado.
- **Tipo:** codigo-front · **Risco:** R1 · **Esforço:** P · **Aprovação humana:** não
- **Decisão pendente:** D24
- **Contexto mínimo:** Anexo A l.157-159: três tabelas usadas no código e com 0 linhas; 'cadastrar ou abandonar'. Em 25/12: 0 linhas nas três (stats.md); o cadastro existe em /admin/cadastros (EngravingRegistrationPage → ProductPersonalizationManager); useProdutoPersonalizacao só é exportado em src/hooks/quotes/index.ts:4, sem consumidor; em 14/12 entrou o seed de regra por grupo (20261215220000: 13 grupos, 44 locais, 484 técnicas por local, segundo o cabeçalho), consumido em ProductPersonalizationRules.tsx; o orçamento lê print_area_techniques (anexo C l.501). A etapa executa a opção recomendada (B); se o dono escolher (A), vira só a conferência do cadastro.
- **Escopo — fazer:**
  1. Opção B: remover o hook sem consumidor (src/hooks/quotes/useProdutoPersonalizacao.ts e a linha de export em index.ts), depois de reconfirmar que nada o importa
  2. Opção B: registrar em docs/pendencias/_regras-de-negocio.md a decisão (fonte = regra por grupo + áreas de gravação; cadastro por produto só para exceção)
  3. Opção A: nenhuma mudança de código; conferir por SQL que as três tabelas passaram a ter linhas para os produtos indicados pelo dono
- **Escopo — NÃO fazer:** Não apagar tabela, coluna ou dado; não remover a tela de cadastro nem usePersonalizationData (GroupInheritance depende dele); não tocar AdminCadastrosPage.tsx (PR #5688).
- **Arquivos/objetos esperados:** `src/hooks/quotes/useProdutoPersonalizacao.ts`; `src/hooks/quotes/index.ts`; `docs/pendencias/_regras-de-negocio.md`; banco: public.product_components, public.product_component_locations, public.product_component_location_techniques, public.product_group_components (somente leitura)
- **Checklist de conclusão:**
  - [ ] Reconfirmação: rg -n 'useProdutoPersonalizacao' src → só o próprio arquivo e a linha de export; e select count(*) das três tabelas registrado
  - [ ] Decisão do dono registrada (A ou B, data)
  - [ ] Opção B: rg -n 'useProdutoPersonalizacao' src → 0 ocorrências; npm run qa:typecheck sem erro novo
  - [ ] Opção B: rg -n 'regra por grupo' docs/pendencias/_regras-de-negocio.md → 1 ocorrência ou mais
  - [ ] PR mergeada na main
  - [ ] Deploy de produção confirmado (id/URL registrado)
  - [ ] Produção: a página /produto/<id> de um produto de grupo semeado continua mostrando as regras de personalização (DOM com a seção de regras) — comportamento inalterado
  - [ ] Inventário atualizado: CAT-016, CAT-017, CAT-018 → resolvido (E185)
- **Evidência a anexar:** Registro da decisão, link da PR, id do deploy e saídas dos rg/SQL.
- **Rollback:** Revert do commit (o hook volta); nenhuma mudança de dado a desfazer.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E186 — Executar a decisão sobre links públicos de coleção, favoritos e comparação

- **Rastreio:** CAT-015; origem 11/10: A01:RP-030
- **Onda / ordem:** Onda 8 · depois de: E003 · paralelizável com: E172 a E183, E187 a E189
- **Objetivo de negócio:** O recurso de compartilhar deixa de existir pela metade: ou sai de vez, ou entra revisado.
- **Tipo:** codigo-front · **Risco:** R1 · **Esforço:** M · **Aprovação humana:** sim
- **Decisão pendente:** D23
- **Contexto mínimo:** CAT-015 (anexo A l.156): decisão do dono; evidência técnica omitida (segurança) — não deduzida aqui. Público: decisão do PO de 07/05/2026 registrada em docs/pendencias/_regras-de-negocio.md item 1 (não restaurar rotas públicas; links mortos removidos na #2547); o catálogo diz que ainda sobra resíduo do recurso sem rota pública. Em 25/12 não há rota pública de coleção/comparação em src/routes/public-routes.tsx, e a PR #5815 (aberta) propõe entregar o compartilhamento público de coleções. Recomendação: opção A (manter a decisão de 07/05). **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5815 (implementa o oposto da decisão registrada; não trabalhar por cima; depende do dono); #5599 (link público de kit (mesma política de link público)); #5813 (idem). A #5813 substituiu a #5670 em 25/12; A #5815 substituiu a #5592 em 25/12. Estado conferido em 25/12: #5592 fechada sem merge.
- **Escopo — fazer:**
  1. Obter o anexo privado (E003) e a resposta do dono
  2. Opção A: pedir ao dono o fechamento da #5815 e retirar do front o que restou do compartilhamento sem rota, conforme o anexo privado; a parte de banco (se houver) vira etapa de banco no próximo ciclo
  3. Opção B: não escrever código novo — encaminhar a #5815 para revisão de segurança antes do merge e registrar a mudança de decisão em docs/pendencias/_regras-de-negocio.md
- **Escopo — NÃO fazer:** Não mergear nem fechar a #5815 por conta própria; não apagar coluna nem dado; não criar rota pública.
- **Arquivos/objetos esperados:** `src/routes/public-routes.tsx`; `docs/pendencias/_regras-de-negocio.md`
- **Checklist de conclusão:**
  - [ ] Reconfirmação: gh pr view 5815 --json state registrado e anexo privado recebido
  - [ ] Decisão do dono registrada (A ou B, data)
  - [ ] Opção A: gh pr view 5815 --json state → CLOSED; itens de limpeza do anexo privado conferidos um a um (comando e saída registrados)
  - [ ] Opção B: docs/pendencias/_regras-de-negocio.md item 1 atualizado com a nova decisão e a data
  - [ ] Aprovação humana registrada (quem/quando)
  - [ ] PR mergeada na main
  - [ ] Deploy de produção confirmado (id/URL registrado)
  - [ ] Produção (opção A): a rota pública de coleção proposta na #5815 (⚠ confirmar o caminho na execução, em src/routes/public-routes.tsx da branch dela) abre a tela de rota inexistente, sem conteúdo de coleção
  - [ ] Inventário atualizado: CAT-015 → resolvido (E186)
- **Evidência a anexar:** Registro da decisão, link da PR, id do deploy.
- **Rollback:** Revert do commit de limpeza.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E187 — Alinhar a lista de checks obrigatórios e a documentação ao que o dono decidir para a main

- **Rastreio:** CI-007, CI-003, CI-015, AUT-046, AUT-062; origem 11/10: A08:CI-126, A09:PCB-008, A08:CI-030
- **Onda / ordem:** Onda 8 · depois de: E098 · paralelizável com: E172 a E177, E179 a E186, E188
- **Objetivo de negócio:** O que o repositório diz ser obrigatório para mergear passa a ser exatamente o que o GitHub exige.
- **Tipo:** ci-workflow · **Risco:** R3 · **Esforço:** P · **Aprovação humana:** sim
- **Decisão pendente:** D25
- **Contexto mínimo:** Anexo A l.185 (CI-007: o documentado como obrigatório não é exigido de fato), l.175 e l.179. Em 25/12 o ruleset exige só 'Gate Final - Deploy Ready'; .github/required-checks.json lista também 'Analyze (javascript-typescript)' e 'Gate E23 - Secret Scan (gitleaks)' (este já é coberto por `needs` do Gate Final, deploy-gates.yml:1010-1026 e :1068). A mudança no ruleset é do dono (D19, D25); esta etapa é a PR de governança que vem depois. **PRs abertas no mesmo assunto em 25/12 (parar e avisar se ainda estiverem abertas):** #5614 (bump do codeql-action em codeql.yml); #5616 (bump do codeql-action em codeql.yml).
- **Escopo — fazer:**
  1. Com as duas decisões respondidas e o painel já ajustado pelo dono, reler o ruleset (mesmos comandos de E098).
  2. Opção A da decisão: tirar o filtro de caminhos do codeql.yml (ou fazê-lo sempre reportar) antes de o dono marcar o check como exigido; opção B: mover a entrada do CodeQL para `_removidos` no JSON, com motivo.
  3. Atualizar docs/agentes/ci-gates.md (parágrafo dos required checks) para o estado real.
  4. PR fica aberta para o dono.
- **Escopo — NÃO fazer:** Não alterar o ruleset por API. Não renomear jobs. Não marcar check com filtro de caminhos como exigido (trava PR que não dispara o job).
- **Arquivos/objetos esperados:** `.github/required-checks.json`; `docs/agentes/ci-gates.md`; `scripts/check-required-checks.mjs`; `.github/workflows/required-checks-guard.yml`; `.github/workflows/codeql.yml`
- **Checklist de conclusão:**
  - [ ] Reconfirmar: `gh api repos/adm01-debug/Promo_Gifts_V4/rules/branches/main --jq '[.[] | select(.type=="required_status_checks") | .parameters.required_status_checks[].context]'` → lista registrada; se já for igual à do JSON, fechar CI-007 como 'resolvido por terceiros'.
  - [ ] `node scripts/check-required-checks.mjs` → exit 0 no head da PR.
  - [ ] Os nomes em `rulesets[0].required_checks` de .github/required-checks.json são exatamente os contextos devolvidos pela API (diff vazio registrado).
  - [ ] Aprovação humana registrada (quem/quando).
  - [ ] PR mergeada na main.
  - [ ] Deploy de produção confirmado ou registrado como ignorado pelo porteiro (id do deployment).
  - [ ] Run agendado seguinte do required-checks-guard: job 'Assert Gate Final is required on main' = success (id registrado).
  - [ ] `gh api repos/adm01-debug/Promo_Gifts_V4/rulesets --jq 'length'` → 1 (duplicado apagado pelo dono) ou o motivo de continuar 2 registrado.
  - [ ] Inventário atualizado: CI-007 → resolvido (E187)
  - [ ] Inventário atualizado: CI-003 → resolvido (E187) conforme a opção escolhida em D19
  - [ ] Inventário atualizado: CI-015 → resolvido (E187) se a API devolver 1 ruleset
- **Evidência a anexar:** Link da PR, saídas da API e do script.
- **Rollback:** Reverter o commit do JSON e da documentação.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E188 — Montar o ambiente de teste separado da produção, com estrutura do banco e dado fictício

- **Rastreio:** INF-005, BD-063; origem 11/10: A09:PCB-077, A09:PCB-049
- **Onda / ordem:** Onda 8 · depois de: E004 · paralelizável com: E172 a E187
- **Objetivo de negócio:** Testes que gravam deixam de disputar o banco com o vendedor e de misturar dado de teste com dado de cliente.
- **Tipo:** infra · **Risco:** R3 · **Esforço:** G · **Aprovação humana:** sim
- **Decisão pendente:** D01
- **Contexto mínimo:** INF-005 (evidência omitida; título público: 'Não existe ambiente de staging'). .github/workflows/security-definer-acl-multi-env.yml:13-14 registra 'Não há staging real' (lido em 25/12). O baseline do repositório não cria o ambiente sozinho: faltam auth, cron, storage, vault e dados.
- **Escopo — fazer:**
  1. Com D01 respondida na opção A e o projeto criado pelo dono, carregar a estrutura a partir de supabase/baseline e das migrations posteriores.
  2. Recriar no ambiente novo os buckets, os papéis de teste e um conjunto fictício mínimo (produtos com preço, 1 cliente, 1 vendedor, 1 supervisor).
  3. Deixar os jobs agendados e as integrações externas desligados.
  4. Registrar em docs/ci/SEGREDOS.md só os nomes dos segredos do environment staging.
- **Escopo — NÃO fazer:** Não copiar dado real de cliente, custo de fornecedor nem credencial da produção; não ligar cron nem integração externa; não contratar nada sem o sim do dono.
- **Arquivos/objetos esperados:** `supabase/baseline/`; `docs/ci/SEGREDOS.md`; `.github/workflows/security-definer-acl-multi-env.yml`
- **Checklist de conclusão:**
  - [ ] Decisão D01 registrada na opção A (quem/quando)
  - [ ] Aprovação humana registrada (quem/quando) para a criação e o custo mensal
  - [ ] `select count(*) from pg_tables where schemaname='public'` no staging = mesma contagem da produção (os dois números registrados)
  - [ ] `select count(*) from cron.job where active` no staging → 0
  - [ ] `select count(*) from auth.users` no staging = nº de contas fictícias criadas; 0 e-mail de cliente
  - [ ] PR de documentação mergeada na main
  - [ ] Inventário atualizado: INF-005 e BD-063 → resolvido (E188)
- **Evidência a anexar:** Saída dos comandos do checklist e link da PR, quando houver.
- **Rollback:** Apagar o projeto de staging; a produção não é tocada.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E189 — Apontar para o ambiente de teste os workflows que gravam e parar de pular teste sem dado

- **Rastreio:** CI-004, TST-006, TST-021, ORC-021; origem 11/10: A02:FD-023, A09:PCB-076, A09:PCB-034
- **Onda / ordem:** Onda 8 · depois de: E022, E188 · paralelizável com: E172 a E176, E179, E182 a E186
- **Objetivo de negócio:** Teste que grava deixa de rodar na produção, e teste sem dado passa a reprovar em vez de sumir.
- **Tipo:** ci-workflow · **Risco:** R3 · **Esforço:** M · **Aprovação humana:** sim
- **Decisão pendente:** D01
- **Contexto mínimo:** CI-004 (P0): os valores fixos já saíram dos workflows (#4437; 0 ocorrências em 25/12), mas os testes autenticados seguem na produção por falta de outro banco. TST-021: `grep -rE 'test\.skip\(true' e2e | wc -l` → 42 em 25/12.
- **Escopo — fazer:**
  1. Trocar, nos workflows de teste que gravam, os segredos da produção pelos do environment staging, falhando quando faltarem.
  2. Converter cada test.skip(true) por falta de dado em pré-condição do conjunto fictício de E188.
  3. Rodar a jornada de orçamento no staging e guardar o recibo.
  4. Deixar a PR aberta para o dono.
- **Escopo — NÃO fazer:** Não mudar testes que só leem com autenticação simulada em PR; não remover o portão obrigatório; não apagar conta da produção (é E065).
- **Arquivos/objetos esperados:** `.github/workflows/`; `e2e/`; `docs/ci/SEGREDOS.md`
- **Checklist de conclusão:**
  - [ ] Lista dos workflows que gravam registrada antes da mudança
  - [ ] `grep -rE "test\.skip\(true" e2e | wc -l` → menor que 42, e cada restante com motivo diferente de falta de dado
  - [ ] `npx --yes actionlint` nos workflows alterados → exit 0
  - [ ] `node scripts/check-secrets-inventory.mjs --gate` → exit 0
  - [ ] Aprovação humana registrada (quem/quando)
  - [ ] PR mergeada na main
  - [ ] 1 run de cada workflow alterado com sucesso no staging (ids registrados)
  - [ ] Na produção, `select count(*) from public.quotes` do usuário E2E não aumenta depois desses runs (antes/depois registrado)
  - [ ] Inventário atualizado: CI-004, TST-006, TST-021 e ORC-021 → resolvido (E189)
- **Evidência a anexar:** Saída dos comandos do checklist e link da PR, quando houver.
- **Rollback:** Reverter a PR: os workflows voltam aos segredos anteriores.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E190 — Verificação da onda 8: órfãos, resíduos e limpeza

- **Rastreio:** 44 IDs — AUT-035, AUT-037, AUT-038, AUT-046, AUT-062, B-AUT-08, B-BD-04, B-BD-09, B-CRM-03, B-ORC-04, B-TST-06, B-TST-07, B-X-20, B-X-25, B-X-26, BD-022, BD-055, BD-063, C14-23, CAT-015, CAT-016, CAT-017, CAT-018, CI-003, CI-004, CI-007, CI-009, CI-015, CRM-003, CRM-004, CRM-016, CRM-017, DOC-363, EDG-004, EDG-008, INF-005, KIT-057, MOC-012, ORC-008, ORC-021, ORC-050, TST-006, TST-021, TST-255
- **Onda / ordem:** Onda 8 · depois de: E172 a E189 (concluídas ou marcadas ⛔) · paralelizável com: nenhuma
- **Objetivo de negócio:** O dono sabe o que a onda 8 entregou de verdade, com prova, e o que ficou parado e por quê.
- **Tipo:** verificacao · **Risco:** R0 · **Esforço:** P · **Aprovação humana:** não
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Fecha a onda 8 (E172 a E189). Etapa bloqueada por decisão, por anexo privado ou por PR de terceiro não segura a onda: ela entra no relatório como ⛔, com o motivo, e a onda seguinte começa.
- **Escopo — fazer:**
  1. Para cada etapa concluída de E172 a E189, repetir o último item de comportamento do checklist dela.
  2. Conferir se a linha da etapa no CSV e os IDs na matriz estão com o mesmo estado.
  3. Escrever o resumo da onda em até 10 linhas, em linguagem de negócio.
- **Escopo — NÃO fazer:** Não corrigir falha encontrada: reabrir a etapa como ↩ ou registrar em "Achados fora de escopo".
- **Arquivos/objetos esperados:** `docs/plano-execucao-2026-12-25/PLANO_200_ETAPAS.md`; `docs/plano-execucao-2026-12-25/plano_200_etapas.csv`
- **Checklist de conclusão:**
  - [ ] Tabela E172 a E189 × estado × prova sem célula vazia
  - [ ] `awk -F, 'NR>1' docs/plano-execucao-2026-12-25/plano_200_etapas.csv` das etapas da onda → 0 com status "pendente" ou "em andamento"
  - [ ] Loja em produção responde: `curl -s -o /dev/null -w "%{http_code}" https://www.promogifts.com.br` → 200 (data e hora registradas)
  - [ ] Falhas encontradas: 0, ou cada uma ligada à etapa reaberta
  - [ ] Resultado registrado no plano + decisão de fluxo (seguir para a onda seguinte / reabrir etapa)
  - [ ] Inventário atualizado: cada ID da linha de rastreio com o estado final da onda
- **Evidência a anexar:** Tabela da onda e resumo de até 10 linhas.
- **Rollback:** Não se aplica (somente leitura).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### Fechamento (E191 a E200)

### E191 — Marcar como superadas as decisões de arquitetura que o sistema já não segue

- **Rastreio:** DOC-367, DOC-164; origem 11/10: A02:FD-001, A02:FD-006, A07:IN-039
- **Onda / ordem:** Fechamento · depois de: E190 · paralelizável com: E192 a E195
- **Objetivo de negócio:** Agente novo não segue uma regra que deixou de valer.
- **Tipo:** docs · **Risco:** R0 · **Esforço:** P · **Aprovação humana:** não
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** docs/adr/0001-ssot-external-db.md e docs/adr/0006-migration-baseline.md seguem com status "Accepted"; medallion/README.md ainda manda executar fn_silver_to_gold (linhas 60, 89 e 129), rotina que não é mais o caminho. Conferido em 25/12.
- **Escopo — fazer:**
  1. Trocar o status dos ADRs 0001 e 0006 para "Superseded", com 1 linha que aponta a regra atual (docs/agentes/banco-migrations.md).
  2. Reescrever os "Próximos passos" de medallion/README.md com o que existe hoje.
- **Escopo — NÃO fazer:** Não apagar o texto histórico dos ADRs; não mudar código do medallion.
- **Arquivos/objetos esperados:** `docs/adr/0001-ssot-external-db.md`; `docs/adr/0006-migration-baseline.md`; `medallion/README.md`
- **Checklist de conclusão:**
  - [ ] `rg -c "Superseded" docs/adr/0001-ssot-external-db.md docs/adr/0006-migration-baseline.md` → 1 ou mais em cada
  - [ ] `rg -n "fn_silver_to_gold" medallion/README.md` → 0, ou só em linha que diz que a rotina saiu de uso
  - [ ] PR mergeada na main (só documentos)
  - [ ] Inventário atualizado: DOC-367 e DOC-164 → resolvido (E191)
- **Evidência a anexar:** Link da PR e saída dos dois comandos.
- **Rollback:** Reverter a PR de documentação.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E192 — Corrigir o guia da numeração de orçamentos e o placar do design

- **Rastreio:** DOC-141, ORC-138, UI-131; origem 11/10: sem correspondência
- **Onda / ordem:** Fechamento · depois de: E190 · paralelizável com: E191, E193 a E195
- **Objetivo de negócio:** Ninguém recria uma trava que já existe nem confia num placar de design que não é mais verdade.
- **Tipo:** docs · **Risco:** R0 · **Esforço:** P · **Aprovação humana:** não
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** docs/QUOTE_NUMBERING.md (linhas 39-40, 56 e 67) diz que falta a unicidade do número do orçamento e recomenda criá-la; docs/design-system-audit-2026-05-25.md declara 15/15 apesar de reversões. A auditoria aponta os dois como falsos; conferido em 25/12.
- **Escopo — fazer:**
  1. Medir no banco os índices únicos de quotes.quote_number e escrever o estado real.
  2. Trocar o 15/15 pelo estado real de cada um dos 15 pontos, com o arquivo que o prova.
- **Escopo — NÃO fazer:** Não mexer em índice nem em componente de tela.
- **Arquivos/objetos esperados:** `docs/QUOTE_NUMBERING.md`; `docs/design-system-audit-2026-05-25.md`; `docs/contexto/regras/manual/regras.md`
- **Checklist de conclusão:**
  - [ ] `select indexdef from pg_indexes where tablename='quotes' and indexdef ilike '%quote_number%'` → saída registrada na PR
  - [ ] `rg -n "Não existe UNIQUE" docs/QUOTE_NUMBERING.md` → 0
  - [ ] `rg -n "15/15" docs/design-system-audit-2026-05-25.md` → 0, ou só na nota que explica a correção
  - [ ] PR mergeada na main (só documentos)
  - [ ] Inventário atualizado: DOC-141, ORC-138 e UI-131 → resolvido (E192)
- **Evidência a anexar:** Link da PR, consulta do índice e saída dos comandos.
- **Rollback:** Reverter a PR de documentação.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E193 — Atualizar o placar do plano de 20 etapas e a matriz de planos

- **Rastreio:** DOC-066, DOC-366; origem 11/10: A02:FD-125, A08:CI-095, A09:PC-145
- **Onda / ordem:** Fechamento · depois de: E190 · paralelizável com: E191, E192, E194, E195
- **Objetivo de negócio:** O dono vê um placar só, verdadeiro, dos planos em aberto.
- **Tipo:** docs · **Risco:** R0 · **Esforço:** P · **Aprovação humana:** não
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** docs/PLANO-20-ETAPAS-2026-05-23.md:47 diz "11/20 etapas fechadas" e a auditoria de 11/10 contou 19/20 (issue #264 aberta); docs/plans/MATRIZ_PLANOS_2026-09.md não lista os planos recentes.
- **Escopo — fazer:**
  1. Corrigir o placar para o número comprovado, citando a etapa que falta.
  2. Acrescentar à matriz os planos posteriores a setembro, este incluído, com o estado e o link.
  3. Deixar na PR o texto de fechamento da issue #264 para o dono.
- **Escopo — NÃO fazer:** Não fechar a issue nem abrir plano novo.
- **Arquivos/objetos esperados:** `docs/PLANO-20-ETAPAS-2026-05-23.md`; `docs/plans/MATRIZ_PLANOS_2026-09.md`
- **Checklist de conclusão:**
  - [ ] `rg -n "11/20" docs/PLANO-20-ETAPAS-2026-05-23.md` → 0
  - [ ] `rg -c "plano-execucao-2026-12-25" docs/plans/MATRIZ_PLANOS_2026-09.md` → 1 ou mais
  - [ ] PR mergeada na main (só documentos)
  - [ ] Inventário atualizado: DOC-066 e DOC-366 → resolvido (E193)
- **Evidência a anexar:** Link da PR e saída dos comandos.
- **Rollback:** Reverter a PR de documentação.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E194 — Regenerar a matriz de permissões das funções e corrigir referências a arquivos que não existem

- **Rastreio:** DOC-319, DOC-327, DOC-042; origem 11/10: A02:FD-082, A07:IN-071
- **Onda / ordem:** Fechamento · depois de: E190 · paralelizável com: E191 a E193, E195
- **Objetivo de negócio:** Quem consulta o guia encontra a lista completa e arquivos que existem.
- **Tipo:** docs · **Risco:** R0 · **Esforço:** P · **Aprovação humana:** não
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** docs/RBAC_MATRIX.md:5 diz 108 funções (02/10) e o manifesto já tem mais; README.md cita um SUPABASE_CONNECTION.md que não existe; docs/FABRICA_VPS.md:32 e docs/FABRICA_VPS_FAQ.md:28 citam gate.py, fora do repositório; docs/DISASTER_RECOVERY.md:47 recomenda um comando proibido e a linha 69 cita um workflow com nome errado.
- **Escopo — fazer:**
  1. Regenerar docs/RBAC_MATRIX.md a partir de supabase/functions/_shared/edge-authz-manifest.ts.
  2. Corrigir ou remover cada referência a arquivo inexistente.
  3. Trocar em docs/DISASTER_RECOVERY.md o comando proibido pelo workflow db-apply-migration.yml.
- **Escopo — NÃO fazer:** Não mudar o manifesto nem as funções.
- **Arquivos/objetos esperados:** `docs/RBAC_MATRIX.md`; `README.md`; `docs/FABRICA_VPS.md`; `docs/FABRICA_VPS_FAQ.md`; `docs/DISASTER_RECOVERY.md`; `supabase/functions/_shared/edge-authz-manifest.ts`
- **Checklist de conclusão:**
  - [ ] Número de funções em docs/RBAC_MATRIX.md = número de entradas do manifesto (os dois registrados)
  - [ ] `rg -n "SUPABASE_CONNECTION.md" README.md` → 0, ou o arquivo existe
  - [ ] `rg -n "supabase db push" docs/DISASTER_RECOVERY.md` → 0, ou só na linha que o proíbe
  - [ ] PR mergeada na main (só documentos)
  - [ ] Inventário atualizado: DOC-319, DOC-327 e DOC-042 → resolvido (E194)
- **Evidência a anexar:** Link da PR e as contagens.
- **Rollback:** Reverter a PR de documentação.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E195 — Atualizar o guia da revista com o estado real

- **Rastreio:** DOC-289, DOC-244; origem 11/10: A05:MG-009, A05:MR-002
- **Onda / ordem:** Fechamento · depois de: E190 · paralelizável com: E191 a E194
- **Objetivo de negócio:** O guia da revista volta a servir de referência.
- **Tipo:** docs · **Risco:** R0 · **Esforço:** P · **Aprovação humana:** não
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** docs/MAGAZINE_MODULE.md:3-5 diz "Production-ready (última rodada QA: 2026-07-15)" e "291 testes"; docs/plans/MAGAZINE_RPCS_FORWARD_ONLY_2026-09-09.md:54 diz que as chamadas novas estão desligadas, mas src/services/magazineService.ts já as usa.
- **Escopo — fazer:**
  1. Escrever a data, o número de testes e os limites conhecidos de hoje, com o comando que os mede.
  2. Trocar "deliberadamente desligados" pelo estado atual, com a linha do serviço.
- **Escopo — NÃO fazer:** Não mudar código da revista.
- **Arquivos/objetos esperados:** `docs/MAGAZINE_MODULE.md`; `docs/plans/MAGAZINE_RPCS_FORWARD_ONLY_2026-09-09.md`
- **Checklist de conclusão:**
  - [ ] `rg -n "deliberadamente desligados" docs/plans/MAGAZINE_RPCS_FORWARD_ONLY_2026-09-09.md` → 0
  - [ ] `rg -n "2026-07-15" docs/MAGAZINE_MODULE.md` → 0, ou só como histórico
  - [ ] Número de testes do guia = saída do comando de contagem citado nele
  - [ ] PR mergeada na main (só documentos)
  - [ ] Inventário atualizado: DOC-289 e DOC-244 → resolvido (E195)
- **Evidência a anexar:** Link da PR e saída dos comandos.
- **Rollback:** Reverter a PR de documentação.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E196 — Corrigir na fila de pendências e nos anexos da auditoria as linhas que dizem "resolvido" ou "pronto" sem ser

- **Rastreio:** B-X-22, B-X-23, B-X-24; origem 11/10: sem correspondência
- **Onda / ordem:** Fechamento · depois de: E191 a E195 · paralelizável com: nenhuma
- **Objetivo de negócio:** A fila oficial para de esconder pendência e de repetir o que já foi feito.
- **Tipo:** docs · **Risco:** R0 · **Esforço:** M · **Aprovação humana:** não
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** docs/pendencias/_ordem.md ainda traz P0 #60 como PR pronta para aplicar (#4426, fechada sem merge; a regra entrou depois por outra migration), P0 #63 como resolvido e P0 #38 como RESOLVIDO. O anexo A da revalidação está congelado em 13–14/12.
- **Escopo — fazer:**
  1. Atualizar os três P0 em _ordem.md com o estado provado pelas etapas deste plano.
  2. Acrescentar no topo do anexo A e de _ordem.md o link para a matriz deste plano e a data.
  3. Marcar no anexo A os itens fechados, com o número da etapa.
- **Escopo — NÃO fazer:** Não reescrever o histórico nem publicar evidência omitida.
- **Arquivos/objetos esperados:** `docs/pendencias/_ordem.md`; `docs/auditoria-planejado-nao-implementado-2026-11-28/`
- **Checklist de conclusão:**
  - [ ] As três linhas de P0 em `docs/pendencias/_ordem.md` citam a etapa ou a migration que prova o estado
  - [ ] `rg -c "plano-execucao-2026-12-25" docs/pendencias/_ordem.md` → 1 ou mais
  - [ ] `node scripts/check-doc-refs.mjs` → exit 0
  - [ ] PR mergeada na main (só documentos)
  - [ ] Inventário atualizado: B-X-22, B-X-23 e B-X-24 → resolvido (E196)
- **Evidência a anexar:** Link da PR e as três linhas corrigidas.
- **Rollback:** Reverter a PR de documentação.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E197 — Reconciliar o inventário: cada item P0 e P1 com estado final e prova

- **Rastreio:** os 266 IDs abertos da matriz (seção 7), P0 e P1; lista completa na coluna `ids_auditoria` do CSV
- **Onda / ordem:** Fechamento · depois de: E196 · paralelizável com: nenhuma
- **Objetivo de negócio:** O dono tem uma lista única, sem item perdido.
- **Tipo:** verificacao · **Risco:** R0 · **Esforço:** M · **Aprovação humana:** não
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** A matriz da seção 7 é a lista de partida. Cada etapa atualizou o seu ID; aqui se confere que nenhum ficou sem estado.
- **Escopo — fazer:**
  1. Cruzar a matriz com o status das 200 etapas no CSV.
  2. Para cada ID sem estado final, registrar o motivo (decisão, anexo privado, PR de terceiro ou não feito).
- **Escopo — NÃO fazer:** Não mudar o estado sem prova.
- **Arquivos/objetos esperados:** `docs/plano-execucao-2026-12-25/PLANO_200_ETAPAS.md`; `docs/plano-execucao-2026-12-25/plano_200_etapas.csv`
- **Checklist de conclusão:**
  - [ ] Contagem de IDs P0/P1 sem estado final → 0
  - [ ] Soma resolvidos + parciais + bloqueados + decididos por não fazer = total da matriz (números registrados)
  - [ ] Resultado registrado no plano + decisão de fluxo (seguir para E198)
  - [ ] Inventário atualizado: todos os IDs da linha de rastreio com estado final (E197)
- **Evidência a anexar:** Contagens por estado.
- **Rollback:** Não se aplica (somente leitura).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E198 — Reconciliar as decisões: itens que só dependiam da palavra do dono

- **Rastreio:** AUT-010, AUT-022, AUT-023, AUT-032, AUT-041, AUT-047, AUT-069, AUT-076, AUT-092, AUT-093, AUT-094, BD-017, BD-060, MOC-023, KIT-S01, ORC-014, ORC-049, ORC-009, CRM-010, NOT-006, TST-017, TST-025, TST-028, TST-003, TST-032, TST-004, CI-005, B-TST-09, INF-012, INF-016, INF-004, INF-006, INF-007, EDG-016, EDG-007, DOC-001, B-DOC-01, DOC-055; origem 11/10: A01:RP-025, A09:PC-007, A02:FD-147, A10:CD-046, A03:KM2-038, A01:RP-046, A02:FD-039, A08:CI-027, A04:KMX-005, A04:KMF-001 e mais 11 no mapa
- **Onda / ordem:** Fechamento · depois de: E197 · paralelizável com: nenhuma
- **Objetivo de negócio:** Decisão tomada vira registro; decisão pendente volta ao dono uma última vez, junta.
- **Tipo:** verificacao · **Risco:** R0 · **Esforço:** P · **Aprovação humana:** não
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Estes itens não têm etapa de execução própria: ou são ação no painel do dono, ou a opção recomendada é não fazer agora. A matriz liga cada um à sua decisão.
- **Escopo — fazer:**
  1. Para cada item, registrar opção, data e quem decidiu.
  2. Se a opção escolhida pedir execução, abrir a etapa no próximo ciclo com o ID.
  3. Reunir as decisões sem resposta numa mensagem só.
- **Escopo — NÃO fazer:** Não decidir pelo dono; não executar opção sem etapa.
- **Arquivos/objetos esperados:** `docs/plano-execucao-2026-12-25/PLANO_200_ETAPAS.md`
- **Checklist de conclusão:**
  - [ ] Cada ID da linha de rastreio com: decisão, opção, data — ou "sem resposta" (0 células vazias)
  - [ ] Lista única das decisões sem resposta entregue ao dono (data registrada)
  - [ ] Resultado registrado no plano + decisão de fluxo (seguir para E199)
  - [ ] Inventário atualizado: cada ID → decidido ou pendente do dono (E198)
- **Evidência a anexar:** Tabela item × decisão × data.
- **Rollback:** Não se aplica (somente leitura).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E199 — Refazer a auditoria só dos P0 tocados, por um agente que não os executou

- **Rastreio:** 41 IDs — AUT-001, AUT-002, AUT-003, AUT-006, AUT-007, AUT-008, AUT-010, AUT-011, AUT-013, AUT-014, AUT-016, AUT-017, AUT-018, AUT-019, AUT-020, AUT-021, AUT-022, AUT-023, AUT-024, AUT-025, B-X-26, BD-010, BD-003, BD-007, BD-002, KIT-005, ORC-003, B-X-03, AX-01, AX-03, TST-001, CI-002, CI-003, CI-004, B-X-23, INF-001, INF-002, INF-003, B-INF-01, B-X-24, EST-001
- **Onda / ordem:** Fechamento · depois de: E198 · paralelizável com: nenhuma
- **Objetivo de negócio:** Os itens mais graves são conferidos por quem não tem interesse em dizer que deu certo.
- **Tipo:** verificacao · **Risco:** R0 · **Esforço:** G · **Aprovação humana:** não
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** As auditorias anteriores acharam itens dados como resolvidos que não estavam (anexo B). A conferência usa o comando de prova de cada etapa, não o texto da PR.
- **Escopo — fazer:**
  1. Rodar de novo o comando de prova de cada P0 marcado como resolvido.
  2. Conferir na produção, somente leitura, os que mudaram comportamento.
  3. Reabrir o que não se confirmar.
- **Escopo — NÃO fazer:** Não corrigir; quem confere não pode ser quem executou a etapa.
- **Arquivos/objetos esperados:** `docs/plano-execucao-2026-12-25/PLANO_200_ETAPAS.md`; `docs/plano-execucao-2026-12-25/plano_200_etapas.csv`
- **Checklist de conclusão:**
  - [ ] Tabela P0 × comando × saída × confere (sim/não) sem célula vazia
  - [ ] Itens que não conferem reabertos com ↩ na etapa (número registrado, pode ser 0)
  - [ ] Agente da conferência diferente do agente da etapa em 100% das linhas
  - [ ] Resultado registrado no plano + decisão de fluxo (reabertos > 0 → voltar à etapa; 0 → seguir para E200)
  - [ ] Inventário atualizado: P0 confirmados → resolvido (E199)
- **Evidência a anexar:** Tabela de conferência.
- **Rollback:** Não se aplica (somente leitura).
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

### E200 — Relatório final de cobertura e lista do próximo ciclo (P2 e P3)

- **Rastreio:** os 305 IDs abertos da matriz (seção 7); lista completa na coluna `ids_auditoria` do CSV
- **Onda / ordem:** Fechamento · depois de: E199 · paralelizável com: nenhuma
- **Objetivo de negócio:** O dono fecha o ciclo sabendo o que foi entregue, o que ficou e o que vale fazer depois.
- **Tipo:** docs · **Risco:** R0 · **Esforço:** M · **Aprovação humana:** não
- **Decisão pendente:** nenhuma
- **Contexto mínimo:** Este ciclo cobre os P0 e P1 abertos, os itens implementados errado e as regressões. Os P2 e P3 do catálogo de 28/11 estão listados em catalogo_destino.csv como fora deste ciclo e não foram revalidados um a um em 25/12.
- **Escopo — fazer:**
  1. Escrever o relatório: itens abertos no início, fechados, parciais, bloqueados, decididos por não fazer.
  2. Tirar do catálogo os P2 e P3 que este ciclo fechou de passagem.
  3. Propor os 30 P2 de maior efeito para o próximo ciclo, com o motivo em 1 linha.
- **Escopo — NÃO fazer:** Não abrir etapa nova neste plano.
- **Arquivos/objetos esperados:** `docs/plano-execucao-2026-12-25/PLANO_200_ETAPAS.md`; `docs/plano-execucao-2026-12-25/plano_200_etapas.csv`; `docs/plano-execucao-2026-12-25/catalogo_destino.csv`; `docs/plano-execucao-2026-12-25/RELATORIO_FINAL.md` ⚠ confirmar
- **Checklist de conclusão:**
  - [ ] `test -f docs/plano-execucao-2026-12-25/RELATORIO_FINAL.md` → exit 0
  - [ ] Números do relatório = contagens do CSV e da matriz (comando registrado)
  - [ ] Lista de 30 P2 com ID do catálogo e motivo
  - [ ] PR mergeada na main (só documentos)
  - [ ] Inventário atualizado: matriz e catálogo com o estado final (E200)
- **Evidência a anexar:** Link do relatório e das contagens.
- **Rollback:** Reverter a PR de documentação.
- **Se travar:** registrar o bloqueio na etapa, não pular para outra etapa, não ampliar escopo.

## 7. Matriz de rastreabilidade

Todo ID em aberto em 25/12 → etapas ou motivo. 278 têm etapa de execução; 38 dependem só de decisão ou ação do dono e fecham na E198; 1 é linha repetida. "Origem 11/10" está em `mapa_auditoria_2026-10-11.csv`.

| ID | Prioridade | Título público | Estado em 25/12 | Etapas | Decisão |
|---|---|---|---|---|---|
| AUT-001 | P0 | 'integration_credentials.secret_value' continua legível por authenticated, sem cofre | a reconferir na E006 | E006, E009, E017, E068, E069 | — |
| AUT-002 | P0 | 0 policies RLS exigem aal2 — MFA não é aplicada no servidor | aberto | E026 a E028 | D04 |
| AUT-003 | P0 | Aplicar propostas 4-7 e rotacionar credencial commitada | aberto | E023 | D05 |
| AUT-006 | P0 | Chave service_role de produção, vazada no histórico do Git, segue sem rotação confirmada | aberto | E023 | D05 |
| AUT-007 | P0 | Contas de teste em producao (72 de 86 perfis) sem limpeza nem isolamento | aberto | E062, E064, E065 | D10 |
| AUT-008 | P0 | Decisão de tornar o repositório privado nunca foi tomada | aberto | E111 | D19 |
| AUT-010 | P0 | MFA obrigatório só para supervisor+; extensão a todos internos não saiu do papel | aberto | E198 | D04 |
| AUT-011 | P0 | Traces e relatórios com senha E2E deixam de ir para artefatos públicos; rotação (P0) | parcial | E029 | D05 |
| AUT-013 | P0 | Credenciais Asia apenas no Vault/n8n | não verificável daqui | E024 | D05 |
| AUT-014 | P0 | M1 — credencial SM sem hardcode | não verificável daqui | E024 | D05 |
| AUT-016 | P0 | Repo privado vs publico; CodeQL fail-on high; aprovacao obrigatoria na main | parcial | E098, E111 | D19 |
| AUT-017 | P0 | Repositório GitHub continua público | aberto | E111 | D19 |
| AUT-018 | P0 | Rotação da service_role do projeto legado — revogada, mas validade não confirmada | não verificável daqui | E023 | D05, D41 |
| AUT-019 | P0 | Anonimização LGPD — prova E2E | não verificável daqui | E050 | D01 |
| AUT-020 | P0 | Aplicar 4–7 e rotacionar service_role de scripts/kit-enrichment | não verificável daqui | E023 | D05 |
| AUT-021 | P0 | Funcao que repassa (...) a qualquer host sem limite de carga | não verificável daqui | E015 | — |
| AUT-022 | P0 | Incidente DDL fora do fluxo: PITR do backup apagado e rotacao de credenciais | não verificável daqui | E198 | D05, D18 |
| AUT-023 | P0 | Rotacionar PAT da VPS (commit fantasma) | não verificável daqui | E198 | D05 |
| AUT-024 | P0 | Rotacionar token Cloudflare Stream exposto em COMMENT ON | não verificável daqui | E024 | D05 |
| AUT-025 | P0 | enable_signup=false / anonymous=false em produção — não confirmado no painel | não verificável daqui | E032 | D14 |
| AUT-026 | P1 | 13 endurecimentos REVOKE EXECUTE anon/authenticated | a reconferir na E006 | E006, E010, E018 | — |
| AUT-027 | P1 | Blast radius dos conectores MCP nunca foi inventariado | aberto | E094 | — |
| AUT-032 | P1 | Decidir ON DELETE das 19 FKs NO ACTION para auth.users | parcial | E198 | D43 |
| AUT-034 | P1 | E18 secundário — auditoria retroativa de abuso nas 4 RPCs authenticated | aberto | E055 | — |
| AUT-035 | P1 | Environment Production do GitHub permite auto-aprovação de deploy | aberto | E172 | D41 |
| AUT-037 | P1 | Helper is_coordinator_or_above + 3 buckets privados | parcial | E182 | D20 |
| AUT-038 | P1 | Hierarquia coordenador < supervisor < admin < dev nunca foi implementada | aberto | E182 | D20 |
| AUT-039 | P1 | Login com Google (SSO) nunca foi ativado em produção | aberto | E049 | D21 |
| AUT-041 | P1 | Mover enforcement de login para Auth Hook | aberto | E198 | D44 |
| AUT-043 | P1 | Revogacao de consentimento append-only | parcial | E160 a E162 | D06 |
| AUT-044 | P1 | Rotacao da service_role e da chave de IA (41/41 chamadas 401) | não verificável daqui | E023, E044 | D05 |
| AUT-045 | P1 | Rotacionar a credencial higgsfield_creds em mcp_kv | não verificável daqui | E024 | D05 |
| AUT-046 | P1 | Ruleset da branch main não exige nenhuma aprovação de PR | aberto | E098, E187 | D19 |
| AUT-047 | P1 | Schema net.* (e outros internos) ainda acessível a anon/PUBLIC | aberto | E198 | D46 |
| AUT-051 | P1 | Validação de providers/redirects de Auth (R15 E42) não concluída | aberto | E032, E049 | D14, D21 |
| AUT-052 | P1 | Vinculo com a organizacao dos 72 perfis existentes (fora da 20261119103000) continua pendente | parcial | E032 | — |
| AUT-054 | P1 | 11 migrations de seguranca/RLS pre-baseline nunca aplicadas | parcial | E084 | — |
| AUT-055 | P1 | 123 Persistir arquivos e vínculos com segurança | parcial | E025, E030, E031 | — |
| AUT-057 | P1 | 20DIM D9#4 — Redação de PII nos logs de edge (`log-safety.ts`) | aberto | E056 | — |
| AUT-058 | P1 | Alertas de CodeQL HIGH abertos sem triagem completa | aberto | E093, E125 | — |
| AUT-062 | P1 | CodeQL (Analyze) não é check obrigatório no ruleset da main | aberto | E098, E187 | D25 |
| AUT-063 | P1 | Kit Maker: revisão de segurança e exposição de dados (checklist 188) pendente | parcial | E126 | — |
| AUT-065 | P1 | Matriz de grants/RLS efetivos por papel nunca foi fechada | a reconferir na E006 | E006 | — |
| AUT-066 | P1 | Migration nova de revogacao seletiva (funcoes sem uso e sem policy) | a reconferir na E006 | E006, E010, E018 | — |
| AUT-068 | P1 | Nenhum job de pull_request recebe PAT da Management API nem service_role | aberto | E119 | — |
| AUT-069 | P1 | Painel de administração (fila/limites de aprovação de desconto) ainda incompleto | parcial | E198 | D45 |
| AUT-071 | P1 | REVOKE de zapp_catalog_stats() nunca rodou de fato, mas o ledger registra como aplicado | a reconferir na E006 | E006, E010, E018 | — |
| AUT-073 | P1 | Revogação de grants excessivos do anon (ALL/SELECT) ainda incompleta | a reconferir na E006 | E006, E009, E017 | — |
| AUT-074 | P1 | Rotinas privilegiadas, enums e extensoes | a reconferir na E006 | E006 | — |
| AUT-076 | P1 | Secret scanning do GitHub com validity checks e non-provider patterns desligados | não verificável daqui | E198 | D41 |
| AUT-078 | P1 | Signup reabilitado sem validação com recibo; migration rejeitada ainda no repo | parcial | E032 | — |
| AUT-088 | P1 | Funcoes submit_quote_response/get_quote_token_by_value removidas | a reconferir na E006 | E006, E010, E018 | — |
| AUT-089 | P1 | Auditar env vars Vercel sem segredos de servidor | não verificável daqui | E040 | — |
| AUT-090 | P1 | CF_ORIGIN_SECRET e a Transform Rule do Cloudflare para check-login não são verificáveis pelo repo | não verificável daqui | E032 | D14 |
| AUT-091 | P1 | Configuração do Supabase Auth (rate limit, JWT, sessão, HIBP, redirect URLs) não verificável pelo repo | não verificável daqui | E032 | D14 |
| AUT-092 | P1 | Inventário dos segredos de edge functions em cofre externo nunca foi feito | não verificável daqui | E198 | D65 |
| AUT-093 | P1 | Revogar PATs/tokens de ex-colaboradores e agentes | não verificável daqui | E198 | D05 |
| AUT-094 | P1 | Rotacionar PAT possivelmente comprometido (maio) | não verificável daqui | E198 | D05 |
| AX-01 | P0 | Webhooks: retry e idempotência por quote_id sem teste (2 it.todo). | parcial | E033 | D15 |
| AX-03 | P0 | Preço do orçamento normal sem validação completa no servidor. | aberto | E007 | — |
| AX-05 | P1 | Porteiro de promoção da Vercel (5cb72cfd, P0 #38) faz todo deploy de produção da main falhar. | aberto | E086 | — |
| AX-06 | P1 | Revalidação 13/12: não existe caminho autorizado nesta sessão para listar as edges deployadas e a versão publicada, então o item não… | aberto | E013, E014, E074 | D58 |
| AX-09 | P1 | Feed de estoque SPOT parado desde 2026-06-23 (o guard da bdadb4a2 funciona, mas o cron falha 24/24 em 24h). | parcial | E008, E083 | D42 |
| AX-10 | P1 | Revalidação 13/12: o enforcement por valor está no servidor, não só no front. | aberto | E146, E147 | D12 |
| AX-14 | P1 | Monitor de vitalidade da CI rodando fora do GitHub Actions (alerta quando todo run vira startup_failure ou nenhum run conclui em N horas). | parcial | E078 | — |
| AX-15 | P1 | Guarda actions-policy-guard (e a de branch protection) não lê a política real: falta token com administration:read. | aberto | E114 | D27 |
| AX-16 | P1 | Correção que tira a URL e o token do webhook da resposta de erro (#4389) está mergeada mas não foi publicada. | aberto | E013, E074 | D58 |
| AX-17 | P1 | Rotacionar E2E_*_PASSWORD e apagar os artefatos de E2E gerados antes de o trace ser desligado. | parcial | E029 | D05 |
| AX-18 | P1 | Porteiro da Vercel: falta GITHUB_TOKEN no projeto e não há re-disparo quando o Gate Final fica verde. | aberto | E086 | D19 |
| B-AUT-08 | P2 | is_coord_or_above é só um apelido de supervisor | aberto | E182 | D20 |
| B-BD-01 | P1 | Migrations mergeadas em main que não chegaram a produção | parcial | E016, E085 | D08 |
| B-BD-04 | P2 | README de 2026-12-04 afirma que 20260916201000 e 20261013180500 foram aplicadas e registradas, mas nenhuma está no ledger nem teve efeito | parcial | E172 | — |
| B-BD-05 | P2 | Teste de RLS e concorrência do Kit Maker não roda em nenhum pipeline | aberto | E100 | — |
| B-BD-07 | P2 | Linter de segurança do banco reativado mas vermelho em 100% das execuções | aberto | E088, E089 | D08 |
| B-BD-08 | P3 | Regressão de performance RLS: novas policies do delta com auth.uid() sem wrapper | aberto | E145 | D08 |
| B-BD-09 | P3 | Regressão multiple_permissive_policies em price_history | aberto | E179, E180 | — |
| B-CAT-05 | P1 | Produto sem sale_price aparece com preço R$ 0,00 (linha 20) | aberto | E045 | — |
| B-CI-02 | P2 | Gate novo check-secdef-search-path-safety ligado só a workflow desligado | aberto | E123 | D26 |
| B-CI-03 | P2 | Migrations aplicadas em produção fora do db-apply-migration.yml | aberto | E073 | — |
| B-CI-05 | P3 | Guarda viva da política de Actions (actions-policy-guard) sem efeito real: o secret que ela exige não existe | aberto | E114 | D27 |
| B-CRM-03 | P1 | tests/p0/README.md afirma que crm-db-bridge foi descomissionada (justifica não escrever os testes da linha 8) | parcial | E175 | — |
| B-DOC-01 | P1 | Ruleset da main exige revisão de code owner, mas sem efeito real (linha 1 / linha 55) | aberto | E198 | D19 |
| B-DOC-02 | P2 | Manual de regras de desconto contradiz o que o app aplica (linha 30) | aberto | E063 | — |
| B-EDG-02 | P2 | Bloqueio de destino do webhook-dispatcher usa a allowlist de CDNs de catálogo | aberto | E136 a E139 | — |
| B-EST-01 | P1 | Jobs de scraping XBZ/Só Marcas marcam sucesso enquanto toda chamada à Jina volta 402 | parcial | E075, E081, E082 | D62 |
| B-INF-01 | P0 | O porteiro de promoção da Vercel (#4441, vercel.json:22 ignoreCommand) derrubou todos os deploys de produção | aberto | E043, E086 | D17 |
| B-INF-02 | P2 | O cron-failure-report.yml é inconclusivo em todo run e nunca alerta | aberto | E079 | — |
| B-KIT-02 | P1 | Linha 44 — leitura de artes de personalização sem restrição (policy tautológica) | aberto | E025, E030, E031 | D09 |
| B-MOC-03 | P1 | Tela /admin/workflows exposta sem persistir nem executar (linhas 17 e 65) | não verificável daqui | E012, E046, E047 | — |
| B-ORC-04 | P1 | Badge 'Visualizado' e funil leem quote_approval_tokens vazia (linha 50) | aberto | E184 | D37 |
| B-TST-02 | P1 | Suítes SQL contra Postgres real existem mas não rodam em nenhum workflow | aberto | E020 | — |
| B-TST-04 | P1 | Revalidação de 02/12 deu #20/#32 como resolvidos citando bateria SQL da revista que não roda | aberto | E105 | — |
| B-TST-05 | P1 | Única malha E2E noturna ativa falha todas as noites por baseline ausente | aberto | E096, E097 | — |
| B-TST-06 | P2 | e2e-cart.yml e e2e-stock.yml reativados mas vermelhos em todos os runs | aberto | E143, E177 | D39 |
| B-TST-07 | P2 | e2e-cart.yml religado sem corrigir os specs: vermelho em todo push na main | aberto | E177 | — |
| B-TST-08 | P2 | e2e-stock.yml e nightly-full.yml religados em 29/11 e vermelhos todos os dias | aberto | E096, E097, E143 | D39 |
| B-TST-09 | P2 | e2e-quotes.yml reativado só com disparo manual | aberto | E198 | D39 |
| B-X-03 | P0 | P0 #41 — webhooks-resilience dado como resolvido com 2 casos ainda it.todo | parcial | E033 | D15 |
| B-X-04 | P1 | 5cb72cfd infra: porteiro de promoção da Vercel no Gate Final (P0 #38) | aberto | E086 | — |
| B-X-11 | P2 | cb7a59f1 fix(pricing): utilitário único de arredondamento monetário com paridade ao Postgres | parcial | E133 | — |
| B-X-12 | P3 | 1a3a5fb3 feat(edge-fn): retry com backoff + jitter nas chamadas externas — não publicado | aberto | E013, E074 | D58 |
| B-X-13 | P1 | Alçada de desconto divergente entre a regra escrita, o banco e o front | aberto | E146, E147 | D12 |
| B-X-15 | P2 | Validade do orçamento: o builder usa 7 dias e a regra diz 30 | parcial | E063 | D76 |
| B-X-16 | P2 | Ciclo de vida e cancelamento do orçamento documentados não batem com o banco e o código | aberto | E063 | — |
| B-X-17 | P2 | Perfis documentados (buyer/seller) não existem; o vendedor vê só os próprios orçamentos | aberto | E063 | — |
| B-X-18 | P2 | Regra preço×sale_price e trava de 70% inaplicáveis: products não tem coluna price | aberto | E063, E147 | D12 |
| B-X-19 | P3 | Preço exibido com centavos, contra 'sem casas decimais' da regra | aberto | E063 | — |
| B-X-20 | P3 | bitrix-sync: ação get_sync_logs lê tabela inexistente | parcial | E176 | D50 |
| B-X-23 | P0 | P0 #63 dado como resolvido pela PR #4428 | aberto | E042, E196 | — |
| B-X-24 | P0 | P0 #38 marcado como RESOLVIDO em _ordem.md | aberto | E086, E196 | — |
| B-X-25 | P2 | README da auditoria (Auditoria das branches, 12-04) diz que 20261013180500 foi aplicada via Management API | parcial | E172 | — |
| B-X-26 | P0 | Linha P0 6 de auth-rbac-seguranca.md (service_role vazada) aponta para a issue #2261, mas a issue aberta hoje é a #4242 | aberto | E172 | — |
| B-X-27 | P3 | Auditoria diz que o nightly-full está desligado (disabled_manually) nas linhas 286-296 de ci-workflows-gates-parte-2.md | aberto | E097 | — |
| BD-002 | P0 | Pacotes de Aprovacao #1/#2 (setembro/2026): REVOKE de zapp_catalog_stats() para authenticated nunca aplicado | a reconferir na E006 | E006, E010, E018 | — |
| BD-003 | P0 | Aplicar 20261008230000 e 20260928212000/213000 | parcial | E057 | — |
| BD-007 | P0 | Mais de 100 migrations existem só no repositório, sem registro oficial, travando o processo de verificação | parcial | E084 | D11 |
| BD-010 | P0 | Confirmar PITR/backups no painel (status, retencao, RPO) | não verificável daqui | E157 | D18 |
| BD-012 | P1 | Advisor/linter de segurança sem ERROR | aberto | E088, E089 | D08 |
| BD-017 | P1 | Corrigir policies tautologicas de material_types | aberto | E198 | D48 |
| BD-022 | P1 | ENG E6 PO decide Pacote #1 + #2 | parcial | E172 | — |
| BD-025 | P1 | Levantar drift atual antes do baseline (relatorio a/b/c) | aberto | E110 | — |
| BD-026 | P1 | Mais de 100 funções internas do banco podem ser chamadas por qualquer visitante, sem necessidade | aberto | E011, E019 | — |
| BD-027 | P1 | Migration 20261111222500 (PR #3402): o trigger touch_seller_cart_on_item_change passa a SECURITY DEFINER e a exclusao de usuario com… | a reconferir na E006 | E006, E010, E018 | — |
| BD-028 | P1 | Migrations espelho para objetos (a) de E031 | aberto | E110 | — |
| BD-029 | P1 | Mockups: faltam os buckets de armazenamento privado e a validação em ambiente de teste | aberto | E140 | D22 |
| BD-036 | P1 | Role Postgres somente-leitura para o CI e PAT só em escrita gated | aberto | E116 a E118 | D07 |
| BD-040 | P1 | 133 LIMPA_MUDA -> aplicar/espelhar/descartar por lote | parcial | E084 | D11 |
| BD-041 | P1 | 14 views SECURITY DEFINER seguem sem security_invoker, incl. v_compras_precos_variante (expõe unit_cost) | aberto | E088, E089 | D08 |
| BD-043 | P1 | 460 migrations so-no-repo (302 nunca registradas) | parcial | E084 | D11 |
| BD-044 | P1 | 90 migrations do manifesto forward-only fora do ledger de producao e do ledger do baseline (amostra mostra efeito ausente) | parcial | E084 | D11 |
| BD-045 | P1 | A remoção de uma permissão de função de estatísticas do catálogo não teve efeito em produção | a reconferir na E006 | E006, E010, E018 | — |
| BD-048 | P1 | Back-link products.padronizacao_id (522) + fn_promote_padronizacao grava vinculo | parcial | E057 a E059 | — |
| BD-049 | P1 | Calcular local − remoto e classificar cada migration local sem ledger | parcial | E084 | — |
| BD-051 | P1 | Converter ou justificar as views que rodam com privilégio elevado (SECURITY DEFINER) | aberto | E088, E089 | D08 |
| BD-053 | P1 | Criterio 1: Bloco 0 aplicado via E15 (padronizacao_id nulo=6, main_category_id nulo=0) | parcial | E057 a E059 | — |
| BD-054 | P1 | Cruzar os 474 local-only com a classificação anterior | parcial | E084 | — |
| BD-055 | P1 | Decisao PO: Pacotes #1/#2 e migrations prontas (Magazine RPC-only, JEV Bloco 0, zapp_catalog_stats) | parcial | E172 | — |
| BD-057 | P1 | Divida cronica: migrations aprovadas e nao aplicadas | parcial | E057 | — |
| BD-059 | P1 | Helper coordenador+ e 3 buckets privados por vendedor | parcial | E140 | D22 |
| BD-060 | P1 | Kit Maker: operações de banco ainda feitas direto pelo cliente em vez de função oficial | aberto | E198 | D47 |
| BD-061 | P1 | Migrations do repo sem registro no ledger de produção | parcial | E084 | D11 |
| BD-062 | P1 | P50 #043 Fechar matriz RLS, ACL e grants efetivos | aberto | E006 | — |
| BD-063 | P1 | P50 #049 Executar só mudanças nominalmente aprovadas em staging | aberto | E188 | D01 |
| BD-064 | P1 | Pacotes de Aprovacao #1/#2 (mcp_kv_get, zapp_catalog_stats, fix_004) | a reconferir na E006 | E006, E010, E018 | — |
| BD-065 | P1 | Paridade migrations x ledger | parcial | E016 | D11 |
| BD-069 | P1 | Terminar o preenchimento automático da categoria principal de produtos | parcial | E057 a E059 | — |
| BD-070 | P1 | Testes de acesso antes de mutar RLS | aberto | E120 | D01 |
| BD-072 | P1 | db-apply-migration: ref main, approved-by obrigatório, ledger na transação, verify-full, auto-aprovação bloqueada | parcial | E101 | — |
| BD-074 | P1 | Auditar contratos e seguranca do banco do modulo | aberto | E100 | — |
| BD-316 | P2 | A verificação automática de segurança do banco (linter) está desligada há semanas | aberto | E088, E089 | D08 |
| BD-450 | P3 | P18 wrapper RLS | aberto | E090, E091 | D11 |
| BI-001 | P1 | BI Cliente 360 ainda mostra dados simulados (sazonalidade, afinidade, categorias) | aberto | E053 | D51 |
| C14-89 | P1 | linha do CSV de 14/12 | não verificável daqui | excluído: linha repetida do CSV de 14/12: é o KIT-056, já coberto | — |
| CAT-002 | P1 | Acabamento (packaging_finish) das 14 embalagens ativas nunca foi preenchido | aberto | E159 | D02 |
| CAT-005 | P1 | Padronizar fn_standardize_variant sem desvio por fornecedor (rebase + teste de paridade) | aberto | E099 | D53 |
| CAT-007 | P1 | Áreas de gravação (impressão) ainda fora do pipeline de importação Silver | aberto | E150, E153, E154 | — |
| CAT-008 | P1 | Alíquotas de IPI faltando em 215 dos 261 códigos NCM, sem conferência do contador | aberto | E054, E169, E170 | D13 |
| CAT-009 | P1 | Anti-regressao #4: v_system_alerts sem CRITICAL e SCHEMA_DRIFT silencioso | aberto | E054 | D52 |
| CAT-011 | P1 | Cobertura de imagem >=99% / 0 produtos Gold sem imagem | parcial | E129 | — |
| CAT-015 | P1 | Links públicos de compartilhamento (favoritos, coleções, comparação) | aberto | E186 | D23 |
| CAT-016 | P1 | Tabela product_component_location_techniques usada no codigo mas com 0 linhas em producao | aberto | E185 | D24 |
| CAT-017 | P1 | Tabela product_component_locations usada no codigo mas com 0 linhas em producao | aberto | E185 | D24 |
| CAT-018 | P1 | Tabela product_components usada no codigo mas com 0 linhas em producao | aberto | E185 | D24 |
| CAT-020 | P1 | price=0 na lista enriquecida quando sale_price nulo (B-3) | parcial | E045 | — |
| CI-002 | P0 | Deploy na Vercel ainda não é condicionado ao Gate Final verde | aberto | E087 | — |
| CI-003 | P0 | Ruleset da main permite bypass de admin e exige 0 aprovações humanas | parcial | E098, E187 | D19 |
| CI-004 | P0 | Testes/CI continuam caindo no banco de PRODUÇÃO (fallback hardcoded) | aberto | E189 | D01 |
| CI-005 | P1 | Gate 2 roda a suíte inteira (shard) em vez da lista fixa | aberto | E198 | D54 |
| CI-006 | P1 | Gate de segredo varrer o range de commits da PR | aberto | E103 | — |
| CI-007 | P1 | O que é documentado como obrigatório para mergear (CodeQL, Secret Scan) não é exigido de fato pelo GitHub | aberto | E098, E187 | D25 |
| CI-008 | P1 | Otimizar nightly-full.yml | aberto | E106 | — |
| CI-009 | P1 | Quebrar o job que esconde 16 gates | aberto | E178 | D54 |
| CI-010 | P1 | Tirar docs/, tests/, e2e/ da allowlist do gitleaks | aberto | E104 | — |
| CI-011 | P1 | Full E2E em nightly (schedule 02h UTC, timeout 60) | aberto | E096, E166 | D39 |
| CI-015 | P1 | Remover branch protection classica e ruleset 24121385 | aberto | E098, E187 | D19 |
| CI-016 | P1 | Usuario E2E de CI e E2E_* em todos os workflows | aberto | E021, E022, E143 | D40 |
| CI-019 | P1 | 58 workflows presentes em main estao desligados no GitHub (disabled_manually) — grupo SEGURANCA | aberto | E123 | D26 |
| CI-106 | P2 | Deploy Gates bloquearem o deploy | aberto | E087 | — |
| CRM-002 | P1 | Envio de orçamento para o Promo Champions nunca funcionou ponta a ponta (destino inexistente) | não verificável daqui | E072, E076, E077 | D55 |
| CRM-003 | P1 | Fase C.2 reconciliacao diaria Bitrix (edge bitrix-deal-status-pull + cron) | parcial | E174 | D50 |
| CRM-004 | P1 | Fase C.3 webhook receiver Bitrix->Promo + tabela bitrix_webhook_events | parcial | E174 | D50 |
| CRM-009 | P1 | 169 Conectar atendimento comercial contextual | parcial | E113 | D33 |
| CRM-010 | P1 | Credencial do Dropbox está inativa — recurso /dropbox fora do ar | não verificável daqui | E198 | D56 |
| CRM-013 | P1 | Alerta automático de falha do CRM (crm-callback-alerts) nunca foi agendado | parcial | E071 | D32 |
| CRM-014 | P1 | Pedidos (orders) não têm integração real nem tela própria | parcial | E066 | D28 |
| CRM-015 | P1 | Tabela companies usada no codigo mas com 0 linhas em producao | parcial | E048 | — |
| CRM-016 | P1 | Integração Bitrix24 (bitrix-sync) grava em tabelas que não existem — decisão do dono pendente | parcial | E174, E176 | D50 |
| CRM-017 | P1 | Tela e hooks de sincronização Bitrix (BitrixSyncPageV2, useBitrixSync, useBitrixSyncAsync) nunca foram construídos | parcial | E174 | D50 |
| CRM-018 | P1 | Vínculo vendedor–CRM praticamente inoperante (0 de 80 vendedores e erro 500 relatado) | aberto | E041 | D57 |
| DOC-001 | P1 | CODEOWNERS continua sendo a mesma conta que abre todos os PRs — sem revisão humana obrigatória em governança | aberto | E198 | D19 |
| DOC-002 | P1 | Decisões D1 (cliente obrigatório) e D2 (Pantone) (MK-099) | aberto | E095 | D70 |
| DOC-003 | P1 | Fechar contratos de negocio D1-D8 | aberto | E095 | D68 |
| DOC-004 | P1 | Fechar decisoes D1-D8 (fechamento, embalagem, templates, frete, PDF, badges, publicacao, validacao externa) | aberto | E095 | D68 |
| DOC-005 | P1 | Kit Maker — decisao D7 (semantica de 'Publicado') e D8 (conta de teste) nunca registradas pelo PO | aberto | E095 | D68, D69 |
| DOC-030 | P2 | Reconciliar os degraus 15/30% do manual com o modelo teto + alçada | aberto | E063 | — |
| DOC-042 | P2 | DR cita workflow inexistente e recomenda comando proibido | aberto (documento falso) | E194 | — |
| DOC-055 | P2 | CODEOWNERS tem um único dono para tudo, sem donos reais por domínio/módulo nem segundo revisor | aberto | E198 | D19 |
| DOC-066 | P3 | A issue #264 e o placar do 'Plano de 20 Etapas' seguem abertos e desatualizados há meses | aberto (documento falso) | E193 | — |
| DOC-141 | P3 | Fechar as dúvidas da §9 já respondidas e corrigir QUOTE_NUMBERING.md | aberto (documento falso) | E192 | — |
| DOC-164 | P3 | Medallion README: proximos passos citam Silver inexistente | aberto (documento falso) | E191 | — |
| DOC-244 | P3 | Atualizar RP: callers RPC-first já ligados | aberto (documento falso) | E195 | — |
| DOC-289 | P3 | MAGAZINE_MODULE.md como referência confiável | aberto (documento falso) | E195 | — |
| DOC-319 | P3 | RBAC_MATRIX.md não é regenerado a partir do manifesto real de funções | aberto (documento falso) | E194 | — |
| DOC-327 | P3 | Referencias a arquivos inexistentes (SUPABASE_CONNECTION.md, deploy-failure-alert.yml, gate.py) | aberto (documento falso) | E194 | — |
| DOC-363 | P3 | tests/p0/README.md: mapeamento Vitest↔Playwright incompleto | aberto | E175 | — |
| DOC-366 | P3 | A matriz mestre de planos (MATRIZ_PLANOS_2026-09.md) não lista os planos recentes e tem estados errados | aberto (documento falso) | E193 | — |
| DOC-367 | P3 | ADRs 0001 e 0006 (SSOT em banco externo / baseline de migrations) nunca marcados como superados | aberto (documento falso) | E191 | — |
| EDG-004 | P1 | CSP de produção continua liberando cdn.gpteng.co; CORS wildcard via String.fromCharCode(42); edges test-* ainda publicadas | aberto | E013, E014, E181 | D58 |
| EDG-006 | P1 | Lado Loggi da cotacao (endpoint POST /freight-quote e supabase/functions/_shared/freightQuoteContract.ts) nunca escrito | aberto | E014 | D29, D58 |
| EDG-007 | P1 | Migração v1→v2 dos contratos de edge com data de sunset vencida ou vencendo | aberto | E198 | D61 |
| EDG-008 | P1 | Não existe mecanismo de rollback de edge function | aberto | E109, E178 | — |
| EDG-010 | P1 | Testes de edge functions desativados (it.skip/it.todo) sem serem escritos | aberto | E135 | — |
| EDG-011 | P1 | Allowlist de URL de destino no webhook-dispatcher — bloqueio implementado mas sem deploy/teste comprovado | aberto | E136 a E139 | — |
| EDG-012 | P1 | Código em produção diverge do GitHub (drift check falhando há semanas) | aberto | E013, E074 | D58 |
| EDG-016 | P1 | e2e-cleanup só apaga dados marcados como teste ([E2E]) | aberto | E198 | D59 |
| EDG-022 | P1 | TTS/voz ElevenLabs: ELEVENLABS_API_KEY ativa mas vazia no banco e nao documentada | não verificável daqui | E044 | D60 |
| EST-001 | P0 | Estoque da SPOT mostrado ao vendedor está desatualizado há cerca de 5 meses | parcial | E008, E083 | D42 |
| EST-002 | P1 | Dados de embalagem (acabamento e medida interna) nunca foram preenchidos | aberto | E159 | D02 |
| EST-003 | P1 | Dados fiscais e de disponibilidade real do fornecedor XBZ nunca foram coletados | aberto | E149, E151, E152 | — |
| EST-004 | P1 | Workflows do N8N dos fornecedores não estão versionados no repositório | aberto | E115 | D30 |
| EST-007 | P1 | Frete real por CEP: motor de cálculo construído, mas nunca ligado a uma transportadora real | aberto | E144 | D29 |
| EST-010 | P1 | Scraping de XBZ e Só Marcas parado desde julho/2026 por falta de saldo na Jina AI | parcial | E075, E081, E082 | D62 |
| EST-011 | P1 | SoMarcas F3 scraping autenticado (price_tiers, caixa_master) | não verificável daqui | E075 | D63 |
| INF-001 | P0 | Backup/PITR do banco de produção nunca confirmado nem testado | aberto | E157 | D18 |
| INF-002 | P0 | Deploys Vercel falhando de forma recorrente (issue-balde #1867) | aberto | E043, E086, E142 | D17 |
| INF-003 | P0 | Backup de dados fora do Supabase (pg_dump para R2/S3) e PITR não confirmados | aberto | E080, E167 | D16, D18, D19 |
| INF-004 | P1 | DR — inventário dos secrets de Edge em cofre externo | aberto | E198 | D65 |
| INF-005 | P1 | Não existe ambiente de staging — tudo é testado direto em produção | aberto | E188 | D01 |
| INF-006 | P1 | Pool de conexões do Auth configurado em número fixo (10), não em percentual | não verificável daqui | E198 | D64 |
| INF-007 | P1 | Pool do PostgREST/compute suspeito de causar 504 no login | aberto | E198 | D66 |
| INF-008 | P1 | Rotacionar chave de IA invalida | não verificável daqui | E044 | D05 |
| INF-009 | P1 | Alertas de falha (deploy, uptime, cron) não chegam a ninguém — falta canal configurado | aberto | E168 | D31 |
| INF-010 | P1 | Erros nas edge functions não chegam ao Sentry/GlitchTip — só 2 de ~111 funções enviam | aberto | E158 | D32 |
| INF-011 | P1 | Uptime: health-check com timeout sem causa-raiz | aberto | E043, E142 | D17 |
| INF-012 | P1 | Causa 3 das quedas: compute Small + CI contra o banco de produção | aberto | E198 | D66 |
| INF-013 | P1 | Instabilidade de PostgREST/Auth e /api/ready | aberto | E108 | — |
| INF-015 | P1 | Pre-requisitos de release e paridade com staging | aberto | E043 | D01, D17 |
| INF-016 | P1 | r3 ações #1, #2, #6 — configurações externas (Cloudflare, push protection, Vercel) | não verificável daqui | E198 | D67 |
| INF-048 | P2 | Alertas de cron jobs com falha | aberto | E079 | — |
| KIT-S01 | n/d | Compartilhamento público de kit por link (/kit/:token) nunca funcionou | aberto | E198 | D69 |
| KIT-005 | P0 | Pedido mínimo, múltiplos, prazo, desconto | aberto | E012, E034 a E036 | D03 |
| KIT-008 | P1 | Dados confiáveis de embalagem | aberto | E163, E164 | D02 |
| KIT-009 | P1 | Exercitar upload, mockup, IA e orcamento com JWT real | aberto | E038 | D01 |
| KIT-011 | P1 | Sem staging real para provar o Kit Maker ponta a ponta antes de produção | aberto | E038 | D01 |
| KIT-013 | P1 | 035 Definir contrato de embalagem | aberto | E163 a E165 | D02 |
| KIT-014 | P1 | 046 Recuperar alterações após interrupções | aberto | E128 | — |
| KIT-023 | P1 | 134 Calcular lote e faixas comerciais | aberto | E034, E035 | D03 |
| KIT-029 | P1 | Calcular lote e faixas comerciais | aberto | E036 | D03 |
| KIT-030 | P1 | Conectar atendimento comercial contextual | aberto | E113 | D33 |
| KIT-034 | P1 | Decisao PO: Kit Maker D1-D8 (embalagem, templates, frete, PDF, selos, 'publicado', conta de teste) | aberto | E095 | D68, D69 |
| KIT-036 | P1 | Estoque/lote/frete finais confirmados | aberto | E155 | D34 |
| KIT-040 | P1 | Kit Maker: maxWeight, weight_g=0, posicao/escala da arte, filtro Publicados | aberto | E012, E163, E164 | D02 |
| KIT-041 | P1 | Limites comerciais (mínimo, múltiplos, prazo, desconto) não ficam transparentes para o vendedor | aberto | E036 | D03 |
| KIT-042 | P1 | Lote e faixas comerciais | aberto | E034, E035 | D03 |
| KIT-044 | P1 | Persistir arquivos e vínculos com segurança | aberto | E025, E030, E031 | D09 |
| KIT-045 | P1 | Peso máximo (maxWeight) da caixa: mapeamento e validação | aberto | E127 | — |
| KIT-048 | P1 | Ranking de recomendação de caixas ignora peso, estoque e versão da regra | aberto | E127, E130, E131 | — |
| KIT-052 | P1 | Tabela kit_quote_requests usada no codigo mas com 0 linhas em producao | aberto | E038 | D01 |
| KIT-056 | P1 | Validação canônica de encaixe/peso passou a ser revalidada no servidor | parcial | E130, E131 | — |
| KIT-057 | P1 | Vitrine de "kits em destaque" e aba "Sugeridos": templates nunca foram curados, tabela vazia | aberto | E183 | D35 |
| KIT-058 | P1 | maxWeight da caixa nunca preenchido | aberto | E163, E164 | D02 |
| MAG-002 | P1 | Jornada completa da revista nunca foi provada em um ambiente de staging real | aberto | E012, E112 | D01 |
| MAG-003 | P1 | PDF da revista no servidor nunca foi implementado (só impressão do navegador) | aberto | E012, E051 | D36 |
| MOC-005 | P1 | Geração paga sem cancelamento/idempotência | não verificável daqui | E046, E047 | D71 |
| MOC-008 | P1 | Não existe staging real para provar o fluxo de mockup/IA ponta a ponta | aberto | E121 | D01 |
| MOC-011 | P1 | Geração de mockup com área real sem execução/teste autorizado | aberto | E121 | D01 |
| MOC-012 | P1 | Magic Up: defeitos E-4/E-8/F-18 e 6 decisoes de negocio | aberto | E012, E173 | D71 |
| MOC-016 | P1 | R22 #24/#25 — aplicar 3 migrations prontas (20260928212000, 20260928213000, 20261008230000) | não verificável daqui | E070 | — |
| MOC-017 | P1 | Workflows de IA (/admin/workflows) sem persistência nem execução real | não verificável daqui | E046, E047 | — |
| MOC-023 | P2 | Decisao PO: Mockup D1/D2 (cliente no timbrado; Pantone) | aberto | E198 | D70 |
| MOC-065 | P2 | Workflows de IA sem persistência/execução | não verificável daqui | E046, E047 | — |
| NOT-001 | P1 | 20DIM D5#4 = D9#2 — Alerta em tempo real (Slack/WhatsApp) para uptime e falha de deploy | aberto | E168 | D31 |
| NOT-002 | P1 | Nenhum alerta de CI/uptime/n8n chega ao dono (WhatsApp ou e-mail) | aberto | E168 | D31 |
| NOT-006 | P1 | Notificação push no navegador (Web Push/VAPID) não funciona de verdade | aberto | E198 | D72 |
| ORC-003 | P0 | Orçamento de kit nunca executado ponta a ponta com usuário real | aberto | E037, E038 | D01 |
| ORC-008 | P1 | Aprovação pública de orçamento por link/token (assinatura, QR) — decisão de negócio contraditória entre auditorias | parcial | E174, E184 | D37 |
| ORC-009 | P1 | Botao 'cotar frete' no QuoteBuilder mantendo campo manual | aberto | E198 | D74 |
| ORC-014 | P1 | Etapa 86: CEP de destino da cotacao sem fonte (quotes.shipping_address nao existe) | aberto | E198 | D74 |
| ORC-021 | P1 | Provar a jornada de orçamento em staging — não há staging real | aberto | E189 | D01 |
| ORC-024 | P1 | Relatório de cotações com total divergente | aberto | E060, E061 | — |
| ORC-032 | P1 | Cobertura de áreas de gravação para produtos sem perfil confiável | aberto | E132 | D73 |
| ORC-033 | P1 | Config única de regras de negócio (teto de markup/desconto) — hardcoded em 6+ lugares | aberto | E141 | D38 |
| ORC-035 | P1 | Prova de aprovação de desconto no canônico — teste live sem credenciais | aberto | E122 | D01 |
| ORC-036 | P1 | Regras de desconto na documentação desatualizadas/sem evidência (faixas 15/30%) | aberto | E146, E147 | D12 |
| ORC-040 | P1 | e2e-quotes.yml 'consolidado' não absorve e2e-discount-approval.yml ('E85') | aberto | E102 | — |
| ORC-049 | P1 | RPCs de orçamento/pedido existem no banco mas sem chamador (convert_quote_to_order, fn_create_quote_v3, fn_save_quote_draft,… | aberto | E198 | D75 |
| ORC-050 | P1 | Rastreio "visualizado" do orçamento e tabela quote_approval_tokens nunca alimentada | aberto | E184 | D37 |
| ORC-051 | P1 | Prova round-trip/E2E autenticado de orcamento com variante no canonico | aberto | E007 | — |
| ORC-058 | P2 | Deduplicar round2 (8 definições em produção) | parcial | E133 | — |
| ORC-060 | P2 | Dinheiro em centavos/decimal no front (ou ADR justificando float+round2) | parcial | E133 | — |
| ORC-138 | P3 | docs/QUOTE_NUMBERING.md lista lacunas ja resolvidas | aberto (documento falso) | E192 | — |
| OUT-003 | P1 | Edges 42543-4234 — ingestão n8n de imagens (SPOT/Só Marcas), rotação de service_role e Error Workflow global: não verificável nesta sessão | não verificável daqui | E115 | D30 |
| TST-001 | P0 | 15 fluxos de teste prioridade máxima (P0) bloqueados por tela de degradação que não existe | aberto | E042 | — |
| TST-002 | P1 | CONS E25+E26 — RLS "usuário B não abre kit de A" (leitura e escrita) e duas abas + autosave (R01/R33) | parcial | E020 | — |
| TST-003 | P1 | Conta de teste dedicada para o Kit Maker (kitmaker.e2e) | não verificável daqui | E198 | D40 |
| TST-004 | P1 | Descriptors das 4 edges públicas da revista e teste de token revogado/despublicado | aberto | E198 | D05 |
| TST-005 | P1 | E2E autenticado completo do Kit Maker até o orçamento (ambos os percursos de montagem) | aberto | E037, E038 | D01 |
| TST-006 | P1 | Não existe ambiente de staging real para smoke tests | aberto | E189 | D01 |
| TST-007 | P1 | Percurso completo do Kit Maker (pelos itens e pela caixa) não é testado de ponta a ponta | aberto | E038 | D01 |
| TST-009 | P1 | Separar contas de teste do banco de producao | aberto | E062 | D01 |
| TST-010 | P1 | Spec E2E real do Fluxo 1 do Kit Maker (itens → caixa → personalização → revisão) | aberto | E037, E038 | D01 |
| TST-011 | P1 | Spec E2E real do Fluxo 2 do Kit Maker (caixa → itens compatíveis → revisão) | aberto | E038 | D01 |
| TST-014 | P1 | Testes P0 críticos (webhooks, RLS, edge-functions, integrações externas, recuperação de login) seguem como esqueletos pulados | parcial | E134 | — |
| TST-015 | P1 | Testes de RLS de storage (buckets da Onda 1) em tests/rls/ | aberto | E156 | D01 |
| TST-017 | P1 | Usuário de teste dedicado do Kit Maker (kitmaker.e2e) + fixture de autenticação + segundo usuário | não verificável daqui | E198 | D40 |
| TST-020 | P1 | Bateria de integridade antes da entrega visual (gate) | aberto | E105 | — |
| TST-021 | P1 | E2E com dataset vazio deve reprovar, nao pular | aberto | E189 | D01 |
| TST-022 | P1 | E2E timeout da suíte principal | aberto | E096, E097, E166 | D39 |
| TST-023 | P1 | Reativar E2E P0 desligados (e2e/flows/p0) | parcial | E042 | — |
| TST-025 | P1 | Smoke tests externos reais | não verificável daqui | E198 | D01 |
| TST-028 | P1 | E48 e2e.yml regressao shardada | aberto | E198 | D39 |
| TST-029 | P1 | Corrigir falhas P0 Seguranca/authz de jun/2026 | não verificável daqui | E107 | — |
| TST-030 | P1 | Fechar a suite verde e travar | aberto | E106 | — |
| TST-031 | P1 | Teardown de dados de teste incompleto | não verificável daqui | E062 | D01 |
| TST-032 | P1 | Validar publicacao/PDF/persistencia em ambiente autorizado incl. RLS | não verificável daqui | E198 | D01 |
| TST-255 | P2 | Workflow de E2E do carrinho (e2e-cart.yml) desativado | aberto | E177 | — |
| UI-131 | P3 | docs/design-system-audit-2026-05-25.md declara 15/15 com reversoes | aberto (documento falso) | E192 | — |

## 8. Apêndice — Excluídos

Sem etapa de correção, com o motivo. Fora desta lista: 418 linhas "superadas" e 3388 P2/P3 do catálogo, em `catalogo_destino.csv`.

| ID | Prioridade | Título público | Motivo |
|---|---|---|---|
| AUT-004 | P0 | Buckets art-files e component-media com leitura pública/anônima sem correção aplicada | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| AUT-005 | P0 | Buckets mockup-assets e avatars continuam públicos, usando getPublicUrl em vez de signed URL | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| AUT-009 | P0 | Kit Maker: testes de RLS/concorrência com dois usuários simultâneos não existem | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| AUT-012 | P0 | Alterar Role contorna auditoria (user_roles sem trigger) | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| AUT-015 | P0 | PR #4213 gate Q05 de RLS sensivel e fechamento do anon em 6 tabelas nao entregue | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| AUT-028 | P1 | Colunas ncm_code/ncm_id/bitrix_product_id expostas a anon em v_products_public — decisão nunca tomada | Resolvido entre 14 e 25/12; prova no código ou no retrato do banco |
| AUT-029 | P1 | Conferir/corrigir RLS (quotes, mockups, magic_up) | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| AUT-030 | P1 | Credenciais de integrações (fornecedores) seguem em texto plano, não no Vault | Resolvido entre 14 e 25/12; prova no código ou no retrato do banco |
| AUT-031 | P1 | Dashboard Rate Limiting lê login_attempts | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| AUT-033 | P1 | Desativar usuário não bane nem revoga sessões ativas | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| AUT-036 | P1 | Fix touch_seller_cart_on_item_change SECURITY DEFINER (exclusao de usuario com carrinho falha) nao aplicado | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| AUT-040 | P1 | Migration que revoga EXECUTE de PUBLIC em fn_super_filtro existe no repo mas nunca foi aplicada | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| AUT-042 | P1 | Policy recibos_authenticated_read (SELECT authenticated) | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| AUT-048 | P1 | Suite de testes 2×2 (dois usuários x duas organizações) nunca foi criada | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| AUT-049 | P1 | Trigger de guarda de aprovação do mockup | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| AUT-050 | P1 | Trigger impedindo usuario de alterar o proprio role/organization_id em profiles | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| AUT-053 | P1 | tests/p0/auth-recovery.test.ts: 7 it.todo de recuperação de auth | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| AUT-056 | P1 | 20261008230000 restringir anon mockup_approval_links | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| AUT-059 | P1 | Auditoria das funções/views SECURITY DEFINER (BUG-011) nunca termina — escopo só cresce | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| AUT-060 | P1 | Auditoria de buckets/policies de Storage (R15 E43) incompleta, sem veredito final | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| AUT-061 | P1 | Bypass do SSOT de credenciais (PROMO_CHAMPIONS, CRM_CALLBACK) | Resolvido entre 14 e 25/12; prova no código ou no retrato do banco |
| AUT-064 | P1 | Matriz RBAC_ROUTES desatualizada (rotas fantasma e rotas reais faltando) e sem gate de CI | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| AUT-067 | P1 | Modelo de roles canonico aplicado a todos os helpers de auth de edge | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| AUT-070 | P1 | Policies de storage de recibos-entrega permitem update/escrita sem checar o dono | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| AUT-072 | P1 | Revisar funções SECURITY DEFINER executáveis por authenticated | Resolvido entre 14 e 25/12; prova no código ou no retrato do banco |
| AUT-075 | P1 | SIMULATION_BYPASS_KEY ainda contorna autenticação em produção (cnpj-lookup) | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| AUT-077 | P1 | Senha de login aceita 6 caracteres (deveria ser 8) e sem fluxo de reset forçado | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| AUT-079 | P1 | Tabela audit_log usada no codigo mas com 0 linhas em producao | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| AUT-080 | P1 | Tabela user_2fa_settings usada no codigo mas com 0 linhas em producao | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| AUT-081 | P1 | Tabela user_known_devices usada no codigo mas com 0 linhas em producao | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| AUT-082 | P1 | bulk-random-passwords: step-up (AAL2) e auditoria | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| AUT-083 | P1 | security_settings: front seleciona coluna id inexistente (geo-blocking nunca carrega config) | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| AUT-084 | P1 | step-up-verify: OTP por e-mail nunca chega (contrato errado) e falha e mascarada | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| AUT-085 | P1 | tests/contexts/AuthContext.test.tsx: it.skip 'authenticates and loads admin role' | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| AUT-086 | P1 | Auto-revogação de chaves MCP FULL ao perder role nunca foi agendada | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| AUT-087 | P1 | Integrar permissoes de colaboracao existentes (painel, modo leitura, matriz de acesso) | Resolvido entre 14 e 25/12; prova no código ou no retrato do banco |
| AUT-117 | P2 | Substituir condicao true disfarcada de mockup-assets | Resolvido entre 14 e 25/12; prova no código ou no retrato do banco |
| AUT-128 | P2 | CredentialsChangedBanner escuta integration_credentials nao publicada | Resolvido entre 14 e 25/12; prova no código ou no retrato do banco |
| AX-02 | P0 | Alçada máxima de desconto (`approval_required_above`) só existia no navegador. | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| AX-04 | P0 | Preço do orçamento de kit sem validação completa no servidor. | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| AX-07 | P1 | Policy de SELECT tautológica em attribute_definitions, attribute_groups e material_variations continua em produção (migration… | Resolvido entre 14 e 25/12; prova no código ou no retrato do banco |
| AX-08 | P1 | Alçada máxima de desconto cobrada só no front (1b32f408, P0 #56). | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| AX-11 | P1 | Kit Maker: personalização da caixa sem preço entra como R$ 0 e o servidor aceita personalization_cost do cliente. | Resolvido entre 14 e 25/12; prova no código ou no retrato do banco |
| AX-12 | P1 | Quantidade minima (MOQ) nao bloqueia no orcamento comum. | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| AX-13 | P1 | Orçamento aprovado não gera pedido (convert_quote_to_order órfã). | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| B-AUT-01 | P1 | Nenhuma edge function publicada desde 2026-12-01 14:53Z: correções mergeadas em 03-04/12 não estão em produção | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| B-AUT-02 | P1 | step-up-verify em produção ainda manda o payload antigo | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| B-AUT-03 | P1 | manage-users em produção não revoga sessão ao desativar | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| B-AUT-04 | P1 | Detecção de novo dispositivo ligada só ao callback de SSO, que nunca roda | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| B-AUT-05 | P2 | Policy de leitura por dono em mockup-assets sem efeito (bucket público) | Resolvido entre 14 e 25/12; prova no código ou no retrato do banco |
| B-AUT-06 | P2 | CredentialsChangedBanner assina tabela fora da publicação Realtime | Resolvido entre 14 e 25/12; prova no código ou no retrato do banco |
| B-AUT-07 | P2 | Migration 20261205013000 (revoga anon em fn_variant_stock_freshness) mergeada e não aplicada | Resolvido entre 14 e 25/12; prova no código ou no retrato do banco |
| B-BD-02 | P1 | Correção da tautologia de RLS do catálogo escrita mas sem efeito | Resolvido entre 14 e 25/12; prova no código ou no retrato do banco |
| B-BD-03 | P1 | Assinaturas de Realtime em tabelas mantidas fora da publicação | Resolvido entre 14 e 25/12; prova no código ou no retrato do banco |
| B-BD-06 | P2 | Isolamento por organização furado em 3 tabelas de catálogo (policy tautológica em produção; correção no repo não aplicada) | Resolvido entre 14 e 25/12; prova no código ou no retrato do banco |
| B-BI-01 | P1 | get_app_health_summary lê public.app_vitals, que não existe em produção (linha 2) | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| B-BI-02 | P1 | Página de cobertura de testes com seedData fixo (linha 3) | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| B-BI-03 | P1 | Painel /admin/consumo-ia conta 'manual_regenerate', edge grava 'regenerate' (linha 4) | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| B-CAT-01 | P1 | Mutações de técnicas de gravação gravam numa tabela que a tela não lê (linha 6) | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| B-CAT-02 | P1 | Filtro de preço e de kit no admin de produtos filtra só a página aberta (linha 4) | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| B-CAT-03 | P1 | Busca Avançada de Preço trunca em 3.000 sem avisar (linha 10) | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| B-CAT-04 | P1 | Favoritar pelo card ignora as listas do servidor (linha 12) | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| B-CI-01 | P0 | Porteiro de promoção da Vercel (PR #4441) derruba todo deploy de produção da main | Resolvido entre 14 e 25/12; prova no código ou no retrato do banco |
| B-CI-04 | P3 | PRs automáticas semanais (métricas #4262, ratchet #4264, inventário #4275) mergeadas com o check obrigatório vermelho | Resolvido entre 14 e 25/12; prova no código ou no retrato do banco |
| B-CRM-01 | P1 | Trava de transição de status de orçamento está na main mas não foi aplicada em produção (linha 6) | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| B-CRM-02 | P1 | Contagem da confirmação destrutiva filtra coluna inexistente (linha 12) | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| B-CRM-04 | P2 | Banner de credenciais alteradas assina tabela fora da publicação realtime (linha 22) | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| B-EDG-01 | P1 | Correções de edge mergeadas em 03-04/12 sem deploy em produção (sem efeito real) | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| B-KIT-01 | P0 | Linha 4 — custo de personalização sem validação no servidor (status mantido parcial) | Resolvido entre 14 e 25/12; prova no código ou no retrato do banco; citado em E012 só para conferir ou corrigir documento |
| B-KIT-03 | P1 | Linhas 15/50/84 — transformer lê coluna products.allowed_variant_ids que não existe (status mantido parcial) | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| B-KIT-04 | P2 | Linha 72 — migration 20260604000005_admin_rls_kit_write_policies.sql no repo sem efeito em produção | Resolvido entre 14 e 25/12; prova no código ou no retrato do banco; citado em E012 só para conferir ou corrigir documento |
| B-MOC-01 | P1 | Assistente de IA do mockup (Matheus) montado em produção sem nenhuma chamada de IA (linhas 9 e 38) | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| B-MOC-02 | P1 | Compartilhar criativo do Magic Up no WhatsApp não leva o criativo (linha 10) | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| B-MOC-04 | P2 | Gerenciador de prompts de IA grava em tabela que nenhuma edge lê (linha 62) | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| B-NOT-01 | P1 | Trigger de eventos de orçamento para webhook pendurado na tabela errada | Resolvido entre 14 e 25/12; prova no código ou no retrato do banco |
| B-NOT-02 | P2 | process-queue marca como LIDA toda notificação não lida a cada 10 minutos (o 'dispatch' virou 'mark read') | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| B-NOT-03 | P2 | Tela de segurança lê a tabela notifications, que está sempre vazia | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| B-NOT-04 | P2 | cleanup_webhook_logs apaga por uma coluna que não existe (inbound_webhook_events.received_at) | Resolvido entre 14 e 25/12; prova no código ou no retrato do banco |
| B-NOT-05 | P3 | Migration 20260601152818 (índice de busca de workspace_notifications) está no repo mas não foi aplicada | Resolvido entre 14 e 25/12; prova no código ou no retrato do banco |
| B-ORC-01 | P0 | Alçada máxima de desconto cobrada só no navegador (P0 #1 / PR #4427) | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| B-ORC-02 | P1 | Trava de transições 20261203190000 na main, mas não aplicada; teste do CI vigia o arquivo morto (linha 26) | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| B-ORC-03 | P1 | Tela de técnicas salva numa tabela e lista outra (linha 37) | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| B-OUT-01 | P1 | Tela /admin/workflows (Workflows IA) parece pronta, mas não grava nem executa nada | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| B-OUT-02 | P3 | Realtime de comentários do kit e do aviso de credencial alterada assina tabelas fora da publicação | Resolvido entre 14 e 25/12; prova no código ou no retrato do banco |
| B-TST-01 | P0 | Specs E2E P0 01/03 ativados mas a pasta e2e/flows/p0 não roda em nenhum workflow ativo | Resolvido entre 14 e 25/12; prova no código ou no retrato do banco |
| B-TST-03 | P1 | Testes P0 implementados em 01-04/12 não são executados por nenhum robô | Resolvido entre 14 e 25/12; prova no código ou no retrato do banco |
| B-TST-10 | P3 | Migration 20260621212000 (fn_qa_orcamento_regression) no repo sem aplicação nem registro | Resolvido entre 14 e 25/12; prova no código ou no retrato do banco |
| B-UI-01 | P2 | Correção de área de toque de 44px no Kit Maker criou áreas de toque sobrepostas (linha 16) | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| B-X-01 | P0 | P0 #56 — alçada máxima de desconto (approval_required_above) dada como resolvida, mas só o front a respeita | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| B-X-02 | P0 | P0 #61 e #62 — validação de preço no servidor incompleta | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| B-X-05 | P1 | 8c560e32 (sub-PR 'fix(auth): desativar usuario passa a encerrar as sessoes dele') — edge manage-users não publicada | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| B-X-06 | P1 | 3d44b91f (sub-PR 'fix(auth): OTP de step-up volta a ser enviado') — step-up-verify e send-transactional-email não publicadas | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| B-X-07 | P1 | 2bebb8f6 fix(edge): resposta de erro não vaza a URL do webhook — bitrix-sync não publicada | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| B-X-08 | P1 | 1b32f408 fix(quotes): alçada máxima de desconto chega ao app e ao admin (P0 #56) — trava só no front | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| B-X-09 | P1 | 8c560e32 (sub-PR 'fix(rls): corrige SELECT auto-referente em 3 tabelas de catalogo') — migration 20261130011644 não aplicada | Resolvido entre 14 e 25/12; prova no código ou no retrato do banco |
| B-X-10 | P2 | 3857da88 fix(db): matriz de transição de status de orçamento no banco (20261130015420) + migration duplicada 20261203190000 órfã | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| B-X-14 | P1 | Kit Maker: personalização da caixa sem preço calculado vira zero no total | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| B-X-21 | P3 | xbz-image-uploader depende de tabela inexistente | Resolvido entre 14 e 25/12; prova no código ou no retrato do banco |
| B-X-22 | P0 | P0 #60 aparece como 'PR #4426 pronta, falta aplicar', mas a PR foi fechada sem merge e a migration não está no banco | Já resolvido na revalidação de 05–14/12; não foi reauditado; citado em E196 só para conferir ou corrigir documento |
| BD-001 | P0 | Aplicar migration restritiva RPC-only apos autorizacao | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| BD-004 | P0 | Aplicar o segundo pacote de correções de banco já aprovadas pelo dono | Resolvido entre 14 e 25/12; prova no código ou no retrato do banco |
| BD-005 | P0 | Auditar contratos e seguranca do banco do modulo | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| BD-006 | P0 | Cron 'fn_cron_safe_run' continua reportando sucesso mesmo quando a query falha | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| BD-008 | P0 | Permissoes legadas deixam caminho de escrita fora do CAS (membro da org apaga itens) | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| BD-009 | P0 | tests/p0/rls-data-integrity.test.ts: 5 casos P0 de RLS pendentes (2 skip + 3 todo) | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| BD-011 | P1 | 20DIM D8#4 — Tabela `_backup_<nome>_<data>` obrigatória em migration `destructive` (gate) | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| BD-013 | P1 | Bucket mockup-assets privado | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| BD-014 | P1 | Colisao de versao de migration 20261128160000 entre #4213 e #4215 | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| BD-015 | P1 | Corrigir policies tautologicas de attribute_definitions | Resolvido entre 14 e 25/12; prova no código ou no retrato do banco |
| BD-016 | P1 | Corrigir policies tautologicas de attribute_groups | Resolvido entre 14 e 25/12; prova no código ou no retrato do banco |
| BD-018 | P1 | Corrigir policies tautologicas de material_variations | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| BD-019 | P1 | Corrigir policies tautologicas de supplier_attribute_definitions | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| BD-020 | P1 | Corrigir policies tautologicas de supplier_materials | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| BD-021 | P1 | E64 Ledger na transacao do apply (ou compensacao) | Resolvido entre 14 e 25/12; prova no código ou no retrato do banco |
| BD-023 | P1 | Gate Q05 (RLS de tabelas sensíveis) continua comparando migrations no repo, não o banco vivo | Resolvido entre 14 e 25/12; prova no código ou no retrato do banco |
| BD-024 | P1 | Ledger dentro da transacao do db-apply-migration | Resolvido entre 14 e 25/12; prova no código ou no retrato do banco |
| BD-030 | P1 | Policy storage recibos_authenticated_read (C5) | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| BD-031 | P1 | RLS e concorrencia com 2 usuarios | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| BD-032 | P1 | RLS e concorrencia com dois usuarios | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| BD-033 | P1 | Realtime: 6 tabelas assinadas fora da publication | Resolvido entre 14 e 25/12; prova no código ou no retrato do banco |
| BD-034 | P1 | Reforço da alçada no banco (trigger da etapa 083) | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| BD-035 | P1 | Revogar privilegios PUBLIC nas tabelas net | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| BD-037 | P1 | Tabela consent_logs (registro de consentimento) | Resolvido entre 14 e 25/12; prova no código ou no retrato do banco |
| BD-038 | P1 | Trigger de MOQ em quote_items | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| BD-039 | P1 | fn_cron_safe_run mascara falhas | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| BD-042 | P1 | 20260621220000 faxina kit_builder realtime | Resolvido entre 14 e 25/12; prova no código ou no retrato do banco |
| BD-046 | P1 | Aplicar DDL faltante por objeto, se autorizado | Resolvido entre 14 e 25/12; prova no código ou no retrato do banco |
| BD-047 | P1 | Aplicar e validar mudanças autorizadas com recibo | Resolvido entre 14 e 25/12; prova no código ou no retrato do banco |
| BD-050 | P1 | Controlar gravacoes concorrentes entre abas/usuarios | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| BD-052 | P1 | Criar registro de auditoria (quem mudou o quê) nas tabelas mais sensíveis | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| BD-056 | P1 | Detector de DDL ver policy, trigger e cron | Resolvido entre 14 e 25/12; prova no código ou no retrato do banco |
| BD-058 | P1 | Dono aplica propostas 1–2 | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| BD-066 | P1 | RLS dono/coordenador+ em quotes, generated_mockups, magic_up_* | Resolvido entre 14 e 25/12; prova no código ou no retrato do banco |
| BD-067 | P1 | Remover acesso anon a mockup_approval_links | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| BD-068 | P1 | Revisar tabelas/views expostas a anon (GraphQL/grants) | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| BD-071 | P1 | Travar o Catálogo Digital (Magazine) para só mudar dados via função oficial, não direto na tabela | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| BD-073 | P1 | migration-dry-run: lock_timeout efetivo | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| BD-075 | P1 | Propriedade e isolamento | Resolvido entre 14 e 25/12; prova no código ou no retrato do banco |
| BD-132 | P2 | Migration 20261013180500 nao aplicada/registrada | Resolvido entre 14 e 25/12; prova no código ou no retrato do banco |
| BD-209 | P2 | Decidir o destino das tabelas de backup do incidente de outubro/2026 | Resolvido entre 14 e 25/12; prova no código ou no retrato do banco |
| BD-256 | P2 | Multi-tenancy via organization_id com isolamento completo | Resolvido entre 14 e 25/12; prova no código ou no retrato do banco |
| BI-002 | P1 | D.2.5 tabela app_vitals removida; RPC get_app_health_summary e painel AppHealth quebrados | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| BI-003 | P1 | Painel de cobertura de testes mostra dados fictícios e nem está no menu | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| BI-004 | P1 | Telemetria de regeneracao manual (ai_usage_events manual_regenerate) e painel /admin/consumo-ia | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| BI-005 | P1 | Capturar ocorrencia real e confirmar causa-raiz (H1-H5) do crash em /inteligencia-comercial | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| C14-23 | P1 | linha do CSV de 14/12 | Linha repetida do CSV de 14/12: é o KIT-033, já coberto |
| CAT-001 | P0 | Trilha de auditoria de preço (price_history) continua morta em produção | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| CAT-003 | P1 | Edição de produto sem checagem de concorrência | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| CAT-004 | P1 | Filtro preço/kit só na página carregada | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| CAT-006 | P1 | Tecnicas de personalizacao gravam na tabela errada | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| CAT-010 | P1 | Busca Avançada de Preço corta catálogo em 3.000 | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| CAT-012 | P1 | Favoritar pelo card do catálogo grava só no navegador (B-4) | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| CAT-013 | P1 | Filtro de técnicas de gravação no Super Filtro não funciona (seção escondida) | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| CAT-014 | P1 | Histórico de preço do produto: gráfico nunca é exibido ao cliente | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| CAT-019 | P1 | Upload das fotos XBZ parado na fila xbz_gallery_staging (802 pendentes) | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| CI-001 | P0 | Bypass de admin no portão de deploy (ruleset) continua ativo | Resolvido entre 14 e 25/12; prova no código ou no retrato do banco |
| CI-012 | P1 | Gate E40 vermelho herdado da main bloqueia todas as PRs de schema (#4217 pendente) | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| CI-013 | P1 | Gitleaks Full History Audit vermelho (P40) | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| CI-014 | P1 | Relatórios de teste E2E (Playwright) sobem traces que podem conter dados de autenticação | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| CI-017 | P1 | Workflow de deploy sem (...) protegido nem politica de exclusao dev/test | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| CI-018 | P1 | Proteger a classe 'arquivo gerado' | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| CRM-001 | P0 | tests/p0/webhooks-resilience.test.ts: 9 testes P0 de webhooks (6 skip + 3 todo) | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| CRM-005 | P1 | ViaCEP bloqueado pela CSP | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| CRM-006 | P1 | crm-callback-reprocess continua atualizando quotes sem validar a transição de estado | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| CRM-007 | P1 | receive-crm-callback continua descartando reenvio do CRM após falha da RPC | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| CRM-008 | P1 | tests/p0/external-integrations.test.ts: 8 testes P0 de integrações externas (3 skip + 5 todo) | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| CRM-011 | P1 | Webhooks automáticos de orçamento/pedido/desconto não disparam (só existe para compartilhamento de kit) | Resolvido entre 14 e 25/12; prova no código ou no retrato do banco |
| CRM-012 | P1 | inbound_webhook_events: filtro .lt(received_at) em coluna inexistente (contagem da confirmacao destrutiva sai 0) | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| CRM-022 | P2 | Destino de CredentialsChangedBanner (integration_credentials nao publicada) | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| EDG-001 | P0 | Sem proteção contra SSRF (validateExternalUrl) nos fetches externos das edges | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| EDG-002 | P0 | mcp-server: contexto da chave em variável global com awaits no meio — risco de vazamento de escopo entre chaves | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| EDG-003 | P1 | 'invokeEdgeSafe' continua sem schema de validação runtime nas respostas de edge | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| EDG-005 | P1 | Fetches externos sem timeout em várias edges (webhook-dispatcher e outras 4 funções) | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| EDG-009 | P1 | Roteador de IA reserva cota antes de filtrar candidatos (risco de dupla contagem de gasto) | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| EDG-013 | P1 | Fix de ROLE_RANK (admin) no webhook-dispatcher corrigido no código mas não deployado em produção | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| EDG-014 | P1 | Gate de autorizacao cobrir as 109 funcoes | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| EDG-015 | P1 | Telemetria, custo e limite de uso de IA do kit-ai-builder sem execução real comprovada | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| EDG-017 | P1 | materials-api com auth decorativa | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| EDG-018 | P1 | verify_jwt não revisado por categoria (service/supervisor) nas edges | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| EDG-019 | P1 | Edge mockup-assistant deployada sem UI/hook que a chame | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| EDG-020 | P1 | Outbox de webhooks (process-webhook-outbox) desativado, sem caminho de despacho ativo | Resolvido entre 14 e 25/12; prova no código ou no retrato do banco |
| EDG-021 | P1 | 62 edges em drift desde 04/10 não foram republicadas pelo workflow oficial | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| EST-005 | P1 | Biblioteca de prazo de producao (Bloco H) sem consumidor | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| EST-006 | P1 | Dropbox: UI nunca pede próxima página | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| EST-008 | P1 | Gráfico de estoque mostra números e nomes de fornecedor fabricados quando não há histórico real | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| EST-009 | P1 | Preços de personalização e tabelas de customização da SPOT sem sincronização semanal agendada | Resolvido entre 14 e 25/12; prova no código ou no retrato do banco |
| EST-012 | P1 | Notas de estoque por variante existem no banco, mas a tela nunca aparece para o vendedor | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| EST-013 | P1 | Produtos descontinuados na SPOT continuam ativos no catálogo | Resolvido entre 14 e 25/12; prova no código ou no retrato do banco |
| EST-014 | P1 | Catálogo de produtos da SPOT parou de atualizar há cerca de 5 meses | Resolvido entre 14 e 25/12; prova no código ou no retrato do banco |
| EST-015 | P1 | Upload de imagens da galeria XBZ (17.709 fotos) nunca foi implementado | Resolvido entre 14 e 25/12; prova no código ou no retrato do banco |
| INF-014 | P1 | Não há como confirmar se o Sentry/GlitchTip está ativo no site em produção | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| KIT-001 | P0 | 119 Confirmar configuração sem falso sucesso | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| KIT-002 | P0 | 146 Implementar validações impeditivas e observações | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| KIT-003 | P0 | Arredondamento monetário do kit usa float, sem política de centavos nem paridade com o banco | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| KIT-004 | P0 | Custo de personalização pode virar R$0 silenciosamente quando falta preço | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| KIT-006 | P0 | Preço do kit cai para o preço base quando falta preço promocional | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| KIT-007 | P0 | RPC de orçamento do kit não revalida preço nem quantidade mínima no servidor | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| KIT-010 | P1 | Posicionar/escalar arte sobre a área | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| KIT-012 | P1 | 027 Restaurar kits existentes | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| KIT-015 | P1 | 067 Selecionar variantes comercializáveis | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| KIT-016 | P1 | 073 Editar quantidades por linha | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| KIT-017 | P1 | 077 Trocar produtos mantendo intenção | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| KIT-018 | P1 | 088 Selecionar ou substituir embalagem | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| KIT-019 | P1 | 109 Tratar ausência de caixa adequada | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| KIT-020 | P1 | 116 Validar dimensões da aplicação | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| KIT-021 | P1 | 118 Permitir personalização da embalagem | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| KIT-022 | P1 | 125 Construir prévias de frente e verso | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| KIT-024 | P1 | 142 Identificar kit e cliente corretamente | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| KIT-025 | P1 | 164 Duplicar composição com independência | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| KIT-026 | P1 | 165 Gerenciar favoritos e organização da biblioteca | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| KIT-027 | P1 | Aplicar sugestao ao editor de verdade | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| KIT-028 | P1 | Arredondamento monetário | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| KIT-031 | P1 | Conflito entre dois editores do mesmo kit não tem tela de resolução | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| KIT-032 | P1 | Construir prévias de frente e verso | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| KIT-033 | P1 | Consultar técnicas elegíveis por produto, componente e variante | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| KIT-035 | P1 | Estoque, variantes e cache do catalogo | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| KIT-037 | P1 | Fonte autoritativa de preço | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| KIT-038 | P1 | Fundamentar sugestoes no catalogo real | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| KIT-039 | P1 | Identificar kit e cliente corretamente | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| KIT-043 | P1 | Permitir personalização da embalagem | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| KIT-046 | P1 | Posição e tamanho da arte no mockup são fixos, não vêm da área real de impressão | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| KIT-047 | P1 | Prévia frente/verso | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| KIT-049 | P1 | Resumo comercial final: frete passou de tabela fixa para plano real, mas falta rótulo de parcelas | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| KIT-050 | P1 | Selecionar variantes comercializaveis | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| KIT-051 | P1 | Selecionar área e face de aplicação | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| KIT-053 | P1 | Trocar produtos mantendo intencao | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| KIT-054 | P1 | Validar dimensões da aplicação | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| KIT-055 | P1 | Validar orcamento e compatibilidade da IA | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| KIT-059 | P1 | Área/geometria enviada ao generate-mockup | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| KIT-060 | P1 | /admin/kit-templates e /admin/kit-templates/metricas sem link para supervisor | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| KIT-061 | P1 | Painel de colaboração entre vendedores (KitCollaborationPanel) nunca montado em nenhuma tela | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| KIT-072 | P2 | Migration 20260604000005 nao aplicada/registrada | Resolvido entre 14 e 25/12; prova no código ou no retrato do banco |
| KIT-084 | P2 | 033 Normalizar identificadores de catálogo | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| MAG-001 | P0 | Banco ainda permite alterar revistas direto por SQL, driblando as regras do app (contrato RPC-only não aplicado) | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| MAG-004 | P1 | Ciclos de publicar/duplicar/revogar sem teste automático real em CI | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| MOC-001 | P1 | Compartilhamento do mockup usa URL pública em vez de PDF timbrado com link assinado de 7 dias | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| MOC-002 | P1 | Exclusão de mockup não verifica se está anexado a um orçamento | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| MOC-003 | P1 | Exclusão de mockup é delete físico, sem soft delete | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| MOC-004 | P1 | Fila de lote do Magic Up sempre reporta sucesso mesmo com falhas em todas as gerações | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| MOC-006 | P1 | Magic Up grava a imagem gerada em base64 na tabela em vez de subir para storage privado | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| MOC-007 | P1 | Mockup continua gravando em bucket público (mockup-assets) em vez de mockup-private/{uid} | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| MOC-009 | P1 | Assistente de IA do mockup ("Matheus") nunca foi ligado à edge real | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| MOC-010 | P1 | Botão WhatsApp do Magic Up não envia imagem | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| MOC-013 | P1 | Midia XBZ: worker de galeria F2.1-F2.6 (17.709 imagens discovered) | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| MOC-014 | P1 | Mockup ainda usa URL pública (getPublicUrl) em vez de URL assinada | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| MOC-015 | P1 | Mockup salva product_id/technique_id nulos no retry só para não falhar | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| MOC-018 | P1 | Área de impressão/personalização usa posição fixa (50,50) em vez da geometria real por área | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| MOC-038 | P2 | AIMockupAssistant com resposta real | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| MOC-062 | P2 | Tela admin de prompts de IA (MockupPromptManager) e tabelas mockup_prompt_configs/history sem efeito real | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| NOT-003 | P1 | collections-watcher dedupe por data | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| NOT-004 | P1 | Chave do provedor de e-mail (Resend) está vazia e não documentada | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| NOT-005 | P1 | Envio e reenvio de webhooks de saída nunca rodam de fato (sem cron ligado) | Resolvido entre 14 e 25/12; prova no código ou no retrato do banco |
| NOT-007 | P1 | Relatórios agendados são marcados como 'enviados' por e-mail mesmo quando o e-mail não sai | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| NOT-008 | P1 | Fila webhook_outbox e seu cron ficaram desligados e nunca rodaram | Resolvido entre 14 e 25/12; prova no código ou no retrato do banco |
| NOT-013 | P2 | Colunas de controle de disparo de notificação nunca foram criadas no banco | Resolvido entre 14 e 25/12; prova no código ou no retrato do banco |
| NOT-026 | P2 | Tela de segurança ainda lê a tabela antiga de notificações (vazia) em vez da tabela real | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| NOT-048 | P3 | Migration 20260601152818 nao aplicada/registrada | Resolvido entre 14 e 25/12; prova no código ou no retrato do banco |
| ORC-001 | P0 | Alçada de aprovação de desconto (approval_required_above) nunca ligada ao app — risco financeiro | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| ORC-002 | P0 | CHECK de order_items ainda diverge do trigger de subtotal | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| ORC-004 | P0 | Sem trigger BEFORE DELETE protegendo orçamento aprovado/convertido (+ CASCADE e confirmação em massa) | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| ORC-005 | P0 | Trigger de banco que valide transições de status de orçamento (bloquear pares proibidos) | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| ORC-006 | P0 | Preço de orçamento regular sem validação servidor contra catálogo | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| ORC-007 | P0 | Preço/lote/estoque do orçamento de kit validados só no cliente — correção pronta mas não mergeada (risco financeiro) | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| ORC-010 | P1 | CNPJ alfanumérico (novo formato da Receita Federal) continua rejeitado | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| ORC-011 | P1 | CartsListPage não valida produto descontinuado | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| ORC-012 | P1 | Consumidores de URL de mockup/arte ainda guardam a URL crua (sem signed URL/caminho) | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| ORC-013 | P1 | Corrida (race condition) em updateQuoteStatus — sem RPC transacional com CAS | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| ORC-015 | P1 | Função fn_quotes_recalc_subtotal_from_items não garante desconto único (percentual vs valor) — alarme de corrupção dispara | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| ORC-016 | P1 | Levantamento das cotações já gravadas sem custo de personalização (template) | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| ORC-017 | P1 | Levar discount_approval_requests a expired via cron | Resolvido entre 14 e 25/12; prova no código ou no retrato do banco |
| ORC-018 | P1 | MOQ (quantidade mínima) não é validada no envio do orçamento comum | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| ORC-019 | P1 | Markup por linha x markup agregado continua divergente — teste ainda marcado it.fails | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| ORC-020 | P1 | Orçamentos em bucket privado quotes-private/{created_by} — não implementado | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| ORC-022 | P1 | QuotesKanbanPage não trata erro de carregamento (mostra colunas vazias) | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| ORC-023 | P1 | Registrar as fórmulas das RPCs transacionais de cotação | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| ORC-025 | P1 | Restaurar rascunho de orcamento em EDICAO | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| ORC-026 | P1 | Tabela de transições de status de quotes + teste SQL não estão no CI | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| ORC-027 | P1 | Trigger 'carrinho pronto exige itens' (seller_carts) e migration 20260710203410 não aplicada/registrada | Resolvido entre 14 e 25/12; prova no código ou no retrato do banco |
| ORC-028 | P1 | Trocar getPublicUrl do PDF da proposta por createSignedUrl | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| ORC-029 | P1 | crm-callback-reprocess com lógica duplicada | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| ORC-030 | P1 | Arredondamento monetario do orcamento de kit ainda em float por linha, sem padronizacao | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| ORC-031 | P1 | Ação 'Anexar mockups' no orçamento — serviço de mockups do cliente não é consumido aqui | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| ORC-034 | P1 | E07 — 3 itens P1 sem decisão (trigger preço quote_items, trigger carrinho seller_carts, handle_password_reset_request) | Resolvido entre 14 e 25/12; prova no código ou no retrato do banco |
| ORC-037 | P1 | Técnicas: lista lê uma tabela e mutações escrevem em outra (F11) | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| ORC-038 | P1 | Workflow e2e-quotes.yml ('E29', foco em orçamentos) desativado / com teste duplicado | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| ORC-039 | P1 | _expected_version obrigatório / optimistic locking nas RPCs de aprovação de desconto | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| ORC-041 | P1 | tests/lib/personalization/adapters/price-response.adapter.test.ts: markup default ausente | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| ORC-042 | P1 | /admin/limites-desconto sem link | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| ORC-043 | P1 | 7 peças de orçamento órfãs (assinatura, aprovação, validade, margem, filtros, navegação, editor de itens) | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| ORC-044 | P1 | Cartao de prazo de producao (ProductionLeadTimeCard + useProductionLeadTime) nunca montado no orcamento | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| ORC-045 | P1 | Componente orfao SellerDiscountLimitsPanel | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| ORC-046 | P1 | Componente órfão QuoteSignaturePad (fluxo de assinatura do cliente inexistente) | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| ORC-047 | P1 | Conversão de orçamento em pedido (convert_quote_to_order) sem UI que chame a RPC | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| ORC-048 | P1 | DiscountApprovalQueue órfão (351 linhas) escreve status de orçamento sem o caminho único | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| OUT-001 | P1 | Artefatos mortos na raiz e mock no caminho de produção (ProductMatchPage) | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| OUT-002 | P1 | Editor de Workflows de IA (/admin/workflows) sem persistência | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| OUT-049 | P3 | Uso de realtime subscriptions no front | Resolvido entre 14 e 25/12; prova no código ou no retrato do banco |
| TST-008 | P1 | RLS: usuário B não abre kit de A por id direto | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| TST-012 | P1 | Teste live/real contra banco para o orçamento do Kit Maker (idempotência, atomicidade, concorrência) | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| TST-013 | P1 | Teste orientado a dado de protecao/papel nas 141 rotas | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| TST-016 | P1 | Testes reais de banco (transações, concorrência, orçamento salvo) do Kit Maker não existem | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| TST-018 | P1 | docs/qa/hooks-sem-teste.md + testes dos hooks do caminho do dinheiro | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| TST-019 | P1 | 39 testes de prioridade máxima (P0, Vitest) continuam só esqueleto, sem cenário real | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| TST-024 | P1 | Simulacao S14 — dois editores salvam a mesma revisao: conflito detectado sem atualizacao perdida | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| TST-026 | P1 | Suite P0 de resiliencia (vitest + Playwright) em skip | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| TST-027 | P1 | Testes de fachada: it.skip em tests/p0 e varredura de .skip/.only | Já resolvido na revalidação de 05–14/12; não foi reauditado |
| TST-304 | P3 | Migration 20260621212000 nao aplicada/registrada | Resolvido entre 14 e 25/12; prova no código ou no retrato do banco |
| UI-016 | P2 | Kit Maker: botões pequenos demais para tocar no celular (menos de 44px) e tabela da Revisão sem legenda para leitor de tela | Já resolvido na revalidação de 05–14/12; não foi reauditado |

## 9. Achados fora de escopo

_Vazio. Preencher durante a execução: etapa, data, agente, o que foi visto, arquivo e linha. Achado de segurança não entra aqui; vai ao dono em privado._
