/**
 * DiscountApprovalsPage — tela do gestor para a fila de aprovação de descontos.
 * Rota: `/admin/aprovacoes-desconto`.
 *
 * Antes esta rota redirecionava para `/admin/usuarios?tab=discounts`; a fila
 * dedicada (`DiscountApprovalQueue`, com filtros estruturados, paginação cursorada
 * e trilha de auditoria inline) estava pronta no repositório e nunca era montada.
 */
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { PageSEO } from '@/components/seo/PageSEO';
import { useAuth } from '@/contexts/AuthContext';
import { DiscountApprovalQueue } from '@/components/admin/DiscountApprovalQueue';

export default function DiscountApprovalsPage() {
  const { isAdmin } = useAuth();
  return (
    <>
      <PageSEO title="Aprovações de desconto" description="Fila de solicitações de desconto." />
      <div className="mx-auto w-full max-w-5xl space-y-4 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-xl font-semibold">Aprovações de desconto</h1>
            <p className="text-sm text-muted-foreground">
              Solicitações que excedem o limite do vendedor aguardando decisão.
            </p>
          </div>
          {isAdmin && (
            <Link
              to="/admin/limites-desconto"
              className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
            >
              <ArrowLeft className="h-4 w-4" />
              Limites por vendedor
            </Link>
          )}
        </div>
        <DiscountApprovalQueue />
      </div>
    </>
  );
}
