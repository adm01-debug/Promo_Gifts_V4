# Regras de domínio que o código não deixa óbvio — referência para agentes

Ler quando mexer em permissões, papéis, dashboard, violações ou dados de seed. Cada item traz
`arquivo:linha`. O que está aqui foi lido no código do HEAD em 14/12/2026; itens com a marca
**corrigido em 14/12/2026** descreviam comportamento que não existe mais e foram reescritos.

## Autorização — não confie no que o nome do guard promete

- `AdminGuard` decide por `user?.role === "admin" || user?.isAdmin === true`
  (`src/guards/index.tsx:49`). `SupervisorGuard` exige `isAdmin`, `roleFromDb` ou `role === "admin"`
  (`:88`) e **recusa** papel vindo de `user_metadata`, que o próprio usuário pode editar via
  `updateUser`. Não existe mais bypass por sufixo de e-mail (`@securitywatch.com`) em `src/guards/`.
- Os guards decidem **no client**, lendo `user?.role` / `user?.isAdmin` do `useAuth`. A barreira real
  é RLS no banco (`docs/agentes/banco.md`) — nunca trate o guard como controle de acesso.
- **Três vocabulários de papel, nenhum igual ao do banco:** `src/constants/roles.ts` define
  `admin | manager | user | viewer`; `src/types/auth.types.ts:27` e `src/types/role.ts:30` incluem
  `supervisor`; e o enum `app_role` do banco tem `admin, user, Admin, Analyst, Manager, User`. O guard
  não checa `supervisor` — quem usa esse valor é `EmployeeEditDialog.tsx:157`, que é papel de
  **colaborador** (`employees`), outra entidade. Antes de adicionar papel, decida qual lista é a canônica.
- **Permissões granulares são reais, não stub:** `useGranularPermissions.ts:310` chama `has_permission`
  e `:335` chama `get_user_permissions`. No banco (medido em 14/12/2026) as duas existem e são
  `SECURITY DEFINER` com `search_path=public`: `get_user_permissions` faz join
  `user_roles → roles → role_permissions → permissions` e `has_permission(uuid, text)` devolve `boolean`
  sobre 32 permissões e 65 vínculos. Não existe `check_permission`; o hook usa o nome certo.
- `sql/create_missing_rpcs.sql` é **órfão histórico**: o `:55` dele concede `EXECUTE` de `has_role` a
  `anon`, o que já foi revogado pelo banco em `20260712221249_6575793a`. **Não execute esse arquivo** —
  ele reverte a revogação e reabre a RPC para o papel anônimo.

## Dashboard — os gráficos vêm de query, não de constante

Os pontos passam por `useMemo` a partir de `activityChart` / `productivityChart`
(`src/pages/DashboardPage.tsx:110-124`): quando a série não tem dado o hook devolve `hasData: false` e o
painel mostra estado vazio — não há `fallbackActivityData`/`fallbackProductivityData` no código. A origem
da série é `activity_logs` / `productivity_logs` (`useProductivityComparison.ts:148`,
`useWeeklyProductivityInsights.ts:84`). **Corrigido em 14/12/2026**: a versão anterior desta nota dizia
que `DashboardCharts.tsx:34`/`:56` passavam constantes direto ao gráfico; hoje `:71-72` só recebe
`activity`/`productivity` por props.

## Edge functions — as duas que faltavam existem

`sync-whatsapp-templates` e `award-gamification-points` existem em `supabase/functions/` (60 pastas
contadas em 14/12/2026). **Corrigido em 14/12/2026**: a nota anterior listava as duas como ausentes com
base em `ESTADO_ATUAL.md` §5.5; o arquivo está na raiz do repo (`ESTADO_ATUAL.md`, 982 linhas) e está
desatualizado nesse ponto.

## Dados de seed — apontam para produção

- `seed/` tem fixtures JSON **e** scripts que escrevem direto no projeto de produção
  (`docs/agentes/banco.md`). Rodar um script de `seed/` por engano grava em produção.
- `seed/internet_access_settings.json` tem nomes próprios de colaboradores, UUIDs e o domínio de um
  cliente real. `seed/session_recordings.json` tem até o ref do projeto dentro de um `window_title`.
  **Não publique conteúdo de `seed/` em resposta, issue ou PR.**
- O E2E cobre login, recuperação de senha, 404, acessibilidade e relatório de verificação
  (`e2e/auth.spec.ts`, `forgot-password.spec.ts`, `not-found.spec.ts`, `a11y.spec.ts`,
  `verify-report.spec.ts`) — não existe fixture de E2E contra produção para preservar.

## LGPD / privacidade

- `supabase/functions/delete-user-data` é o caminho de exclusão de dados do titular; mexer nele é
  mudança de contrato de compliance → chame o dono.
- `docs/DATA_PRIVACY.md` e `VPAT.md` (raiz) descrevem compromissos que o código não necessariamente
  cumpre; trate como intenção, não como estado.
- O agente desktop captura tela, teclas e janelas ativas (`docs/agentes/desktop-agent.md`): qualquer
  mudança no que é coletado é decisão de negócio, não de engenharia.

## UI

- Rotas vêm de `ROUTES` em `src/constants/routes.ts`; `PUBLIC_ROUTES` é a lista que escapa do
  `AuthGuard`. Rota nova = entrada em `ROUTES` + `<Route>` em `src/routes/AppRoutes.tsx` + entrada no
  menu, senão a tela existe e ninguém chega nela.
- As páginas entram por `lazy(() => import(...))` (116 chamadas em `src/routes/AppRoutes.tsx`) dentro de
  `RouteErrorBoundary` (`src/components/layout/RouteErrorBoundary.tsx`) + `Suspense` com
  `BrandedSplash` (`src/components/ui/LoadingSpinner.tsx`) — ao adicionar página, siga o mesmo padrão ou
  o bundle inicial cresce. **Corrigido em 14/12/2026**: os dois componentes não ficam em
  `src/components/`, ficam em `ui/` e `layout/`.
- `src/hooks/` tem 504 arquivos planos: **procure antes de criar** (`ls src/hooks | grep <tema>`). Há
  famílias de hooks com nomes quase iguais.