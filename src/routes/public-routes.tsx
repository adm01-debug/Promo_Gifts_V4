import { lazy } from 'react';
import { Route } from 'react-router-dom';
import {
  Auth,
  ResetPassword,
  ForgotPasswordConfirmation,
  SSOCallbackPage,
  Unauthorized,
  TermsPage,
  PrivacyPage,
  PublicMagazineView,
  RecipientMagazineView,
  MagazinePrintPage,
  QuoteApprovalPage,
  PublicQuoteApprovalPage,
<<<<<<< HEAD
  PublicKitPage,
=======
  PublicCollectionPage,
>>>>>>> 09abf71c4b (feat(colecoes): entrega o compartilhamento publico que estava pela metade)
} from './lazy-pages';
import { MagazineErrorBoundary } from '@/pages/magazine/components/MagazineErrorBoundary';

// Dev-only harnesses. The import itself is gated so production builds neither
// expose the public routes nor ship their implementation chunks.
const ColorSwatchesHarness = import.meta.env.DEV
  ? lazy(() => import('@/pages/dev/ColorSwatchesHarness'))
  : null;
const ConfirmDialogHarness = import.meta.env.DEV
  ? lazy(() => import('@/pages/dev/ConfirmDialogHarness'))
  : null;
const AlertDialogHarness = import.meta.env.DEV
  ? lazy(() => import('@/pages/dev/AlertDialogHarness'))
  : null;
const DialogHarness = import.meta.env.DEV ? lazy(() => import('@/pages/dev/DialogHarness')) : null;
const UndoToastHarness = import.meta.env.DEV
  ? lazy(() => import('@/pages/dev/UndoToastHarness'))
  : null;
const CnpjFormHarness = import.meta.env.DEV
  ? lazy(() => import('@/pages/dev/CnpjFormHarness'))
  : null;
const MagazineRingHarness = import.meta.env.DEV
  ? lazy(() => import('@/pages/dev/MagazineRingHarness'))
  : null;
const TabSkipHarness = import.meta.env.DEV
  ? lazy(() => import('@/pages/dev/TabSkipHarness'))
  : null;

/**
 * Public routes — accessible without authentication.
 *
 * Includes login, password reset, SSO callback handling, and the
 * unauthorized landing page.
 */
export const publicRoutes = (
  <>
    <Route path="/auth" element={<Auth />} />
    {/* Alias legado — mantém /login funcionando para bookmarks e links externos */}
    <Route path="/login" element={<Auth />} />
    <Route path="/reset-password" element={<ResetPassword />} />
    <Route path="/forgot-password-confirmation" element={<ForgotPasswordConfirmation />} />
    <Route path="/auth/callback" element={<SSOCallbackPage />} />
    <Route path="/unauthorized" element={<Unauthorized />} />
    <Route path="/termos" element={<TermsPage />} />
    <Route path="/privacidade" element={<PrivacyPage />} />
    <Route path="/revista-publica/:token" element={<PublicMagazineView />} />
    <Route path="/r/:code" element={<RecipientMagazineView />} />
    {/* Portal de aprovação de orçamento — cliente responde sem login, via token */}
    <Route path="/aprovar/:token" element={<QuoteApprovalPage />} />
    {/* Endereço usado nos links de aprovação montados pelo sistema
        (`QuoteApprovalLinkDialog`, e-mail `quote_approval_link` e WhatsApp):
        sem esta rota o cliente que recebe o link cai em página não encontrada. */}
    <Route path="/aprovacao/:token" element={<PublicQuoteApprovalPage />} />
<<<<<<< HEAD
    {/* Kit compartilhado pelo vendedor — `kit_share_tokens` tinha schema,
        policy e gatilhos em produção, mas nenhuma rota consumia o token:
        todo link gerado caía em página não encontrada. */}
    <Route path="/kit/:token" element={<PublicKitPage />} />
=======
    {/* Colecao compartilhada — o vendedor publica pelo botao "Compartilhar"
        em CollectionDetailHeader e o cliente abre sem login. A autorizacao e a
        RLS por share_token; ver usePublicCollection. */}
    <Route path="/colecao-publica/:token" element={<PublicCollectionPage />} />
>>>>>>> 09abf71c4b (feat(colecoes): entrega o compartilhamento publico que estava pela metade)
    <Route
      path="/magazine/print"
      element={
        <MagazineErrorBoundary>
          <MagazinePrintPage />
        </MagazineErrorBoundary>
      }
    />
    {ColorSwatchesHarness && (
      <Route path="/__test/color-swatches" element={<ColorSwatchesHarness />} />
    )}
    {ConfirmDialogHarness && (
      <Route path="/__test/confirm-dialog" element={<ConfirmDialogHarness />} />
    )}
    {AlertDialogHarness && <Route path="/__test/alert-dialog" element={<AlertDialogHarness />} />}
    {DialogHarness && <Route path="/__test/dialog" element={<DialogHarness />} />}
    {UndoToastHarness && <Route path="/__test/undo-toast" element={<UndoToastHarness />} />}
    {CnpjFormHarness && <Route path="/__test/cnpj-form" element={<CnpjFormHarness />} />}
    {MagazineRingHarness && (
      <Route path="/__test/magazine-ring" element={<MagazineRingHarness />} />
    )}
    {TabSkipHarness && <Route path="/__test/tab-skip" element={<TabSkipHarness />} />}
  </>
);
