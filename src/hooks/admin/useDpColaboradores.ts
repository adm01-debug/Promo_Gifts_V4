/**
 * useDpColaboradores — colaboradores da Promo Brindes e seus cargos.
 *
 * A fonte é o banco do Departamento Pessoal, não este app. O acesso passa pela
 * edge function `dp-colaboradores-bridge`, que autentica a sessão aqui e chama
 * `promo_colaboradores_publicos()` lá (lista já sem CPF/salário/dados bancários).
 *
 * `useColaboradorLogado` resolve o cargo do usuário atual pelo e-mail, que é o
 * que dá sentido de negócio à lista: qualquer tela pode mostrar "você é X".
 */
import { useQuery } from '@tanstack/react-query';
import { invokeEdge } from '@/lib/edge/safeInvokeCall';
import { useAuth } from '@/contexts/AuthContext';

export interface DpColaborador {
  nome: string;
  email: string | null;
  cargo: string;
  departamento: string;
  status: string;
  data_admissao: string | null;
  gestor_nome?: string | null;
}

export const DP_COLABORADORES_QUERY_KEY = ['dp-colaboradores'] as const;

async function fetchColaboradores(): Promise<DpColaborador[]> {
  const { data, error } = await invokeEdge<{ colaboradores?: DpColaborador[] }>(
    'dp-colaboradores-bridge',
    { body: { action: 'list' } },
  );
  if (error) throw new Error(error.message);
  return data?.colaboradores ?? [];
}

/** Catálogo completo de colaboradores ativos. */
export function useDpColaboradores() {
  const { user } = useAuth();
  return useQuery({
    queryKey: DP_COLABORADORES_QUERY_KEY,
    queryFn: fetchColaboradores,
    // RH muda cadastro de pessoa, não de minuto. 10 min evita rajada de
    // chamadas sem deixar a tela obsoleta no dia de trabalho.
    staleTime: 10 * 60_000,
    enabled: Boolean(user),
    retry: false,
  });
}

export interface ColaboradorLogado {
  colaborador: DpColaborador | null;
  cargo: string | null;
  departamento: string | null;
}

/**
 * Colaborador correspondente ao usuário logado (casamento por e-mail).
 * Ausência de match é estado válido — admin de sistema pode não ser pessoa do
 * RH — e por isso não vira erro nem toast.
 */
export function useColaboradorLogado(): ColaboradorLogado {
  const { user } = useAuth();
  const email = (user?.email ?? '').toLowerCase();
  const { data = [] } = useDpColaboradores();

  const colaborador = email
    ? (data.find((c) => (c.email ?? '').toLowerCase() === email) ?? null)
    : null;

  return {
    colaborador,
    cargo: colaborador?.cargo ?? null,
    departamento: colaborador?.departamento ?? null,
  };
}
