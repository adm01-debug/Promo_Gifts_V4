/**
 * Guarda dos pontos de montagem de componentes que já existiam prontos na main
 * e que nenhuma tela renderizava.
 *
 * Varredura dos exports de `src/`: 808 sem nenhuma menção fora do próprio
 * arquivo. Filtrando barris e tipos, sobram dezenas de componentes completos —
 * com hook, com RPC em produção e, em vários casos, com flag de feature
 * dizendo `enabled: true` — que nunca foram montados.
 *
 * O teste é de contrato textual, e não de render, de propósito: renderizar
 * `/estoque` ou `/bi` inteiras exigiria dezenas de mocks e quebraria por
 * motivos que nada têm a ver com o ponto de montagem, que é o que se quer
 * guardar. Um `<Componente` some de um arquivo numa refatoração sem nenhum
 * teste acusar — foi exatamente assim que estes dois se perderam.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const ler = (p: string) => readFileSync(p, 'utf8');

describe('componentes prontos continuam montados', () => {
  it('a página de BI monta o botão de dossiê em PDF ao lado do resumo executivo', () => {
    const pagina = ler('src/pages/bi/BusinessIntelligencePage.tsx');
    expect(pagina).toContain("from '@/components/bi/ExportDossierButton'");
    expect(pagina).toContain('<ExportDossierButton clientId={clientId} />');
    // Os dois convivem: o resumo é 1 página, o dossiê é o relatório completo.
    expect(pagina).toContain('<ExecutiveSummaryButton');
  });

  it('o simulador de preco monta as sugestoes de upsell apos o resultado', () => {
    const host = ler('src/components/pricing/ProductPriceSimulator.tsx');
    expect(host).toContain("from './simulator/upsell/UpsellSection'");
    expect(host).toContain('<UpsellSection');
    // O host passa o handler de nova gravacao: sem ele o cartao viraria botao morto.
    expect(host).toContain('onAddEngraving={handleStartAddEngraving}');
    expect(host).toContain('onQuantityChange={setQuantity}');
  });

  it('a secao de upsell liga cartao, tecnicas e acao de cada sugestao', () => {
    const secao = ler('src/components/pricing/simulator/upsell/UpsellSection.tsx');
    expect(secao).toContain('<UpsellPlusPlus');
    // As tecnicas vem achatadas das print areas do produto selecionado.
    expect(secao).toContain('flattenProductTechniques(printAreas)');
    expect(secao).toContain('onSuggestionClick={handleSuggestionClick}');
    // Cada tipo de sugestao precisa de acao real.
    expect(secao).toContain("suggestion.type === 'quantity_tier'");
    expect(secao).toContain('onAddEngraving()');
  });

  it('a preferencia que promete as sugestoes de upsell continua ligada', () => {
    // showUpsellSuggestions nasceu com default true e ficou 9 dias sem nenhum
    // consumidor. Se alguem trocar o default, o cartao some da tela sem aviso.
    const prefs = ler('src/hooks/simulation/useSimulatorPreferences.ts');
    expect(prefs).toContain('showUpsellSuggestions: true');
    const secao = ler('src/components/pricing/simulator/upsell/UpsellSection.tsx');
    expect(secao).toContain('preferences.showUpsellSuggestions');
  });

  it('/estoque monta o painel preditivo de ruptura', () => {
    const pagina = ler('src/pages/admin/StockDashboardPage.tsx');
    expect(pagina).toContain("import('@/components/inventory/risk/RupturePanelEma')");
    expect(pagina).toContain('<RupturePanelEma focusedLevel={emaActiveLevel} />');
  });

  it('a flag que promete o painel de ruptura continua ligada', () => {
    // Se alguém desligar a flag, o painel vira <OptInEmpty /> e a montagem
    // acima passa a não mostrar nada. O teste acusa a divergência entre o que
    // a flag promete e o que a tela entrega.
    const flags = ler('src/lib/feature-flags.ts');
    const trecho = flags.slice(flags.indexOf('useEmaRupture:'));
    expect(trecho.slice(0, 200)).toContain('enabled: true');
  });

  it('o invalidateQueries de ruptura e o painel moram na mesma página', () => {
    // O invalidate já existia antes da montagem: era a prova de que o painel
    // deveria estar aqui. Se um sair sem o outro, o cache fica órfão de novo.
    const pagina = ler('src/pages/admin/StockDashboardPage.tsx');
    expect(pagina).toContain("queryKey: ['rupture-alerts']");
    expect(pagina).toContain('<RupturePanelEma focusedLevel={emaActiveLevel} />');
  });

  it('a visualização do orçamento avisa a validade da proposta (RN-05)', () => {
    // O banner existia e só a lista mostrava expiração; quem abre o orçamento
    // fechava sem saber que ele vence em N dias.
    const pagina = ler('src/pages/quotes/QuoteViewPage.tsx');
    expect(pagina).toContain("from '@/components/quotes/QuoteValidityBanner'");
    expect(pagina).toContain('<QuoteValidityBanner');

    // O fallback do rótulo não pode voltar a um número solto: a validade
    // padrão é fonte única em `src/lib/quotes/validity.ts`.
    const hook = ler('src/pages/quotes/quote-view/useQuoteViewData.ts');
    expect(hook).toContain('quoteValidityDays()');
    expect(hook).not.toContain("'30 dias'");
  });
});

describe('portal público de aprovação de orçamento continua ligado', () => {
  it('a rota /aprovar/:token existe e é preguiçosa', () => {
    const rotas = ler('src/routes/public-routes.tsx');
    expect(rotas).toContain('path="/aprovar/:token"');
    expect(rotas).toContain('<QuoteApprovalPage />');
    // O portal só existe se o link público for emitido do orçamento.
    expect(ler('src/routes/lazy-pages.ts')).toContain("import('@/pages/public/QuoteApprovalPage')");
  });

  it('a página usa o card de aprovação e o pad de assinatura', () => {
    const pagina = ler('src/pages/public/QuoteApprovalPage.tsx');
    expect(pagina).toContain("from '@/components/quotes/QuoteApprovalCard'");
    expect(pagina).toContain('<QuoteApprovalCard');
    expect(pagina).toContain("from '@/components/quotes/QuoteSignaturePad'");
    expect(pagina).toContain('<QuoteSignaturePad');
  });

  it('o orçamento emite o link de aprovação ao lado dos dados do cliente', () => {
    const cliente = ler('src/components/quotes/QuoteClientInfo.tsx');
    expect(cliente).toContain("from './QuoteApprovalLinkButton'");
    expect(cliente).toContain('<QuoteApprovalLinkButton');
    // Sem as props o botão não renderiza (guard interno `quoteId &&`).
    expect(ler('src/pages/quotes/QuoteViewPage.tsx')).toContain('quoteId={quote.id}');
  });

  it('a visualização do orçamento avisa a validade da proposta (RN-05)', () => {
    // O banner existia e só a lista mostrava expiração; quem abre o orçamento
    // fechava sem saber que ele vence em N dias.
    const pagina = ler('src/pages/quotes/QuoteViewPage.tsx');
    expect(pagina).toContain("from '@/components/quotes/QuoteValidityBanner'");
    expect(pagina).toContain('<QuoteValidityBanner');

    // O fallback do rótulo não pode voltar a um número solto: a validade
    // padrão é fonte única em `src/lib/quotes/validity.ts`.
    const hook = ler('src/pages/quotes/quote-view/useQuoteViewData.ts');
    expect(hook).toContain('quoteValidityDays()');
    expect(hook).not.toContain("'30 dias'");
  });

  it('a visualização do orçamento avisa a validade da proposta (RN-05)', () => {
    // O banner existia e só a lista mostrava expiração; quem abre o orçamento
    // fechava sem saber que ele vence em N dias.
    const pagina = ler('src/pages/quotes/QuoteViewPage.tsx');
    expect(pagina).toContain("from '@/components/quotes/QuoteValidityBanner'");
    expect(pagina).toContain('<QuoteValidityBanner');

    // O fallback do rótulo não pode voltar a um número solto: a validade
    // padrão é fonte única em `src/lib/quotes/validity.ts`.
    const hook = ler('src/pages/quotes/quote-view/useQuoteViewData.ts');
    expect(hook).toContain('quoteValidityDays()');
    expect(hook).not.toContain("'30 dias'");
  });

  it('a visualização do orçamento avisa a validade da proposta (RN-05)', () => {
    // O banner existia e só a lista mostrava expiração; quem abre o orçamento
    // fechava sem saber que ele vence em N dias.
    const pagina = ler('src/pages/quotes/QuoteViewPage.tsx');
    expect(pagina).toContain("from '@/components/quotes/QuoteValidityBanner'");
    expect(pagina).toContain('<QuoteValidityBanner');

    // O fallback do rótulo não pode voltar a um número solto: a validade
    // padrão é fonte única em `src/lib/quotes/validity.ts`.
    const hook = ler('src/pages/quotes/quote-view/useQuoteViewData.ts');
    expect(hook).toContain('quoteValidityDays()');
    expect(hook).not.toContain("'30 dias'");
  });
});

describe('prazo de produção do orçamento continua ligado', () => {
  it('a seção "Entrega" do construtor monta o card de prazo de produção', () => {
    const pagina = ler('src/pages/quotes/QuoteBuilderPage.tsx');
    expect(pagina).toContain("from '@/pages/quotes/components/QuoteProductionLeadTimeSection'");
    expect(pagina).toContain('<QuoteProductionLeadTimeSection\n');
    expect(pagina).toContain('s={s}');
  });

  it('o card recebe e devolve o prazo que o orçamento persiste', () => {
    const secao = ler('src/pages/quotes/components/QuoteProductionLeadTimeSection.tsx');
    expect(secao).toContain('estimatedDeliveryDays={s.estimatedDeliveryDays}');
    expect(secao).toContain('onEstimatedDeliveryDaysChange={s.setEstimatedDeliveryDays}');
    // As personalizações reais alimentam o cálculo; sem elas o card diria "sem dados".
    expect(secao).toContain('techniqueId: pz.technique_id');
    expect(secao).toContain('locationCode: pz.location_code');
  });

  it('o prazo sobrevive ao salvar e ao reabrir o orçamento', () => {
    const estado = ler('src/hooks/quotes/useQuoteBuilderState.ts');
    expect(estado).toContain('estimated_delivery_days: estimatedDeliveryDays ?? null');
    const helpers = ler('src/hooks/quotes/useQuoteBuilderState.helpers.ts');
    expect(helpers).toContain('s.setEstimatedDeliveryDays(prazo)');
    const tipos = ler('src/hooks/quotes/quoteTypes.ts');
    expect(tipos).toContain('estimated_delivery_days?: number | null;');
  });
});

describe('ações da linha de estoque continuam ligadas', () => {
  it('a tabela de estoque monta a barra completa de ações da variação', () => {
    const tabela = ler('src/components/inventory/VariantStockTable.tsx');
    expect(tabela).toContain("from './VariantStockRowActions'");
    expect(tabela).toContain('<VariantStockRowActions product={product} variant={variant} />');
  });

  it('a barra cobre as ações que o catálogo tem, incluindo as notas da variação', () => {
    const barra = ler('src/components/inventory/VariantStockRowActions.tsx');
    for (const acao of [
      'stock-row-copy-sku',
      'stock-row-cart',
      'stock-row-quote',
      'stock-row-collection',
      'stock-row-favorite',
      'stock-row-compare',
      'stock-row-view',
      'stock-row-notes',
      'stock-row-share',
    ]) {
      expect(barra).toContain(acao);
    }
  });
});

describe('os cartões de saúde por fornecedor continuam montados em /admin/status', () => {
  it('a seção de observabilidade monta PipelineHealthCards', () => {
    const secao = ler('src/components/system/PipelineObservabilitySection.tsx');
    expect(secao).toContain(
      "import { PipelineHealthCards } from '@/components/system/PipelineHealthCards'",
    );
    expect(secao).toContain('<PipelineHealthCards />');

    const pagina = ler('src/pages/system/SystemStatusPage.tsx');
    expect(pagina).toContain('<PipelineObservabilitySection />');
  });

  it('o barril de cartões cobre Medallion, raspagem por fornecedor e automação', () => {
    const barril = ler('src/components/system/PipelineHealthCards.tsx');
    for (const cartao of ['MedallionPipelineCard', 'SupplierPipelineCard', 'AutomationStatsCard']) {
      expect(barril).toContain(`<${cartao} />`);
    }

    expect(ler('src/components/system/SupplierPipelineCard.tsx')).toContain(
      'useSupplierPipelineHealth()',
    );
    expect(ler('src/components/system/AutomationStatsCard.tsx')).toContain(
      'useAutomationStats(supplierId)',
    );
  });
});

describe('a revista pública usa o estado de leitor que sincroniza entre aparelhos', () => {
  it('PublicMagazineView consome useMagazineReaderState, não o hook só-local', () => {
    const tela = ler('src/pages/magazine/PublicMagazineView.tsx');
    expect(tela).toContain(
      "import { useMagazineReaderState } from './hooks/useMagazineReaderState'",
    );
    expect(tela).toContain('useMagazineReaderState(token)');
    expect(tela).not.toContain('useMagazineBookmarks');
    // a última página passa pelo hook (que grava local e sincroniza), não por localStorage.setItem
    expect(tela).toContain('setLastPage(safeIdx)');
    expect(tela).toContain('setPageIdx(Math.min(lastPageIndex, total - 1))');
  });

  it('o hook fala com as edges e não com a tabela magazine_reader_state', () => {
    const hook = ler('src/pages/magazine/hooks/useMagazineReaderState.ts');
    expect(hook).toContain('magazine-reader-state-read');
    expect(hook).toContain('magazine-reader-state-write');
    // sem import do client: a tabela magazine_reader_state só é tocada pelas edges
    expect(hook).not.toContain('@/integrations/supabase/client');
  });
});

describe('o diálogo de categoria mostra cores e atributos vinculados', () => {
  it('CategoriesManager monta CategoryCatalogDetails com id e slug da categoria', () => {
    const tela = ler('src/components/admin/categories-manager/CategoriesManager.tsx');
    expect(tela).toContain("import { CategoryCatalogDetails } from './CategoryCatalogDetails'");
    expect(tela).toContain(
      '<CategoryCatalogDetails categoryId={editing.id} categorySlug={editing.slug} />',
    );
  });

  it('o painel lê a paleta e os atributos pelos hooks de catálogo', () => {
    const painel = ler('src/components/admin/categories-manager/CategoryCatalogDetails.tsx');
    expect(painel).toContain('useCategoryColors(categorySlug)');
    expect(painel).toContain('useCategoryAttributes(categoryId)');
    expect(ler('src/hooks/products/useCategoryColors.ts')).toContain("rpc('get_category_colors'");
    expect(ler('src/hooks/products/useCategoryAttributes.ts')).toContain(
      "from('category_attributes')",
    );
  });
});

describe('o boot da aplicação mostra a tela de carregamento', () => {
  it('o Suspense raiz do App usa LoadingScreen, não um retângulo vazio', () => {
    const app = ler('src/App.tsx');
    expect(app).toContain("import LoadingScreen from '@/components/LoadingScreen'");
    expect(app).toContain('<Suspense fallback={<LoadingScreen />}>');
    expect(app).not.toContain(
      '<Suspense fallback={<div className="min-h-screen bg-[#030508]" />}>',
    );
  });
});

describe('as visões Kanban e Dashboard de orçamentos continuam alcançáveis', () => {
  it('a lista de orçamentos leva ao Kanban', () => {
    // A rota `/orcamentos/kanban` existia (quote-routes.tsx:27), a página tinha
    // o seletor de volta para Lista e Dashboard e `routePrefetch.ts` já a
    // pré-carregava — mas nenhum botão, link ou item de menu chegava até ela.
    // Com isso `/orcamentos/dashboard`, que só é alcançado pelo Kanban, também
    // ficava inacessível. Se o botão sair, as duas telas se perdem de novo.
    const lista = ler('src/pages/quotes/QuotesListPage.tsx');
    expect(lista).toContain("navigate('/orcamentos/kanban')");
    expect(lista).toContain('data-testid="quotes-kanban-button"');

    const rotas = ler('src/routes/quote-routes.tsx');
    expect(rotas).toContain('path="/orcamentos/kanban"');
    expect(rotas).toContain('<QuotesKanbanPage />');
  });

  it('o Kanban continua oferecendo a volta para Lista e Dashboard', () => {
    const kanban = ler('src/pages/quotes/QuotesKanbanPage.tsx');
    expect(kanban).toContain("navigate('/orcamentos')");
    expect(kanban).toContain("navigate('/orcamentos/dashboard')");
    expect(kanban).toContain('<QuoteKanbanBoard');
  });
});

describe('duplicar kit continua passando pela validação do servidor', () => {
  it('a biblioteca de kits duplica pela RPC canônica, não por insert direto', () => {
    // O botão "Duplicar" gravava total_price/items_price/box_price na tabela
    // por insert direto, sem nenhuma conferência de preço ou composição. O
    // helper que usa `save_custom_kit_atomic` já existia pronto, com testes, e
    // nunca havia sido ligado. Se o insert direto voltar, o preço de um kit
    // duplicado volta a entrar no banco sem validação.
    const pagina = ler('src/pages/kit-builder/KitLibraryPage.tsx');
    expect(pagina).toContain("from '@/lib/kit-library/duplicateCustomKit'");
    expect(pagina).toContain('duplicateCustomKit(kit, newRequestId())');
    expect(pagina).not.toContain('buildCustomKitInsert');

    const helper = ler('src/lib/kit-library/duplicateCustomKit.ts');
    expect(helper).toContain("supabase.rpc('save_custom_kit_atomic'");
  });
});

describe('as miniaturas de arte salva do kit continuam com URL assinada', () => {
  it('o carrossel de artes usa o thumbnail que assina a URL, não <img src> cru', () => {
    // `personalization-images` é bucket privado (public=false no banco) e o
    // endpoint /object/public/ devolve 404 incondicional
    // (useSignedPersonalizationImageUrl.ts:9-17). O <img src={url}> cru que
    // estava aqui nunca mostrava a miniatura; o componente que assina já
    // existia pronto e não era usado por ninguém.
    const config = ler('src/components/kit-builder/PersonalizationConfig.tsx');
    expect(config).toContain("from '@/components/kit-builder/SavedArtworkThumbnail'");
    expect(config).toContain('<SavedArtworkThumbnail');

    const thumb = ler('src/components/kit-builder/SavedArtworkThumbnail.tsx');
    expect(thumb).toContain('useSignedPersonalizationImageUrl(url)');
  });
});

describe('os diálogos de MFA passam pelo wrapper resiliente', () => {
  it('MfaChallengeDialog usa safeMfaCall em listFactors, challenge e verify', () => {
    const tela = ler('src/components/security/MfaChallengeDialog.tsx');
    expect(tela).toContain("import { mfaErrorTitle, safeMfaCall } from '@/lib/auth/safeMfaCall'");
    expect(tela).toContain("op: 'mfaListFactors'");
    expect(tela).toContain("op: 'mfaChallenge'");
    expect(tela).toContain("{ op: 'mfaVerify', maxRetries: 1 }");
    // nenhum toast afirma "Código inválido" sem o wrapper ter classificado o erro
    expect(tela).not.toContain("toast.error('Código inválido'");
  });

  it('MfaEnrollmentDialog usa safeMfaCall em enroll, challenge e verify', () => {
    const tela = ler('src/components/security/MfaEnrollmentDialog.tsx');
    expect(tela).toContain("import { mfaErrorTitle, safeMfaCall } from '@/lib/auth/safeMfaCall'");
    expect(tela).toContain("op: 'mfaEnroll'");
    expect(tela).toContain("op: 'mfaChallenge'");
    expect(tela).toContain("{ op: 'mfaVerify', maxRetries: 1 }");
  });

  it('verify nunca retenta: maxRetries 1 nos dois diálogos', () => {
    for (const f of [
      'src/components/security/MfaChallengeDialog.tsx',
      'src/components/security/MfaEnrollmentDialog.tsx',
    ]) {
      const tela = ler(f);
      const verifyOps = tela.match(/op: 'mfaVerify'[^}]*/g) ?? [];
      expect(verifyOps.length).toBeGreaterThan(0);
      for (const op of verifyOps) expect(op).toContain('maxRetries: 1');
    }
  });
});

describe('a guarda de RLS roda no boot', () => {
  it('AppBootstrap chama validateRLSPolicies depois de confirmar a sessão', () => {
    const boot = ler('src/components/providers/AppBootstrap.tsx');
    expect(boot).toContain("import { validateRLSPolicies } from '@/lib/supabase/rls-validator'");
    expect(boot).toContain('void validateRLSPolicies();');
    // só com sessão: sem ela o validador devolve "deferred" e o boot segue
    const posSessao = boot.indexOf('void validateRLSPolicies();');
    const guarda = boot.indexOf('if (!sessionData?.session) return;');
    expect(guarda).toBeGreaterThan(-1);
    expect(posSessao).toBeGreaterThan(guarda);
  });

  it('o validador não derruba o boot e loga o resultado', () => {
    const val = ler('src/lib/supabase/rls-validator.ts');
    expect(val).toContain("log.info('rls_validation_ok'");
    expect(val).toContain("log.error('rls_validation_failed'");
    expect(val).toContain("log.error('rls_validator_exception'");
  });
});

describe('a hidratação de auth é medida', () => {
  it('useProfileRoles registra cada busca no useAuthHydrationMetrics', () => {
    const hook = ler('src/hooks/auth/useProfileRoles.ts');
    expect(hook).toContain(
      "import { useAuthHydrationMetrics } from '@/hooks/auth/useAuthHydrationMetrics'",
    );
    expect(hook).toContain('const hydrationMetrics = useAuthHydrationMetrics();');
    expect(hook).toContain('metrics.recordHydration(');
    // o ciclo fecha: p95 lento sai na telemetria e o signOut zera as amostras
    expect(hook).toContain("log.warn('hydration_slow'");
    expect(hook).toContain('hydrationMetricsRef.current.resetMetrics();');
    expect(hook).toContain('getHydrationMetrics: hydrationMetrics.getMetrics,');
  });
});

describe('a ficha de produto tem navegação por seções', () => {
  it('ProductDetail monta ProductSectionNav com as abas das seções que existem', () => {
    const pdp = ler('src/pages/products/ProductDetail.tsx');
    expect(pdp).toContain("from '@/components/products/ProductSectionNav'");
    expect(pdp).toContain('<ProductSectionNav');
    expect(pdp).toContain("id: 'sec-descricao'");
    expect(pdp).toContain("id: 'sec-semelhantes'");
    expect(pdp).toContain("id: 'sec-historico'");
    expect(pdp).toContain("id: 'sec-inteligencia'");
  });

  it('cada aba tem uma âncora correspondente renderizada', () => {
    const pdp = ler('src/pages/products/ProductDetail.tsx');
    const hero = ler('src/pages/products/product-detail/ProductDetailHero.tsx');
    expect(hero).toContain('id="sec-descricao"');
    for (const id of ['sec-semelhantes', 'sec-historico', 'sec-inteligencia']) {
      expect(pdp).toContain(`id="${id}"`);
    }
  });

  it('a barra de seções não fica sob o cabeçalho fixo do produto', () => {
    const pdp = ler('src/pages/products/ProductDetail.tsx');
    expect(pdp).toContain('md:top-[max(var(--header-h,56px),3.5rem)]');
    const sticky = ler('src/components/products/ProductStickyHeader.tsx');
    expect(sticky).toContain('h-14');
  });
});

describe('a prévia em hover do produto está montada', () => {
  it('a linha da tabela envolve o nome com ProductHoverPreview', () => {
    const row = ler('src/components/products/table-view/ProductTableRow.tsx');
    expect(row).toContain("from '@/components/products/ProductHoverPreview'");
    expect(row).toContain('<ProductHoverPreview product={product}');
    const abre = row.indexOf('<ProductHoverPreview');
    expect(row.indexOf('{displayName}')).toBeGreaterThan(abre);
  });

  it('o card de produto continua sem a prévia: lá o hover já abre as ações', () => {
    const card = ler('src/components/products/ProductCard.tsx');
    expect(card).not.toContain('ProductHoverPreview');
    expect(card).toContain('actionsOpen');
  });
});

describe('as colunas da comparação podem ser reordenadas', () => {
  it('ComparePage monta SortableColumnWrapper ligado à store', () => {
    const page = ler('src/pages/products/ComparePage.tsx');
    expect(page).toContain("from '@/components/compare/SortableColumnWrapper'");
    expect(page).toContain('<SortableColumnWrapper');
    expect(page).toContain('onReorder={reorderCompare}');
    expect(page).toContain('ids={compareKeys}');
  });

  it('a store tem a ação de reordenar e persiste a ordem', () => {
    const store = ler('src/stores/useComparisonStore.ts');
    expect(store).toContain('reorderCompare:');
    expect(store).toContain('export function compareItemKey');
  });
});

describe('as telas de admin de permissão e propriedade continuam no menu', () => {
  it('Acessos Negados e Auditoria de Propriedade têm entrada no grupo Admin', () => {
    // Ambas as telas existem sob <AdminRoute /> (admin-routes.tsx:98-99) e não
    // estão em DEV_ONLY_ROUTE_PREFIXES, mas nenhum menu, breadcrumb ou link
    // levava a elas: só eram alcançáveis digitando a URL. Se a entrada sair, o
    // gestor perde de novo a visão de quem tentou abrir dado sem permissão e a
    // conferência de dono de orçamento/cliente.
    const grupo = ler('src/components/layout/sidebar/adminGroup.ts');
    expect(grupo).toContain("href: '/admin/rls-denials'");
    expect(grupo).toContain("href: '/admin/auditoria-propriedade'");

    const rotas = ler('src/routes/admin-routes.tsx');
    expect(rotas).toContain('path="/admin/rls-denials"');
    expect(rotas).toContain('path="/admin/auditoria-propriedade"');

    // Nenhuma das duas é dev-only: se entrarem na lista, o sidebar volta a
    // esconder o link do admin.
    const restritas = ler('src/lib/navigation/restricted-routes.ts');
    expect(restritas).not.toContain("'/admin/rls-denials'");
    expect(restritas).not.toContain("'/admin/auditoria-propriedade'");
  });
});

describe('o splash de carregamento continua cobrindo o boot', () => {
  it('main.tsx carrega App sob demanda com LoadingScreen no fallback', () => {
    // O <Suspense fallback={<LoadingScreen />}> de App.tsx:90 nunca dispara:
    // todo boundary sob ele é coberto por um interno (App.tsx:58,67,76 com
    // fallback={null} e AppRoutes.tsx:88 com os esqueletos por rota). Provado em
    // navegador real: atrasando o chunk da rota, o app-shell ou os CloudStatus*,
    // o splash não aparecia em nenhum dos três casos. Com App sob demanda, o
    // splash cobre o download do próprio chunk do App — o trecho que ficava em
    // tela preta no primeiro acesso. Se o import voltar a ser estático, nada
    // suspende aqui e a tela preta volta.
    const main = ler('src/main.tsx');
    expect(main).toContain("lazy(() => import('./App.tsx'))");
    expect(main).toContain("import LoadingScreen from '@/components/LoadingScreen'");
    expect(main).toContain('<Suspense fallback={<LoadingScreen />}>');
    expect(main).not.toContain("import App from './App.tsx'");
  });
});

describe('a barra de vistos recentemente deixa de ser orfa', () => {
  it('a pagina de produto monta RecentlyViewedBar', () => {
    // Barra (149 linhas) e sync com o servidor existiam desde antes do popover,
    // mas so RecentViewedPopover era montado (CatalogHeader, FiltersPage). Quem
    // abria um produto nao tinha atalho para voltar ao que acabou de ver, e o
    // unico consumidor do store na pagina era o proprio alimentador.
    const pagina = ler('src/pages/products/ProductDetail.tsx');
    expect(pagina).toContain("from '@/components/products/RecentlyViewedBar'");
    expect(pagina).toContain('<RecentlyViewedBar');
    // O alimentador continua sendo a propria pagina de produto.
    expect(pagina).toContain('addToRecentlyViewed(product.id)');
  });
});

describe('o pre-carregamento da sidebar aponta para a tela certa', () => {
  it('/admin/conexoes pre-carrega AdminConexoesPage, nao a tela de status', () => {
    // routePrefetch.ts mapeava '/admin/conexoes' para AdminConexoesStatusPage:
    // passar o mouse no item "Conexoes" da sidebar aquecia o chunk da tela de
    // status e a tela de Conexoes seguia carregando fria. As duas rotas existem
    // (admin-routes.tsx:193-194) e cada uma tem o proprio chunk.
    const mapa = ler('src/lib/routePrefetch.ts');
    expect(mapa).toContain("'/admin/conexoes': () => import('@/pages/admin/AdminConexoesPage')");
    expect(mapa).toContain(
      "'/admin/conexoes/status': () => import('@/pages/admin/AdminConexoesStatusPage')",
    );
  });
});

describe('o pre-carregamento da sidebar aponta para a tela certa', () => {
  it('/admin/conexoes pre-carrega AdminConexoesPage, nao a tela de status', () => {
    // routePrefetch.ts mapeava '/admin/conexoes' para AdminConexoesStatusPage:
    // passar o mouse no item "Conexoes" da sidebar aquecia o chunk da tela de
    // status e a tela de Conexoes seguia carregando fria. As duas rotas existem
    // (admin-routes.tsx:193-194) e cada uma tem o proprio chunk.
    const mapa = ler('src/lib/routePrefetch.ts');
    expect(mapa).toContain("'/admin/conexoes': () => import('@/pages/admin/AdminConexoesPage')");
    expect(mapa).toContain(
      "'/admin/conexoes/status': () => import('@/pages/admin/AdminConexoesStatusPage')",
    );
  });

  it('/carrinhos pré-carrega CartsListPage, não a tela de um carrinho', () => {
    // Mesmo defeito na rota de carrinhos: '/carrinhos' renderiza CartsListPage
    // (product-routes.tsx:41) e SellerCartsPage é de '/carrinhos/:cartId' (:42).
    const mapa = ler('src/lib/routePrefetch.ts');
    expect(mapa).toContain("'/carrinhos': () => import('@/pages/products/CartsListPage')");
  });
});

describe('o pré-carregamento de rota aquece o chunk da tela certa', () => {
  it('/admin/conexoes pré-carrega AdminConexoesPage, não a tela de status', () => {
    // routePrefetch.ts mapeava '/admin/conexoes' para AdminConexoesStatusPage:
    // passar o mouse no item "Conexões" da sidebar aquecia o chunk da tela de
    // status e a tela de Conexões seguia carregando fria. As duas rotas existem
    // (admin-routes.tsx:193-194) e cada uma tem o próprio chunk.
    const mapa = ler('src/lib/routePrefetch.ts');
    expect(mapa).toContain("'/admin/conexoes': () => import('@/pages/admin/AdminConexoesPage')");
    expect(mapa).toContain(
      "'/admin/conexoes/status': () => import('@/pages/admin/AdminConexoesStatusPage')",
    );
  });

  it('/carrinhos pré-carrega CartsListPage, não a tela de um carrinho', () => {
    // Mesmo defeito na rota de carrinhos: '/carrinhos' renderiza CartsListPage
    // (product-routes.tsx:41) e SellerCartsPage é de '/carrinhos/:cartId' (:42).
    const mapa = ler('src/lib/routePrefetch.ts');
    expect(mapa).toContain("'/carrinhos': () => import('@/pages/products/CartsListPage')");
  });
});
