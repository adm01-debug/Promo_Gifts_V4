/**
 * Identidade do vendedor no CRM externo — mecanismo CANÔNICO.
 *
 * O CRM externo (pgxfvjmuubtbowutlide) NÃO tem `owner_id`: a coluna de dono de
 * `companies`/`contacts` é `user_id`, e `customers` tem `vendedor_id`. Além disso o
 * `user_id` do CRM é o id NUMÉRICO da tabela `users` do CRM — nunca o `auth.users.id`
 * do Supabase interno. Filtrar `companies.user_id = <auth id>` (ou `owner_id`, que
 * nem existe) devolve 0 linhas ou estoura 500 "column does not exist".
 *
 * O vínculo entre o usuário interno e o vendedor do CRM é fixo, 1:1, em
 * `public.crm_seller_identity_links` (decisão do dono em 2026-11-14: trocar o e-mail
 * de alguém não transfere carteira). O bootstrap por e-mail só acontece na primeira vez.
 *
 * Módulo puro (sem IO próprio) — recebe os clients prontos para poder ser testado.
 */
import type { SupabaseClient } from "npm:@supabase/supabase-js@2.49.4";

/** Roles com leitura ampla do CRM (tier >= 2 de _shared/authorize.ts, + manager/gerente). */
export const CRM_BROAD_READ_ROLES = ["dev", "admin", "supervisor", "manager", "gerente"] as const;

/** Uma role de leitura ampla basta; sem ela o chamador é "vendedor" (escopo restrito). */
export function resolveCrmRole(roles: readonly string[]): string {
  return CRM_BROAD_READ_ROLES.find((r) => roles.includes(r)) ?? "vendedor";
}

/** Tabelas com PII cuja leitura por vendedor é restrita ao próprio registro. */
export const CRM_PII_TABLES = new Set([
  "companies", "contacts", "contact_emails", "contact_phones", "customers",
]);

/** Coluna de dono REAL no CRM externo, por tabela. */
export const CRM_OWNER_COLUMN: Readonly<Record<string, string>> = {
  companies: "user_id",
  contacts: "user_id",
  customers: "vendedor_id",
};

export type ResolveSellerResult =
  | { ok: true; sellerId: number }
  | { ok: false; status: number; error: string };

/**
 * Resolve o vendedor do CRM para o usuário autenticado.
 * - vínculo em `crm_seller_identity_links` (canônico) → valida que o vendedor existe e está ativo;
 * - sem vínculo → bootstrap pelo e-mail e persiste o vínculo (`email_bootstrap`).
 * Qualquer falha devolve `ok: false` com o status apropriado — NUNCA um filtro com id errado.
 */
export async function resolveCrmSellerId(
  adminClient: SupabaseClient,
  getCrmClient: () => SupabaseClient,
  authUserId: string | null,
  userEmail?: string | null,
): Promise<ResolveSellerResult> {
  if (!authUserId) return { ok: false, status: 403, error: "Identidade canônica ausente" };
  // `users` abaixo é tabela do CRM externo; o catálogo do Gifts não a conhece.
  const crm = getCrmClient();

  const { data: link, error: linkError } = await adminClient
    .from("crm_seller_identity_links")
    .select("crm_seller_id")
    .eq("auth_user_id", authUserId)
    .maybeSingle();
  if (linkError) {
    return { ok: false, status: 500, error: "Falha ao consultar vínculo canônico do vendedor" };
  }

  if (link) {
    const sellerId = Number(link.crm_seller_id);
    if (!Number.isSafeInteger(sellerId) || sellerId <= 0) {
      return { ok: false, status: 409, error: "Vínculo canônico de vendedor inválido" };
    }
    const { data, error } = await crm
      .from("users")
      .select("id")
      .eq("id", sellerId)
      .eq("is_active", true)
      .eq("is_vendedor", true)
      .limit(1);
    if (error) return { ok: false, status: 500, error: "Falha ao validar vendedor vinculado no CRM" };
    if (!data || data.length !== 1) {
      return { ok: false, status: 403, error: "Vínculo de vendedor inativo ou inexistente no CRM" };
    }
    return { ok: true, sellerId };
  }

  if (!userEmail) {
    return { ok: false, status: 403, error: "Usuário sem e-mail para mapeamento no CRM" };
  }
  // Sem diferença de maiúscula no banco; a igualdade exata é conferida depois de normalizar.
  const normalizedEmail = userEmail.trim().toLowerCase();
  const { data: candidates, error } = await crm
    .from("users")
    .select("id,email")
    .ilike("email", normalizedEmail.replace(/[%_*\\]/g, (c) => `\\${c}`))
    .eq("is_active", true)
    .eq("is_vendedor", true)
    .limit(10);
  const data = candidates?.filter(
    (row: { email?: string }) => String(row.email).trim().toLowerCase() === normalizedEmail,
  );
  if (error) return { ok: false, status: 500, error: "Falha ao mapear vendedor no CRM" };
  if (!data || data.length === 0) return { ok: false, status: 403, error: "Vendedor não mapeado no CRM" };
  if (data.length > 1 || typeof data[0]?.id !== "number") {
    return { ok: false, status: 409, error: "Mapeamento de vendedor ambíguo no CRM" };
  }

  const sellerId = data[0].id;
  const { error: insertError } = await adminClient
    .from("crm_seller_identity_links")
    .insert({ auth_user_id: authUserId, crm_seller_id: sellerId, link_source: "email_bootstrap" });
  if (insertError) {
    if (insertError.code === "23505") {
      const { data: raced } = await adminClient
        .from("crm_seller_identity_links")
        .select("crm_seller_id")
        .eq("auth_user_id", authUserId)
        .maybeSingle();
      if (Number(raced?.crm_seller_id) === sellerId) return { ok: true, sellerId };
      return { ok: false, status: 409, error: "Vendedor do CRM já vinculado a outra identidade" };
    }
    return { ok: false, status: 500, error: "Falha ao persistir vínculo canônico do vendedor" };
  }
  return { ok: true, sellerId };
}