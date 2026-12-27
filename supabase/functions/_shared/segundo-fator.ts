/**
 * Segundo fator de quem chamou, pela mesma regra do banco (`require_mfa_for_role`).
 *
 * Para função que grava com a chave do servidor: o banco não barra essa chave, então a conferência é aqui,
 * com o cliente da sessão de quem chamou. Sem resposta do banco, quem usa não deve seguir.
 */
interface ClienteDeQuemChamou {
  rpc: (fn: string) => PromiseLike<{ data: unknown; error: { message: string } | null }>;
}

export const SEGUNDO_FATOR_MENSAGEM = "Confirme o segundo fator para continuar.";

export async function segundoFatorEmDia(cliente: ClienteDeQuemChamou): Promise<"ok" | "falta" | "erro"> {
  const { data, error } = await cliente.rpc("require_mfa_for_role");
  if (error) return "erro";
  return data === true ? "ok" : "falta";
}
