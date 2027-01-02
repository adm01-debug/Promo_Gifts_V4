/**
 * Regras do orçamento para o Coordenador Comercial, que altera as regras mas não entra na
 * área administrativa. Gestores seguem pela tela deles, com o segundo fator de lá.
 * O banco é quem decide quem grava (política `quote_commercial_rules_update`).
 */
import { Navigate } from 'react-router-dom';
import { CommercialRulesCard } from '@/components/admin/CommercialRulesCard';
import { PageSEO } from '@/components/seo/PageSEO';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/contexts/AuthContext';

export default function CommercialRulesPage() {
  const { roles, rolesLoaded, canManage } = useAuth();

  if (!rolesLoaded) return <Skeleton className="m-6 h-24" />;
  if (canManage) return <Navigate to="/admin/limites-desconto" replace />;
  if (!roles.includes('coordenador')) return <Navigate to="/" replace />;

  return (
    <div className="mx-auto w-full max-w-5xl space-y-4 px-3 py-4 sm:px-6">
      <PageSEO
        title="Regras do orçamento"
        description="Validade da proposta, pedido mínimo e desconto padrão."
        path="/regras-orcamento"
        noIndex
      />
      <h1 className="font-display text-2xl font-bold tracking-tight">Regras do orçamento</h1>
      <CommercialRulesCard />
    </div>
  );
}
