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
  LinkIndisponivelPage,
  PublicCollectionPage,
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
    {/* Leitura pública da revista encerrada: o vendedor publica o PDF pela
        `MagazinePrintPage` e o cliente recebe o arquivo, não um endereço que
        entrega a revista inteira sem login. Os endereços antigos mostram o
        aviso, sem consultar token nem registrar abertura. */}
    <Route path="/revista-publica/:token" element={<LinkIndisponivelPage />} />
    <Route path="/r/:code" element={<LinkIndisponivelPage />} />
    {/* Aprovação de orçamento encerrada por decisão do dono (27/12/2026,
        commit ffcd05500c): material ao cliente sai pelo Promo Champions e pelo
        Zapp, não por link público. Os dois endereços antigos continuam
        existindo só para o cliente que ainda tem o link salvo ver o aviso em
        vez de cair em página não encontrada — e nada do orçamento é consultado. */}
    <Route path="/aprovar/:token" element={<LinkIndisponivelPage />} />
    <Route path="/aprovacao/:token" element={<LinkIndisponivelPage />} />
    {/* Kit compartilhado segue a mesma regra do orçamento (27/12/2026). */}
    <Route path="/kit/:token" element={<LinkIndisponivelPage />} />
    {/* Colecao compartilhada — o vendedor publica pelo botao "Compartilhar"
        em CollectionDetailHeader e o cliente abre sem login. A autorizacao e a
        RLS por share_token; ver usePublicCollection. */}
    <Route path="/colecao-publica/:token" element={<LinkIndisponivelPage />} />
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
