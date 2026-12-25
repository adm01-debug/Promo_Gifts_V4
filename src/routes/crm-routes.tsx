import { Route } from 'react-router-dom';
import { CrmDealDetailPage, CrmDealsPage } from './lazy-pages';

/**
 * CRM interno (negócios) — substituto do Bitrix24.
 *
 * `/crm/negocios` lista os negócios criados pelo envio de orçamentos ao CRM
 * (`fn_sync_quote_to_crm`); `/crm/negocios/:dealId` abre o negócio com itens
 * e link para o orçamento de origem. Montado sob ProtectedRoute; a RLS de
 * `crm_deals`/`crm_deal_items` restringe a leitura por vendedor.
 */
export const crmRoutes = (
  <>
    <Route path="/crm/negocios" element={<CrmDealsPage />} />
    <Route path="/crm/negocios/:dealId" element={<CrmDealDetailPage />} />
  </>
);