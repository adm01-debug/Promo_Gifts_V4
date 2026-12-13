// supabase/functions/_shared/role-rank-parity.test.ts
// Prova que os dois helpers de autorizacao (_shared/authorize.ts e
// _shared/dispatcher-auth.ts) compartilham o MESMO mapa de rank de papel.
//
// ACH-022: os mapas divergiram uma vez — dispatcher-auth.ts nao tinha
// 'vendedor'/'admin', fazendo ROLE_RANK[role] retornar undefined e 403
// 'insufficient_role' para 4 contas admin em producao. Este teste trava a
// divergencia; se um mapa mudar sem o outro, a suite falha.

import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { ROLE_RANK as RANK_AUTHORIZE } from "./authorize.ts";
import { ROLE_RANK as RANK_DISPATCHER } from "./dispatcher-auth.ts";
import { APP_ROLES, ROLE_RANK as RANK_SSOT, roleRank } from "./roles.ts";

Deno.test("ROLE_RANK: authorize.ts e dispatcher-auth.ts sao iguais", () => {
  assertEquals(RANK_DISPATCHER, RANK_AUTHORIZE);
});

Deno.test("ROLE_RANK: cobre todos os papeis reais (vendedor, admin, dev)", () => {
  assertEquals(RANK_DISPATCHER["vendedor"], 1);
  assertEquals(RANK_DISPATCHER["agente"], 1);
  assertEquals(RANK_DISPATCHER["supervisor"], 2);
  assertEquals(RANK_DISPATCHER["admin"], 2);
  assertEquals(RANK_DISPATCHER["dev"], 3);
});

Deno.test("ROLE_RANK: os dois helpers re-exportam o SSOT _shared/roles.ts", () => {
  assertEquals(RANK_AUTHORIZE, RANK_SSOT);
  assertEquals(RANK_DISPATCHER, RANK_SSOT);
});

// ACH-022b: `manager` e `coordenador` existem no enum `app_role` (e em
// src/contexts/AuthContext.tsx) mas faltavam nas unions das edges. Em
// dispatcher-auth.ts o filtro `.filter((r) => r in ROLE_RANK)` descartava o
// papel em silencio -> usuario so com `manager` caia em highestRole=null e
// recebia 403 insufficient_role.
Deno.test("ROLE_RANK: cobre os 7 valores de app_role (inclui manager/coordenador)", () => {
  assertEquals(APP_ROLES.length, 7);
  assertEquals(RANK_SSOT["manager"], 2);
  assertEquals(RANK_SSOT["coordenador"], 1);
  assertEquals(roleRank("manager"), 2);
  assertEquals(roleRank("coordenador"), 1);
});

Deno.test("ROLE_RANK: ranks batem com as funcoes de RLS do banco", () => {
  // is_supervisor_or_above() = role IN ('dev','supervisor','admin','manager')
  for (const r of ["dev", "supervisor", "admin", "manager"] as const) {
    assertEquals(roleRank(r) >= RANK_SSOT["supervisor"], true, r);
  }
  // is_coord_or_above() delega para is_supervisor_or_above() -> coordenador NAO entra
  assertEquals(roleRank("coordenador") < RANK_SSOT["supervisor"], true);
  assertEquals(roleRank("vendedor") < RANK_SSOT["supervisor"], true);
  assertEquals(roleRank("agente") < RANK_SSOT["supervisor"], true);
});

Deno.test("roleRank: papel desconhecido ou nulo = 0 (sem acesso hierarquico)", () => {
  assertEquals(roleRank(null), 0);
  assertEquals(roleRank(undefined), 0);
  assertEquals(roleRank("superadmin"), 0);
  assertEquals(roleRank(""), 0);
});
