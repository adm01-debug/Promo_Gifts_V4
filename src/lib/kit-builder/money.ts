/**
 * Kit Builder - Dinheiro em centavos
 *
 * O cálculo vive em `@/lib/money` (utilitário único, P0 #50). Este módulo é
 * mantido como fachada para não quebrar os imports existentes do Kit Builder.
 */
export { fromCents, roundMoney, toCents } from "@/lib/money";
