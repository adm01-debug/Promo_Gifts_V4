# O que falta no sistema (14/12)

**65 itens abertos. 32 dependem de uma decisão, credencial, migration ou ação de infra sua.** Os outros 33 eu executo sem perguntar nada.

Varredura no commit [`4d1c7c6`](https://github.com/adm01-debug/Promo_Gifts_V4/commit/4d1c7c6edadc07148ab563e7b69e4f4ff6e782bd) (= `origin/main` em 13/12 20:03 BRT). Nenhum arquivo de código foi alterado para produzir este relatório.

- Dossiê com cada item, evidência e nota do verificador: [`itens.md`](./itens.md)
- Planilha: [`itens.csv`](./itens.csv)

## Por situação

| Situação | Itens |
|---|---|
| Implementado com falha | 18 |
| Parado ou bloqueado | 15 |
| Existe, mas falta ligar de ponta a ponta | 13 |
| Iniciado e abandonado | 8 |
| Regra de negócio indefinida (decisão sua) | 5 |
| Planejado e nunca iniciado | 3 |
| Não verificável daqui | 3 |

## Por área

| Área | Itens |
|---|---|
| Segurança, LGPD e acesso | 11 |
| Orçamentos e propostas | 10 |
| Produtos e catálogo | 7 |
| BI e inteligência comercial | 6 |
| Revista digital | 5 |
| Clientes e CRM | 4 |
| Dados e banco | 3 |
| Mockup e IA | 3 |
| Pedidos | 3 |
| Infra, CI e configuração | 3 |
| Frete | 2 |
| Fornecedor XBZ · Fornecedor SPOT · Kit Maker · Integrações · Notificações · Multiempresa · PromoFlix · Bitrix24 | 1 cada |

## Por severidade e esforço

| | alta | média | baixa |
|---|---|---|---|
| **Itens** | 15 | 37 | 13 |

Esforço: 43 pequenos, 17 médios, 5 grandes. A maior parte do que está quebrado é de arrumar rápido — o gargalo é decisão e migration, não trabalho de código.

O que trava os 32 bloqueados: **15 migration/DDL em produção**, **14 decisão de negócio sua**, **2 credencial**, **2 infra/DNS**.

---

## O que mais pesa no negócio

### 1. O vendedor não consegue mandar orçamento para o cliente aprovar

Cinco peças do mesmo fluxo, todas prontas, nenhuma ligada:

- A tela pública onde o cliente aprova (305 linhas, com assinatura, aprovar e recusar) **não tem endereço no site**. É o único componente de página do sistema que está declarado e nunca foi montado em nenhuma rota (`TE-01`).
- A janela de "gerar e enviar link de aprovação" está montada na tela do orçamento, mas **nenhum botão a abre** — `approvalOpen` nasce `false` e nunca vira `true` em lugar nenhum do repositório (`TE-02`, `F-01`).
- Mesmo se abrisse, ela monta o endereço `/aprovacao/<token>` e a rota cadastrada é `/aprovar/:token` — o cliente cairia em página não encontrada (`F-01`).
- O link que o vendedor manda hoje pelo WhatsApp aponta para a tela interna protegida, então **o cliente cai na tela de login** (`F-02`).
- No funil, a legenda promete arrastar o card para Aprovado/Rejeitado e o sistema recusa o movimento (`TE-06`).

Parte disso é intencional: o `champions-ownership.ts` desligou a aprovação em 13/12 porque ela passou a pertencer ao Promo Champions V2.1 (RN-24). **Mas o e-mail transacional `quote_approval_link` e o botão de WhatsApp continuam montando e enviando essa URL ao cliente.** Ou seja: o cliente recebe um link que não abre. Essa é a decisão nº 1 que preciso de você — religar o portal aqui ou tirar o link do e-mail e do WhatsApp.

### 2. 18 migrations aprovadas estão na main e nunca foram aplicadas em produção

Passaram por PR, foram mergeadas, o front foi para o ar — e o banco nunca recebeu. Cada uma mata uma funcionalidade inteira que, para quem olha o código, parece pronta (`D-01`). As que doem mais:

| O que está morto em produção | Migration que falta aplicar |
|---|---|
| Enviar a revista por link para cada cliente (diálogo, tela do cliente e registro de leitura prontos) | `20261223180000_revista_link_por_cliente.sql (aplicada em produção fora do fluxo do workflow; conferida em 2026-12-14 — ver docs/auditoria/2026-12-14/RECONCILIACAO-APPLY-20261214.md)` |
| Colaborador convidado para um kit não consegue nem abrir o kit | `20261223190000`, `20261224100000` |
| PDFs de proposta no balde `art-files` podem ser baixados por **qualquer vendedor logado** — preço, desconto e margem de outro vendedor | `20261223110000_art_files_leitura_por_dono.sql` |
| Catálogo e estoque da SPOT congelados: o preço que o vendedor vê é de **junho** | 4 migrations de cron SPOT |
| Isolamento por empresa escrito errado em 8 permissões de atributos de produto: a regra sempre passa | `20261224160000_corrige_tautologia_rls_atributos.sql` |

A da SPOT e a do `art-files` são as urgentes. A do isolamento por empresa não vaza nada hoje porque só existe uma organização — vaza no dia em que entrar a segunda.

### 3. O BI do cliente mostra número inventado como se fosse real

Existe uma lista fixa escrita no código (`MOCK_CLIENT_STATS`: "Garrafas e Squeezes R$ 18.200", "Canetas Premium R$ 12.300") que entra no lugar do dado quando o cliente não tem histórico. O sistema marca internamente `isMock: true`, mas **seis telas leem esse dado sem checar a marca** (`M-01` a `M-06`):

- "Categoria favorita: X (Y% do total)" aparece na ficha como fato.
- O alerta de risco de churn escreve "última categoria forte — gancho natural de reativação" e orienta a abordagem comercial. Para um cliente sem histórico, que é justamente quem dispara o alerta de churn, a frase é 100% inventada.
- O botão **"Copiar resumo executivo"** monta o texto com esses números e o toast manda colar no WhatsApp, e-mail ou CRM. O PPTX do mesmo botão carimba "Dados simulados"; o texto copiado não carimba nada.

**Dado fabricado sai do sistema para o cliente final sem nenhuma marca.** Não depende de você: são seis ajustes pequenos.

### 4. O aceite de Termos e Privacidade (LGPD) não é gravado em lugar nenhum

O app chama `record_consent` em todo login. **A função não existe no banco de produção.** O erro é engolido de propósito (`.then(undefined, () => undefined)`), então ninguém nunca percebeu. Não há trilha de auditoria de quem aceitou o quê (`B-01`).

E aplicar a migration que está pendente **não resolve**: ela cria a função gravando em colunas (`granted`, `source`, `ip`) que a tabela real de produção não tem, e o `CREATE TABLE IF NOT EXISTS` vira no-op porque a tabela já existe em outro formato. A função seria criada e falharia em toda chamada (`B-02`). Precisa ser reescrita antes de aplicar.

### 5. Não dá para cadastrar nem editar um cliente dentro do sistema

Só listar e buscar. Não existe em lugar nenhum do sistema a tela de criar ou editar cliente (`TE-05`, `F-06`). A ficha do cliente mostra dois cartões: não dá para editar, nem ver os orçamentos dele, nem o histórico de pedidos (`TE-04`). O cadastro vive só no CRM externo — e quando a devolução do CRM falha, ninguém é avisado: **56% das devoluções deram erro e nenhum alerta saiu** (`D-09`).

Pedido tem a mesma forma: existe tela de detalhe, mas não existe lista, nem menu, nem como andar o status (`F-07`).

### 6. Funcionalidade pronta no servidor que nenhuma tela aciona

- O **freio de tentativas** (login, aprovação de orçamento, IA) está implementado no servidor e o site nunca o aciona (`E-06`).
- A revista tem botões de reação (curtir, amei, ideia) prontos no servidor e no banco, e nenhum botão na tela (`E-02`).
- O envio de notificação individual ao usuário está pronto e ninguém dispara — nem tela, nem agendamento (`E-05`).
- A segunda senha (MFA) **não é exigida pelo servidor**: só 3 das 120 funções de borda a pedem (`D-12`).
- A rede de proteção dos 12 testes críticos — catálogo fora do ar, checkout bloqueado, admin fora do ar — continua desligada (`D-13`).
- A esteira de imagens do fornecedor XBZ nunca foi escrita: a função responde `not_implemented`, a tabela de apoio não existe no banco, o cron foi removido de vez depois de 317 respostas `401 service_misconfigured` em 24h, e a RPC de destino foi movida para o schema `archive` (`T-01`).

### 7. O painel de feature flags é um botão sem fio

Nove das treze chaves não são lidas por nenhuma tela (`K-01`). Ligar ou desligar ali não muda nada no produto. Ainda: os créditos do gerador de mockup têm saldo, limite e extrato, mas **nada é cobrado nem bloqueado** (`K-04`); e o menu tem o item "Sincronização Bitrix" cuja tela e cuja chamada não existem (`E-04`).

---

## Como foi medido

Nove frentes independentes varreram o repositório em paralelo, cada uma com um verificador adversarial próprio — um segundo agente que recebeu os achados e tentou **refutar** cada um abrindo os arquivos citados.

| Frente | O que procurou | Achados |
|---|---|---|
| `todos` | TODO, FIXME, `not_implemented`, `@deprecated` sem substituto | 5 |
| `mocks` | dado simulado ou fixo em caminho de produção | 8 |
| `handlers` | botão, formulário e campo sem efeito | 7 |
| `telas` | rota registrada com tela incompleta, CRUD parcial, rota sem link | 10 |
| `backend-ausente` | chamada a RPC, tabela ou edge function que não existe ou foi arquivada | 4 |
| `edges-ociosas` | as 118 funções de servidor × quem as chama no front | 8 |
| `kill-switches` | flag, guarda e constante que desligam fluxo | 7 |
| `fluxo-parcial` | 4 fluxos centrais seguidos ponta a ponta no código | 8 |
| `docs-pendencia` | pendências declaradas nos docs, reconferidas no código de hoje | 16 |

**73 achados brutos → 7 eram o mesmo item achado por duas frentes → 1 foi refutado → 65 itens únicos.**
Veredito final: **59 CONFIRMADO, 6 DUVIDOSO**. Todo achado cita arquivo e linha que o verificador abriu.

Custo: 18 agentes, 698 chamadas de ferramenta, 36 minutos.

### Censo do repositório

3.864 arquivos em `src/` (353 páginas, 1.513 componentes, 761 hooks) · 118 edge functions · 3.409 migrations · 1.208 testes unitários · 581 specs E2E · 142 rotas (123 de produção).

### O único achado refutado

"Webhook que falha não é reenviado: não existe fila de retentativa" — **falso**. O verificador encontrou a fila: ela se chama `webhook_outbox` (com `attempts`, `max_attempts`, `next_attempt_at` e `dead_letter`), tem processador (`fn_process_webhook_outbox_batch`), painel no admin e dois crons ativos — reprocessamento a cada 2 e a cada 10 minutos. Registrado em `itens.md` como `D-14` para não ser reinvestigado.

## O que NÃO foi verificado

Afirmações que eu **não** posso sustentar com evidência, e por quê:

1. **O estado real do banco de produção.** Os conectores `SUPABASE - GESTÃO DE PRODUTOS` e `GESTÃO DE CLIENTES` precisam de autorização sua nas configurações do claude.ai. Tudo que este relatório diz sobre o banco foi lido **dos arquivos de migration e do inventário**, não do banco vivo. Em particular: as 18 migrations não aplicadas (`D-01`) vêm do ledger do repositório; se alguma foi aplicada fora do workflow, o número cai.
2. **As 3 pendências marcadas "Não verificável daqui"** (`K-05` Turnstile sem chave, `K-06` DNS da revista, `D-15` testes rodando contra produção): dependem de ver variáveis de ambiente e configuração de infra que não existem neste container.
3. **Nenhum typecheck, lint, teste, build ou deploy foi executado.** Este relatório não alterou código, então não havia o que validar. Nenhuma das correções descritas foi aplicada nem testada.
4. **O inventário oficial do repo (`inventario/estado/`) é de 07/12** — 7 dias atrasado em relação ao commit varrido. Onde ele e o código divergiram, vale o código.
5. **`PENDENCIAS.md` é de 09/11** e trata só de workflows de CI. Não foi usado como fonte de estado atual.
