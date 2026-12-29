/**
 * anonymize-user — Edge Function autenticada (verify_jwt: true)
 *
 * LGPD — direito ao esquecimento. O usuário anonimiza o PRÓPRIO perfil:
 * exige frase de confirmação explícita para evitar invocação acidental.
 *
 * POST /functions/v1/anonymize-user
 * Body: { confirm_phrase: "EXCLUIR MINHA CONTA" }
 * Response 200: { anonymized: true, wiped: { profile, login_attempts } }
 *
 * O que faz (service_role, transacional por passo):
 *   1. profiles: zera PII (nome, email, telefone, avatar, departamento,
 *      preferências, bitrix_id) — is_active continua true: só desativa
 *      depois do ban confirmar, senão uma falha no passo 3 deixaria
 *      conta logável com perfil morto.
 *   2. login_attempts: apaga as linhas do usuário (email + user_id).
 *   3. auth.users: anonimiza e-mail/telefone/user_metadata e bane a
 *      conta (~100 anos) — passo irreversível, por último: se um wipe
 *      anterior falhar o usuário ainda consegue logar e retentar.
 *      Só então marca profiles.is_active=false.
 *   4. Encerra todas as sessões do usuário (revoke + signOut global).
 *
 * O que NÃO faz (documentado):
 *   - Não apaga auth.users nem linhas de negócio (quotes/orders/carts):
 *     FKs e a trilha de auditoria precisam permanecer íntegras. Exclusão
 *     física completa é processo manual escalado (admin_audit_log).
 *   - Não reescreve admin_audit_log/audit_log: trilhas de segurança são
 *     interesse legítimo e não contêm PII além do user_id (uuid opaco).
 */
import { parseBodyWithSchema, z } from "../_shared/zod-validate.ts";
import { getCorsHeaders } from "../_shared/cors.ts";
import { authorize } from "../_shared/authorize.ts";
import { createStructuredLogger } from "../_shared/structured-logger.ts";
import { getOrCreateRequestId } from "../_shared/request-id.ts";
import { writeAuditEntry, extractRequestMeta } from "../_shared/audit-log.ts";

const AnonymizeUserSchema = z.object({
  confirm_phrase: z.literal("EXCLUIR MINHA CONTA"),
});

function jsonRes(
  corsHeaders: Record<string, string>,
  body: unknown,
  status = 200,
) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req: Request) => {
  const corsHeaders = getCorsHeaders(req);
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return jsonRes(corsHeaders, { error: "method_not_allowed" }, 405);
  }

  const requestId = getOrCreateRequestId(req);
  const log = createStructuredLogger({ fn: "anonymize-user", requestId, req });
  log.info("request_start");

  const auth = await authorize(req);
  if (!auth.ok) return auth.response;

  const { user, supabaseAdmin } = auth;
  const userId = user.id;
  const email = user.email ?? null;

  try {
    const confirmationRequired = {
      error: "confirmation_required",
      message:
        "Envie { confirm_phrase: 'EXCLUIR MINHA CONTA' } para confirmar a anonimização irreversível.",
    };
    const parsed = await parseBodyWithSchema(req, AnonymizeUserSchema, corsHeaders, {
      requestId,
      emptyBody: {},
      legacy: { json: confirmationRequired, validation: () => confirmationRequired },
    });
    if ('error' in parsed) return parsed.error;

    const anonymizedEmail = `deleted-${userId}@anonymized.invalid`;

    // 1) Anonimiza o perfil — uuid opaco preserva FKs sem vazar identidade.
    //    is_active vira false no passo 3, ANTES do ban de auth.users:
    //    flag falha → aborta com a conta íntegra e re-tentável; ban
    //    falha → a flag é revertida. Nunca sobra estado que só um admin
    //    possa reparar (conta banida com flag ativa, ou inativa com
    //    login vivo).
    const { error: profileErr, count: profileCount } = await supabaseAdmin
      .from("profiles")
      .update({
        full_name: "Usuário excluído",
        email: anonymizedEmail,
        phone: null,
        avatar_url: null,
        department: null,
        preferences: null,
        bitrix_id: null,
      }, { count: "exact" })
      .eq("user_id", userId);
    if (profileErr) {
      log.error("profile_anonymize_failed", { error: profileErr.message });
      return jsonRes(corsHeaders, { error: "anonymize_failed" }, 500);
    }

    // 2) Apaga tentativas de login (email + user_id carregam PII direta).
    //    ilike cobre variações de case de linhas legadas — a edge nova já
    //    normaliza para lowercase, mas histórico pode ter misto.
    // O filtro .or() é só um superconjunto: aspas no valor protegem ',',
    // '(' e ')' do parser do PostgREST. O escape roda em DOIS níveis:
    // 1) ILIKE (Postgres usa `\` como escape default) — `\`→`\\`,
    //    `%`→`\%`, `_`→`\_`, para os curingas casarem literalmente;
    // 2) PostgREST — o parser de valores entre aspas consome um nível de
    //    barra antes de repassar ao Postgres, então TODA `\` resultante
    //    do nível 1 já chegou dobrada. `"` não pode ser escapada dentro
    //    de um valor entre aspas no PostgREST, então é trocada por `%` —
    //    o ilike casa qualquer char naquela posição e o superconjunto fica
    //    um pouco maior, sem perder a linha com a aspa literal. A seleção
    //    é refiltrada em JS com comparação exata case-insensitive antes de
    //    deletar só os ids confirmados.
    const ilikeEscaped = (email ?? "")
      .replace(/\\/g, "\\\\")
      .replace(/%/g, "\\%")
      .replace(/_/g, "\\_ ".trimEnd()); // trimEnd removes accidental trailing space
    // Two distinct escape layers — not double-escaping:
    // ilikeEscaped = PostgreSQL ILIKE layer (\→\\, %→\%, _→\_).
    // emailFilter = PostgREST quoted-value layer (each \ → \\, " → % fuzzy).
    const emailFilter = ilikeEscaped
      .replace(/\\/g, "\\\\") // codeql[js/double-escaping]
      .replace(/"/g, "%");
    const emailClause = emailFilter ? `,email.ilike."${emailFilter}"` : "";
    const emailLc = (email ?? "").toLowerCase();
    const isAttemptMatch = (r: { user_id: string | null; email: string | null }) =>
      r.user_id === userId ||
      (emailLc !== "" && typeof r.email === "string" &&
        r.email.toLowerCase() === emailLc);
    // PostgREST limita o SELECT a 1000 linhas por página. Paginação por
    // keyset (id > lastId, ordem estável) percorre o superconjunto mesmo
    // com deletes mutando o conjunto. O loop só prova expurgo completo
    // quando uma página volta vazia; se a segurança de tempo MAX_PAGES
    // for atingida antes, uma contagem exata no banco decide o
    // resultado (verif. abaixo).
    let attemptsErr: { message: string } | null = null;
    let attemptsWiped = 0;
    // login_attempts.id é UUID — o cursor começa nulo e o .gt() só entra
    // depois que a primeira página devolve um id real.
    let lastAttemptId: string | null = null;
    let exhausted = false;
    const nextAttemptPage = async () => {
      let query = supabaseAdmin
        .from("login_attempts")
        .select("id, user_id, email")
        .or(`user_id.eq.${userId}${emailClause}`)
        .order("id", { ascending: true })
        .limit(1000);
      if (lastAttemptId !== null) query = query.gt("id", lastAttemptId);
      return await query;
    };
    // MAX_PAGES é só segurança de tempo (~400k linhas varridas). Sucesso
    // exige uma página completamente vazia — nenhuma contagem de páginas
    // ou amostra parcial prova que o superconjunto acabou, pois linhas
    // não-candidatas (falsos positivos do ilike) podem preencher páginas
    // inteiras antes de um candidato real. Se o bound for atingido, a
    // resposta reporta incompleto, nunca sucesso com dados restantes.
    const MAX_PAGES = 400;
    for (let page = 0; page < MAX_PAGES && !exhausted && !attemptsErr; page++) {
      const { data: attemptRows, error: selErr } = await nextAttemptPage();
      if (selErr) {
        attemptsErr = selErr;
        break;
      }
      if (!attemptRows || attemptRows.length === 0) {
        exhausted = true;
        break;
      }
      lastAttemptId = attemptRows[attemptRows.length - 1].id;
      const ids = attemptRows.filter(isAttemptMatch).map((r) => r.id);
      if (ids.length === 0) continue;
      // Lotes de 200: `.in()` com até 1000 UUIDs gera URL de ~40KB e
      // estoura o limite de request-line do PostgREST — o delete falharia
      // e a página ficaria marcada como purgada sem estar.
      for (let off = 0; off < ids.length && !attemptsErr; off += 200) {
        const slice = ids.slice(off, off + 200);
        const { error: delErr, count } = await supabaseAdmin
          .from("login_attempts")
          .delete({ count: "exact" })
          .in("id", slice);
        if (delErr) {
          attemptsErr = delErr;
          break;
        }
        attemptsWiped += count ?? slice.length;
      }
    }
    if (!attemptsErr && !exhausted) {
      // Bound atingido não prova nem falha nem sucesso — só uma
      // contagem exata no banco decide: 0 candidatos restantes = purge
      // completo; >0 = realmente incompleto. Com curingas escapados o
      // superconjunto é quase exato; para email com `"` (único fuzzy
      // restante) a contagem pode incluir look-alikes — falha
      // conservadora, nunca sucesso com dados restantes.
      const { count: remain, error: countErr } = await supabaseAdmin
        .from("login_attempts")
        .select("id", { count: "exact", head: true })
        .or(`user_id.eq.${userId}${emailClause}`);
      if (countErr) {
        attemptsErr = countErr;
      } else if ((remain ?? 0) > 0) {
        attemptsErr = { message: "login_attempts_purge_incomplete" };
      }
    }
    if (attemptsErr) {
      // Fatal e de proposito: login_attempts guarda e-mail e IP do titular.
      // Seguir adiante baniria a conta com a PII de tentativas ainda legivel,
      // e o titular perderia o acesso que permitiria repetir o pedido.
      // O perfil ja anonimizado e o estado final seguro; a resposta permite
      // reexecutar somente este passo.
      log.error("login_attempts_wipe_failed", { error: attemptsErr.message });
      const wipeMeta = extractRequestMeta(req);
      await writeAuditEntry(supabaseAdmin, {
        user_id: userId,
        action: "anonymize_user.login_attempts_wipe_failed",
        resource_type: "login_attempts",
        resource_id: userId,
        ip_address: wipeMeta.ip,
        user_agent: wipeMeta.ua,
        status: "error",
        details: {
          error: attemptsErr.message,
          wiped_rows: attemptsWiped,
          profile_rows: profileCount ?? 0,
        },
        request_id: requestId,
        started_at: new Date().toISOString(),
        source: "edge:anonymize-user",
      });
      return jsonRes(
        corsHeaders,
        { error: "login_attempts_wipe_failed", wiped: { profile: profileCount ?? 0 } },
        500,
      );
    }
    // 2b) Consentimentos (LGPD, art. 18 VI): o direito de eliminacao inclui a base
    //     legal registrada em consent_logs. A tabela e append-only por trigger e so
    //     permite DELETE para service_role (esta edge). Falha aqui tambem e log, nao
    //     aborto: o perfil ja esta anonimizado e o expurgo pode ser repetido.
    let consentsPurged = 0;
    let consentsErr: { message: string } | null = null;
    try {
      const { error: consentErr, count } = await supabaseAdmin
        .from("consent_logs")
        .delete({ count: "exact" })
        .eq("user_id", userId);
      if (consentErr) {
        consentsErr = consentErr;
      } else {
        consentsPurged = count ?? 0;
      }
    } catch (consentThrow) {
      consentsErr = { message: String(consentThrow) };
    }
    if (consentsErr) {
      log.warn("consent_logs_wipe_failed", { error: consentsErr.message });
    }

    // 3) Desativa o perfil ANTES do passo irreversível. Se a flag falhar
    //    aqui, a conta está íntegra (login vivo, is_active true) e o
    //    usuário pode reinvocar a edge para retentar — não existe
    //    pendência órfã. Uma falha transitória de banco não pode deixar
    //    flag mentindo, então retenta uma vez; se ainda falhar, grava a
    //    pendência em admin_audit_log e ABORTA antes do ban — nunca se
    //    chega a uma conta banida com flag ativa.
    //    O await pode rejeitar a promise (falha de transporte) além de
    //    devolver {error} — o try/catch por tentativa impede que uma
    //    rejeição escape para o 500 genérico. `count` decide o sucesso:
    //    atualizar 0 linhas com perfil existente não é desativação; 0
    //    linhas sem perfil (profileCount=0) não tem o que desativar e
    //    conta como concluído.
    let deactivatedRows = 0;
    let deactivateDone = false;
    for (let attempt = 0; attempt < 2 && !deactivateDone; attempt++) {
      try {
        const { error: deactivateErr, count } = await supabaseAdmin
          .from("profiles")
          .update({ is_active: false }, { count: "exact" })
          .eq("user_id", userId);
        if (deactivateErr) {
          log.warn("profile_deactivate_failed", {
            error: deactivateErr.message,
            attempt: attempt + 1,
          });
        } else {
          deactivatedRows = count ?? 0;
          deactivateDone = deactivatedRows >= (profileCount ?? 0);
        }
      } catch (deactivateThrow) {
        log.warn("profile_deactivate_failed", {
          error: String(deactivateThrow),
          attempt: attempt + 1,
        });
      }
    }
    const deactivated = deactivateDone;
    if (!deactivated && (profileCount ?? 0) > 0) {
      const meta = extractRequestMeta(req);
      await writeAuditEntry(supabaseAdmin, {
        user_id: userId,
        action: "anonymize_user.deactivate_pending",
        resource_type: "profiles",
        resource_id: userId,
        ip_address: meta.ip,
        user_agent: meta.ua,
        details: {
          remediation:
            "UPDATE profiles SET is_active=false WHERE user_id=$1",
          attempts: 2,
          deactivated_rows: deactivatedRows,
          profile_rows: profileCount ?? 0,
        },
        request_id: requestId,
        started_at: new Date().toISOString(),
        status: "partial",
        source: "edge:anonymize-user",
      });
      // Aborta ANTES do ban: a conta continua íntegra e re-tentável.
      return jsonRes(corsHeaders, { error: "deactivate_failed" }, 500);
    }

    // 4) Passo irreversível por último: anonimiza auth.users (e-mail,
    //    telefone e user_metadata — updateUserById substitui o objeto
    //    inteiro) e bane a conta ~100 anos. Depois deste update o usuário
    //    não loga mais, então ele só roda quando os wipes de PII e a
    //    desativação já passaram. Se o ban falhar, a flag is_active é
    //    revertida (best-effort) — sem isso a conta ficaria "inativa"
    //    com login vivo, pendência que só admin destrava.
    // Rollback da flag quando o ban falha. O PostgREST resolve com
    // {error} em falha de banco — conferir error E count é o que prova
    // a reversão; um await sem checagem finge sucesso e deixa o perfil
    // "inativo" com login vivo, bloqueando o usuário de retentar.
    // Se a reversão não confirmar nem na retentativa, registra a
    // pendência de reativação em admin_audit_log — é o único estado
    // restante que precisa de reparo manual, e fica com trilha visível.
    const restoreActiveFlag = async () => {
      if (!deactivated || (profileCount ?? 0) === 0) return;
      let restoredRows = 0;
      let restored = false;
      for (let attempt = 0; attempt < 2 && !restored; attempt++) {
        try {
          const { error: restoreErr, count } = await supabaseAdmin
            .from("profiles")
            .update({ is_active: true }, { count: "exact" })
            .eq("user_id", userId);
          if (restoreErr) {
            log.warn("profile_reactivate_rollback_failed", {
              error: restoreErr.message,
              attempt: attempt + 1,
            });
          } else {
            restoredRows = count ?? 0;
            restored = restoredRows >= (profileCount ?? 0);
          }
        } catch (restoreThrow) {
          log.warn("profile_reactivate_rollback_failed", {
            error: String(restoreThrow),
            attempt: attempt + 1,
          });
        }
      }
      if (!restored) {
        const meta = extractRequestMeta(req);
        await writeAuditEntry(supabaseAdmin, {
          user_id: userId,
          action: "anonymize_user.reactivate_pending",
          resource_type: "profiles",
          resource_id: userId,
          ip_address: meta.ip,
          user_agent: meta.ua,
          details: {
            remediation:
              "UPDATE profiles SET is_active=true WHERE user_id=$1",
            attempts: 2,
            restored_rows: restoredRows,
            profile_rows: profileCount ?? 0,
          },
          request_id: requestId,
          started_at: new Date().toISOString(),
          status: "partial",
          source: "edge:anonymize-user",
        });
      }
    };
    try {
      const { error: authErr } = await supabaseAdmin.auth.admin.updateUserById(
        userId,
        {
          email: anonymizedEmail,
          phone: "",
          user_metadata: {},
          ban_duration: "876000h",
        },
      );
      if (authErr) {
        log.error("auth_user_anonymize_failed", { error: authErr.message });
        await restoreActiveFlag();
        return jsonRes(corsHeaders, { error: "anonymize_failed" }, 500);
      }
    } catch (authThrow) {
      log.error("auth_user_anonymize_failed", { error: String(authThrow) });
      await restoreActiveFlag();
      return jsonRes(corsHeaders, { error: "anonymize_failed" }, 500);
    }

    // 4) Revoga credenciais em duas camadas complementares:
    //    a) user_token_revocations — isTokenRevoked rejeita JWTs já emitidos
    //       (signOut sozinho deixa access tokens válidos até expirarem);
    //    b) admin.signOut global — invalida refresh tokens no GoTrue.
    //    Ambas falham de dois jeitos (resolve {error} OU rejeita a promise)
    //    e nenhuma deve esconder que a anonimização já ocorreu — por isso o
    //    catch local: o cliente recebe sessions:"partial", não um 500 cego.
    let sessionsWiped = true;
    try {
      const { error: revokeErr } = await supabaseAdmin.rpc(
        "revoke_all_user_tokens",
        { _user_id: userId },
      );
      if (revokeErr) {
        sessionsWiped = false;
        log.warn("token_revoke_failed", { error: revokeErr.message });
      }
    } catch (revokeThrow) {
      sessionsWiped = false;
      log.warn("token_revoke_failed", { error: String(revokeThrow) });
    }
    try {
      const { error: signOutErr } = await supabaseAdmin.auth.admin.signOut(
        auth.token,
        "global",
      );
      if (signOutErr) {
        sessionsWiped = false;
        log.warn("signout_failed", { error: signOutErr.message });
      }
    } catch (signOutThrow) {
      sessionsWiped = false;
      log.warn("signout_failed", { error: String(signOutThrow) });
    }

    log.info("user_anonymized", {
      userId,
      loginAttemptsWiped: attemptsWiped,
      consentsPurged,
      deactivated,
      sessionsWiped,
    });

    return jsonRes(corsHeaders, {
      anonymized: true,
      wiped: {
        // Conta real de linhas — `true` com 0 linhas mentiria que um
        // perfil foi anonimizado quando nem existia.
        profile: profileCount ?? 0,
        // A desativação roda antes do ban e aborta no fracasso — ao
        // chegar aqui `deactivated` é sempre true (não há pendência).
        deactivated,
        login_attempts: attemptsErr ? "failed" : (attemptsWiped),
        consents: consentsErr ? "failed" : consentsPurged,
        sessions: sessionsWiped ? "revoked" : "partial",
      },
    });
  } catch (err) {
    log.error("unhandled_error", { error: String(err) });
    return jsonRes(corsHeaders, { error: "internal_error" }, 500);
  }
});
